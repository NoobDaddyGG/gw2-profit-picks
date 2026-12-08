import { test } from 'node:test';
import assert from 'node:assert/strict';
import { craftPicks, flipPicks, coins, sellValue } from '../lib/profit.mjs';

const P = (id, buy, sell, bq = 1000, sq = 1000) => [id, { id, buys: { unit_price: buy, quantity: bq }, sells: { unit_price: sell, quantity: sq } }];

test('coins formats copper', () => {
  assert.equal(coins(12345), '1g 23s 45c');
  assert.equal(coins(45), '45c');
  assert.equal(coins(-150), '-1s 50c');
});

test('sell value keeps 85%', () => assert.equal(sellValue(10000), 8500));

test('craft profit uses instant-buy ingredients and 15% fee', () => {
  const prices = new Map([P(1, 9000, 10001), P(2, 900, 1000), P(3, 400, 500)]);
  const recipes = [{ id: 10, output_item_id: 1, output_item_count: 1, ingredients: [{ type: 'Item', id: 2, count: 3 }, { item_id: 3, count: 2 }] }];
  const [pick] = craftPicks(recipes, prices);
  assert.equal(pick.cost, 4000);
  assert.equal(pick.revenue, 8500);
  assert.equal(pick.profit, 4500);
});

test('craft skips untradable ingredients, thin demand and losses', () => {
  const prices = new Map([P(1, 9000, 10001, 10), P(2, 900, 1000), P(4, 100, 20000)]);
  const recipes = [
    { id: 1, output_item_id: 1, ingredients: [{ type: 'Item', id: 2, count: 1 }] }, // demand 10 < 100
    { id: 2, output_item_id: 4, ingredients: [{ type: 'Currency', id: 1, count: 1 }] }, // currency
    { id: 3, output_item_id: 2, ingredients: [{ type: 'Item', id: 4, count: 1 }] }, // loss
  ];
  assert.equal(craftPicks(recipes, prices).length, 0);
});

test('craft keeps best recipe per item', () => {
  const prices = new Map([P(1, 9000, 10001), P(2, 4900, 5000), P(3, 3900, 4000)]);
  const recipes = [
    { id: 1, output_item_id: 1, ingredients: [{ type: 'Item', id: 2, count: 1 }] },
    { id: 2, output_item_id: 1, ingredients: [{ type: 'Item', id: 3, count: 1 }] },
  ];
  const picks = craftPicks(recipes, prices);
  assert.equal(picks.length, 1);
  assert.equal(picks[0].recipe_id, 2);
});

test('flips need liquidity and sane ROI', () => {
  const prices = new Map([
    P(1, 1000, 1500), // ok: 1274 - 1001 = 273, roi 27%
    P(2, 1000, 1500, 10), // thin
    P(3, 100, 5000), // roi way too high
    P(4, 1000, 1100), // loss after fee
  ]);
  const picks = flipPicks(prices);
  assert.deepEqual(picks.map((p) => p.id), [1]);
  assert.equal(picks[0].profit, 273);
});

test('volume filter drops items that rarely trade', () => {
  const prices = new Map([P(1, 1000, 1500), P(2, 1000, 1500)]);
  const volume = new Map([[1, { sold: 200, bought: 300 }], [2, { sold: 3, bought: 900 }]]);
  assert.deepEqual(flipPicks(prices, { volume }).map((p) => p.id), [1]);
  const cp = new Map([P(10, 9000, 10001), P(11, 4900, 5000)]);
  const recipes = [{ id: 1, output_item_id: 10, ingredients: [{ type: 'Item', id: 11, count: 1 }] }];
  assert.equal(craftPicks(recipes, cp, { volume: new Map([[10, { sold: 5, bought: 5 }]]) }).length, 0);
  assert.equal(craftPicks(recipes, cp, { volume: new Map([[10, { sold: 40, bought: 5 }]]) }).length, 1);
});
