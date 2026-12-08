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

test('ranking: daily gate sets days, fewer days first, owned go to the end', () => {
  const rows = rankAll({ legendaries: [7, 1], recipes, items }, new Map(), new Set(), prices);
  assert.deepEqual(rows.map((r) => [r.id, r.days, r.unknown]), [[1, 2, 0], [7, 0, 1]]);
  assert.equal(rows[0].gold, 52);
  const own = rankAll({ legendaries: [7, 1], recipes, items }, new Map(), new Set([1]), prices);
  assert.equal(own[1].id, 1);
});

test('vendor offer: the one the wallet can pay wins, else karma before laurels', () => {
  const r = { 9: [{ src: 'craft', out: 1, ing: [[4, 3]] }], 4: [{ src: 'vendor', out: 1, ing: [['c3', 1]] }, { src: 'vendor', out: 1, ing: [['c2', 2100]] }] };
  assert.deepEqual([...plan(9, r, new Map()).missing], [['c2', 6300]]);
  const wallet = new Map([['c3', { total: 5, where: new Map() }]]);
  assert.equal(plan(9, r, wallet).used.get('c3'), 3);
});

test('reward-only part makes crafting lose to buying the finished item', () => {
  const r = { 1: [{ src: 'craft', out: 1, ing: [[2, 1]] }], 2: [{ src: 'craft', out: 1, ing: [[3, 1], [4, 1]] }] };
  const p = plan(1, r, new Map(), undefined, new Map([[2, 500], [3, 1]]));
  assert.deepEqual([...p.missing], [[2, 1]]);
});
