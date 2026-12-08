// Daily job: build the recipe trees for every legendary.
// Sources: official API (crafting recipes, legendary list, names) + GW2 wiki (Mystic Forge recipes).
// Writes docs/legendary/recipes.json.
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { API, sleep, get, all, names } from '../lib/gw2api.mjs';
import { fromOfficial, fromWiki, fromVendor, addRecipe, closure } from '../lib/recipes.mjs';

const WIKI = 'https://wiki.guildwars2.com/api.php?format=json&action=ask&query=';
// The wiki sometimes refuses automated requests. Keep the last good answers and reuse them then.
const CACHE = new URL('../docs/legendary/wiki-cache.json', import.meta.url);
const cache = JSON.parse(await readFile(CACHE, 'utf8').catch(() => '{}'));
let wikiFresh = true;
async function cached(key, fn) {
  try { cache[key] = await fn(); } catch (e) {
    if (!cache[key]) throw e;
    wikiFresh = false;
    console.log(`wiki failed (${e.message.slice(0, 60)}), using cache for ${key}`);
  }
  return cache[key];
}

async function wikiMysticForge() {
  const rows = [];
  for (let offset = 0; offset < 20000; offset += 200) {
    const q = `[[Has context::Recipe]][[Has recipe source::Mystic forge]]|?Has output game id|?Has output quantity|?Has ingredient with id|limit=200|offset=${offset}`;
    const { data } = await get(WIKI + encodeURIComponent(q), 7);
    const batch = Object.values(data.query?.results || {});
    rows.push(...batch);
    if (!data['query-continue-offset']) break;
    await sleep(3000); // be gentle with the wiki
  }
  return rows;
}

// /v2/legendaryarmory without ids returns a plain list of item ids.
const legendaries = (await get(`${API}/legendaryarmory`)).data.map((x) => (typeof x === 'number' ? x : x.id));
if (legendaries.length < 50) throw new Error(`Only ${legendaries.length} legendaries found`);
const map = new Map();
for (const r of await all('recipes')) addRecipe(map, r.output_item_id, fromOfficial(r));
const officialCount = map.size;
const wikiRows = await cached('mf', wikiMysticForge);
let mf = 0, bad = 0;
for (const row of wikiRows) {
  const x = fromWiki(row);
  if (!x) { bad++; continue; }
  addRecipe(map, x[0], x[1]);
  mf++;
}
const treeIds = ({ recipes, leaves }) => [...new Set([...legendaries, ...Object.keys(recipes).map(Number), ...leaves])].filter((x) => Number.isInteger(x) && x > 0);
let tree = closure(legendaries, map);
const info = await names(treeIds(tree));
const currencies = (await get(`${API}/currencies?ids=all`)).data;

// Vendor offers (karma, spirit shards, coin, ...) for leaves the wiki knows a vendor for.
const idByName = new Map([...info].map(([id, v]) => [v.name, id]));
for (const c of currencies) idByName.set(c.name, `c${c.id}`);
const leafNames = tree.leaves.map((id) => info.get(id)?.name).filter(Boolean);
let vendor = 0;
const vendorRows = await cached('vendor', async () => {
  const rows = [];
  for (let i = 0; i < leafNames.length; i += 40) {
    const q = `[[Sells item::${leafNames.slice(i, i + 40).join('||')}]]|?Sells item|?Has item cost|?Has item quantity|limit=500`;
    const { data } = await get(WIKI + encodeURIComponent(q), 7);
    rows.push(...Object.values(data.query?.results || {}));
    await sleep(3000);
  }
  return rows;
});
{
  for (const row of vendorRows) {
    const x = fromVendor(row, (n) => idByName.get(n));
    if (x && idByName.has(x[0])) { addRecipe(map, idByName.get(x[0]), x[1]); vendor++; }
  }
}
tree = closure(legendaries, map);
const { recipes, leaves } = tree;
const extra = treeIds(tree).filter((id) => !info.has(id));
for (const [id, v] of await names(extra)) info.set(id, v);

const noRecipe = legendaries.filter((id) => !recipes[id]);
const out = {
  updated: new Date().toISOString(),
  sources: { official_recipe_outputs: officialCount, wiki_mf_rows: wikiRows.length, wiki_mf_used: mf, wiki_mf_skipped: bad, vendor_offers: vendor, wiki_fresh: wikiFresh },
  legendaries,
  no_recipe: noRecipe, // legendaries with no known recipe (e.g. reward-only): reported, not hidden
  recipes,
  items: Object.fromEntries([...info].map(([id, v]) => [id, { n: v.name, i: v.icon, r: v.rarity }])),
};
// Currency names (wallet ingredients are 'c<id>') so the page can label karma, shards, etc.
for (const c of currencies) out.items[`c${c.id}`] = { n: c.name, i: c.icon };
await mkdir(new URL('../docs/legendary/', import.meta.url), { recursive: true });
await writeFile(new URL('../docs/legendary/recipes.json', import.meta.url), JSON.stringify(out));
await writeFile(CACHE, JSON.stringify(cache));
console.log(JSON.stringify({ ...out.sources, legendaries: legendaries.length, with_tree: legendaries.length - noRecipe.length, tree_items: Object.keys(recipes).length, leaves: leaves.length }));
