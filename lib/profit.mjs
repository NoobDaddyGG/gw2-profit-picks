// Pure profit logic. Prices are in copper.
// GW2 API: buys = highest buy order, sells = lowest sell listing.
// Selling on the Trading Post costs 15% (5% listing fee + 10% exchange fee).
export const TP_KEEP = 0.85;

export const sellValue = (listPrice) => Math.floor(listPrice * TP_KEEP);

// Recipe ingredients come as {type:"Item", id, count} (new schema) or {item_id, count} (old).
export function ingredientList(recipe) {
  return (recipe.ingredients || []).map((i) => ({
    type: i.type || 'Item',
    id: i.id ?? i.item_id,
    count: i.count,
  }));
}

// Crafts: buy every ingredient instantly from sell listings, list the output 1c under the lowest listing.
export function craftPicks(recipes, prices, opts = {}) {
  const { minDemand = 250, minProfit = 500, minRoi = 0.05, maxRoi = 3, minSold = 20, volume, limit = 25 } = opts;
  const out = [];
  for (const r of recipes) {
    const p = prices.get(r.output_item_id);
    if (!p || !p.sells.unit_price || p.buys.quantity < minDemand) continue;
    const v = volume?.get(r.output_item_id);
    if (volume && !(v && v.sold >= minSold)) continue; // must actually sell every day
    let cost = 0;
    let ok = true;
    for (const ing of ingredientList(r)) {
      const ip = ing.type === 'Item' && prices.get(ing.id);
      if (!ip || !ip.sells.unit_price || ip.sells.quantity < ing.count * 10) { ok = false; break; }
      cost += ip.sells.unit_price * ing.count;
    }
    if (!ok || cost === 0) continue;
    const revenue = sellValue(p.sells.unit_price - 1) * (r.output_item_count || 1);
    const profit = revenue - cost;
    const roi = profit / cost;
    if (profit < minProfit || roi < minRoi || roi > maxRoi) continue;
    out.push({
      id: r.output_item_id,
      recipe_id: r.id,
      count: r.output_item_count || 1,
      cost, revenue, profit, roi,
      demand: p.buys.quantity,
      sold: v?.sold ?? null,
      disciplines: r.disciplines || [],
      rating: r.min_rating ?? 0,
      needs_sheet: (r.flags || []).includes('LearnedFromItem'),
      ing: ingredientList(r).map((i) => [i.id, i.count]), // lets the page re-price every minute
    });
  }
  return dedupeBest(out).sort((a, b) => b.profit - a.profit).slice(0, limit);
}

// Flips: place a buy order 1c above the top order, relist 1c under the lowest listing.
export function flipPicks(prices, opts = {}) {
  const { minQty = 500, minBuy = 100, minRoi = 0.1, maxRoi = 3, minTraded = 50, volume, limit = 25 } = opts;
  const out = [];
  for (const p of prices.values()) {
    const buy = p.buys.unit_price + 1;
    const sell = p.sells.unit_price - 1;
    if (!p.buys.unit_price || !p.sells.unit_price || buy < minBuy) continue;
    if (p.buys.quantity < minQty || p.sells.quantity < minQty) continue;
    const v = volume?.get(p.id);
    // Both sides must trade daily, or the buy order never fills / the item never sells.
    if (volume && !(v && Math.min(v.sold, v.bought) >= minTraded)) continue;
    const profit = sellValue(sell) - buy;
    const roi = profit / buy;
    // Very high ROI usually means a thin, manipulated market. Skip it.
    if (profit <= 0 || roi < minRoi || roi > maxRoi) continue;
    out.push({ id: p.id, buy, sell, profit, roi, demand: p.buys.quantity, supply: p.sells.quantity, sold: v?.sold ?? null, bought: v?.bought ?? null });
  }
  // Rank by profit per unit, weighted by how easily it trades.
  const score = (x) => x.profit * Math.log10(Math.max(2, x.sold != null ? Math.min(x.sold, x.bought) : Math.min(x.demand, x.supply)));
  return out.sort((a, b) => score(b) - score(a)).slice(0, limit);
}

// Several recipes can make the same item. Keep the most profitable one.
function dedupeBest(list) {
  const best = new Map();
  for (const x of list) if (!best.has(x.id) || best.get(x.id).profit < x.profit) best.set(x.id, x);
  return [...best.values()];
}

export function coins(copper) {
  const sign = copper < 0 ? '-' : '';
  let c = Math.abs(Math.round(copper));
  const g = Math.floor(c / 10000); c %= 10000;
  const s = Math.floor(c / 100); c %= 100;
  return sign + [g && `${g}g`, (g || s) && `${s}s`, `${c}c`].filter(Boolean).join(' ');
}
