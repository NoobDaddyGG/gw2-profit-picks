// Live re-pricing in the browser: the hourly build picks the items, this keeps their prices fresh.
// Same maths as lib/profit.mjs. prices: Map(id -> { buys:{unit_price}, sells:{unit_price} }).
export const TP_KEEP = 0.85;
const sellValue = (p) => Math.floor(p * TP_KEEP);

export function repriceCrafts(crafts, prices) {
  return crafts.map((x) => {
    const p = prices.get(x.id);
    if (!p?.sells?.unit_price || !x.ing) return x;
    let cost = 0;
    for (const [id, n] of x.ing) {
      const ip = prices.get(id);
      if (!ip?.sells?.unit_price) return x; // missing live price: keep the hourly numbers
      cost += ip.sells.unit_price * n;
    }
    const revenue = sellValue(p.sells.unit_price - 1) * (x.count || 1);
    return { ...x, cost, revenue, profit: revenue - cost, roi: (revenue - cost) / cost, live: true };
  });
}

export function repriceFlips(flips, prices) {
  return flips.map((x) => {
    const p = prices.get(x.id);
    if (!p?.buys?.unit_price || !p?.sells?.unit_price) return x;
    const buy = p.buys.unit_price + 1, sell = p.sells.unit_price - 1;
    const profit = sellValue(sell) - buy;
    return { ...x, buy, sell, profit, roi: profit / buy, live: true };
  });
}

// Every item id the page needs prices for.
export function idsFor(data) {
  return [...new Set([...data.crafts.flatMap((x) => [x.id, ...(x.ing || []).map(([id]) => id)]), ...data.flips.map((x) => x.id)])];
}

export async function fetchLive(ids, fetchFn = fetch) {
  const prices = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const r = await fetchFn(`https://api.guildwars2.com/v2/commerce/prices?ids=${ids.slice(i, i + 200).join(',')}`, { cache: 'no-store' });
    if (!r.ok && r.status !== 206) throw new Error(`prices ${r.status}`);
    for (const p of await r.json()) prices.set(p.id, p);
  }
  return prices;
}
