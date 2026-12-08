import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../docs/legendary/planner.js';
import { rankAll } from '../docs/legendary/rank.js';

// 1 <- 2 x1 + 5 x2 ; 2 <- 3 x10 (craftable but 3 is pricey) ; 5 = Lump of Mithrillium <- 6 x1
const recipes = {
  1: [{ src: 'craft', out: 1, ing: [[2, 1], [5, 2]] }],
  2: [{ src: 'craft', out: 1, ing: [[3, 10]] }],
  5: [{ src: 'craft', out: 1, ing: [[6, 1]] }],
  7: [{ src: 'craft', out: 1, ing: [[8, 1]] }],
};
const items = { 1: { n: 'Legend' }, 2: { n: 'Lodestone' }, 3: { n: 'Core' }, 5: { n: 'Lump of Mithrillium' }, 6: { n: 'Ore' }, 7: { n: 'Other' }, 8: { n: 'Gift' } };
const prices = new Map([[2, 50], [3, 10], [6, 1]]);
const H = (o) => new Map(Object.entries(o).map(([k, v]) => [+k, { total: v, where: new Map() }]));

test('buys when cheaper, crafts when the account already holds the ingredients', () => {
  assert.deepEqual([...plan(1, recipes, new Map(), undefined, prices).missing].sort(), [[2, 1], [6, 2]]);
  const p = plan(1, recipes, H({ 3: 10 }), undefined, prices);
  assert.equal(p.missing.has(2), false);
  assert.equal(p.used.get(3), 10);
});

test('ranking: daily gate sets days, unknown sources go last, owned go to the end', () => {
  const rows = rankAll({ legendaries: [7, 1], recipes, items }, new Map(), new Set(), prices);
  assert.equal(rows[0].id, 1);
  assert.equal(rows[0].days, 2);
  assert.equal(rows[0].gold, 52);
  assert.equal(rows[1].unknown, true);
  const own = rankAll({ legendaries: [7, 1], recipes, items }, new Map(), new Set([1]), prices);
  assert.equal(own[1].id, 1);
});
