// Hourly job (GitHub Actions): pull prices and recipes from the public GW2 API,
// compute the picks, write docs/data.json for the web page and Discord posts.
import { writeFile } from 'node:fs/promises';
import { craftPicks, flipPicks } from '../lib/profit.mjs';

import { API, sleep, get, all, names } from '../lib/gw2api.mjs';

const prices = new Map((await all('commerce/prices')).map((p) => [p.id, p]));
const recipes = await all('recipes');
// Daily traded volume (the official API has none). Fail safe: without it, publish no picks.
const VOL_URL = 'https://api.datawars2.ie/gw2/v1/items/json?fields=id,1d_sell_sold,1d_buy_sold';
let volume = null, volInfo = { ok: false };
try {
  const { data: rows } = await get(VOL_URL, 2);
  const m = new Map();
  for (const r of rows) {
    const sold = Number(r['1d_sell_sold']), bought = Number(r['1d_buy_sold']);
    if (Number.isFinite(sold) && Number.isFinite(bought)) m.set(r.id, { sold, bought });
  }
  volInfo = { ok: m.size > 1000, items: m.size, keys: Object.keys(rows[0] || {}) };
  if (volInfo.ok) volume = m;
} catch (e) { volInfo.error = String(e.message).slice(0, 200); }
console.log('volume', JSON.stringify(volInfo));
const crafts = volume ? craftPicks(recipes, prices, { volume }) : [];
const flips = volume ? flipPicks(prices, { volume }) : [];
const info = await names([...new Set([...crafts, ...flips].map((x) => x.id))]);
const label = (x) => ({ ...x, ...(info.get(x.id) || { name: `Item ${x.id}` }) });

const data = {
  updated: new Date().toISOString(),
  counts: { prices: prices.size, recipes: recipes.length },
  volume: volInfo,
  crafts: crafts.map(label),
  flips: flips.map(label),
};
await writeFile(new URL('../docs/data.json', import.meta.url), JSON.stringify(data));
console.log(`Wrote ${data.crafts.length} crafts, ${data.flips.length} flips from ${prices.size} prices / ${recipes.length} recipes`);
