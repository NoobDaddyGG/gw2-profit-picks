// Daily job: build the recipe trees for every legendary.
// Sources: official API (crafting recipes, legendary list, names) + GW2 wiki (Mystic Forge recipes).
// Writes docs/legendary/recipes.json.
import { writeFile, mkdir } from 'node:fs/promises';
import { API, sleep, get, all, names } from '../lib/gw2api.mjs';
import { fromOfficial, fromWiki, addRecipe, closure } from '../lib/recipes.mjs';

const WIKI = 'https://wiki.guildwars2.com/api.php?format=json&action=ask&query=';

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
const wikiRows = await wikiMysticForge();
let mf = 0, bad = 0;
for (const row of wikiRows) {
  const x = fromWiki(row);
  if (!x) { bad++; continue; }
  addRecipe(map, x[0], x[1]);
  mf++;
}
const { recipes, leaves } = closure(legendaries, map);
const allIds = [...new Set([...legendaries, ...Object.keys(recipes).map(Number), ...leaves])].filter((x) => Number.isInteger(x) && x > 0);
console.log('ids to name', allIds.length);
const info = await names(allIds);

const noRecipe = legendaries.filter((id) => !recipes[id]);
const out = {
  updated: new Date().toISOString(),
  sources: { official_recipe_outputs: officialCount, wiki_mf_rows: wikiRows.length, wiki_mf_used: mf, wiki_mf_skipped: bad },
  legendaries,
  no_recipe: noRecipe, // legendaries with no known recipe (e.g. reward-only): reported, not hidden
  recipes,
  items: Object.fromEntries([...info].map(([id, v]) => [id, { n: v.name, i: v.icon, r: v.rarity }])),
};
// Currency names (wallet ingredients are 'c<id>') so the page can label karma, shards, etc.
for (const c of (await get(`${API}/currencies?ids=all`)).data) out.items[`c${c.id}`] = { n: c.name, i: c.icon };
await mkdir(new URL('../docs/legendary/', import.meta.url), { recursive: true });
await writeFile(new URL('../docs/legendary/recipes.json', import.meta.url), JSON.stringify(out));
console.log(JSON.stringify({ ...out.sources, legendaries: legendaries.length, with_tree: legendaries.length - noRecipe.length, tree_items: Object.keys(recipes).length, leaves: leaves.length }));
