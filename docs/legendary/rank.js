// Ranks every legendary for one account: days to finish first (time gates), then gold.
import { plan, unitCosts } from './planner.js?v=6';

// Time gates, matched by item name. Rates are per account and are estimates for a regular player.
// daily: crafting limit per day. perDay: typical earn rate per day. Leaves with no price and
// no recipe that are not listed here are shown as "unknown source" blockers.
export const GATES = {
  'Lump of Mithrillium': { daily: 1, why: 'Daily craft (1 per day)' },
  'Spool of Thick Elonian Cord': { daily: 1, why: 'Daily craft (1 per day)' },
  'Glob of Elder Spirit Residue': { daily: 1, why: 'Daily craft (1 per day)' },
  'Spool of Silk Weaving Thread': { daily: 1, why: 'Daily craft (1 per day)' },
  'Charged Quartz Crystal': { daily: 1, why: 'Daily craft (1 per day)' },
  'Gift of Exploration': { perDay: 1 / 7, why: 'Map completion (about a week of play each)' },
  'Gift of Battle': { perDay: 1 / 3, why: 'WvW reward track (about 3 days each)' },
  'Legendary Insight': { perDay: 25 / 7, why: 'Raids and strikes (about 25 a week)' },
};

const DAY = (g, n) => Math.ceil(g.daily ? n / g.daily : n / g.perDay);

// data: recipes.json; holdings/owned from readAccount; prices: Map(id -> copper).
export function rankAll(data, holdings, owned, prices) {
  const name = (id) => data.items[id]?.n || String(id);
  const cost = unitCosts(data.recipes, prices);
  const rows = [];
  for (const id of data.legendaries) {
    if (!data.recipes[id]) continue;
    const p = plan(id, data.recipes, holdings, undefined, prices);
    const blockers = [], currencies = [];
    let gold = 0, haveValue = 0, needValue = 0;
    for (const [i, n] of p.used) { const c = cost(i); if (Number.isFinite(c)) haveValue += n * c; }
    for (const [i, n] of p.missing) {
      const g = GATES[name(i)];
      if (g) blockers.push({ id: i, need: n, why: g.why, days: DAY(g, n) });
      else if (i === 'c1') { gold += n; needValue += n; }
      else if (prices.has(i)) { gold += n * prices.get(i); needValue += n * prices.get(i); }
      else if (typeof i === 'string') currencies.push({ id: i, need: n });
      else blockers.push({ id: i, need: n, why: 'Not on the Trading Post: check the wiki for its source', days: null });
    }
    for (const s of p.steps) {
      const g = GATES[name(s.id)];
      if (g?.daily) blockers.push({ id: s.id, need: s.crafts, why: g.why, days: DAY(g, s.crafts) });
    }
    const days = Math.max(0, ...blockers.map((b) => b.days || 0));
    blockers.sort((a, b) => (b.days ?? 1e9) - (a.days ?? 1e9));
    const covered = haveValue + needValue ? haveValue / (haveValue + needValue) : 0;
    rows.push({ id, name: name(id), owned: owned.has(id), days, gold: Math.round(gold), covered, unknown: blockers.filter((b) => b.days === null).length, blockers, currencies, plan: p });
  }
  // Not owned first; fully known plans first; fewest days; fewest unknown-source items; then least gold.
  rows.sort((a, b) => a.owned - b.owned || (a.unknown > 0) - (b.unknown > 0) || a.days - b.days || a.unknown - b.unknown || a.gold - b.gold);
  return rows;
}

// Instant-buy prices for every item in the trees (public endpoint, no key).
export async function fetchPrices(data, fetchFn = fetch) {
  const ids = [...new Set([...Object.keys(data.items)].filter((k) => /^\d+$/.test(k)))];
  const prices = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const r = await fetchFn(`https://api.guildwars2.com/v2/commerce/prices?ids=${ids.slice(i, i + 200).join(',')}`);
    if (!r.ok && r.status !== 206 && r.status !== 404) throw new Error(`prices: ${r.status}`);
    const list = r.status === 404 ? [] : await r.json();
    for (const p of list) if (p.sells?.unit_price) prices.set(p.id, p.sells.unit_price);
  }
  return prices;
}
