import { test } from 'node:test';
import assert from 'node:assert/strict';
import { craftPicks, flipPicks } from '../lib/profit.mjs';
import { repriceCrafts, repriceFlips, idsFor } from '../docs/live.js';

const P = (id, buy, sell, q = 10000) => [id, { id, buys: { unit_price: buy, quantity: q }, sells: { unit_price: sell, quantity: q } }];

test('live re-pricing gives the same numbers as the hourly build for the same prices', () => {
  const prices = new Map([P(1, 900, 1000), P(2, 50, 60), P(3, 2000, 3000)]);
  const recipes = [{ id: 9, output_item_id: 1, output_item_count: 1, ingredients: [{ type: 'Item', id: 2, count: 5 }] }];
  const [c] = craftPicks(recipes, prices, { minProfit: 1 });
  const [f] = flipPicks(prices, { minBuy: 1, minQty: 1 });
  const [c2] = repriceCrafts([c], prices);
  const [f2] = repriceFlips([f], prices);
  assert.deepEqual([c2.cost, c2.revenue, c2.profit], [c.cost, c.revenue, c.profit]);
  assert.deepEqual([f2.buy, f2.sell, f2.profit], [f.buy, f.sell, f.profit]);
  assert.deepEqual(idsFor({ crafts: [c], flips: [f] }).sort(), [1, 2, f.id].sort());
});

test('a price move updates profit; a missing price keeps the hourly numbers', () => {
  const x = { id: 1, count: 1, cost: 100, revenue: 849, profit: 749, roi: 7.49, ing: [[2, 5]] };
  const moved = repriceCrafts([x], new Map([P(1, 900, 2001), P(2, 10, 40)]))[0];
  assert.equal(moved.cost, 200);
  assert.equal(moved.revenue, 1700);
  assert.equal(repriceCrafts([x], new Map([P(1, 900, 2001)]))[0], x);
});
