// Legendary Planner engine. Runs in the player's browser; the API key never leaves it.
// Pure functions (no network) are exported for tests; readAccount() does the fetching.

const API = 'https://api.guildwars2.com/v2';

// ---------- 1. Account reader ----------
export async function readAccount(key, fetchFn = fetch) {
  const get = async (path) => {
    const sep = path.includes('?') ? '&' : '?';
    const r = await fetchFn(`${API}/${path}${sep}access_token=${encodeURIComponent(key)}`);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  };
  const optional = (p) => get(p).catch(() => null); // e.g. no tradingpost scope
  const [token, materials, bank, shared, wallet, characters, armory, delivery] = await Promise.all([
    get('tokeninfo'), get('account/materials'), get('account/bank'), get('account/inventory'),
    get('account/wallet'), get('characters?ids=all'), optional('account/legendaryarmory'), optional('commerce/delivery'),
  ]);
  const missing = ['account', 'inventories', 'characters', 'wallet'].filter((p) => !token.permissions.includes(p));
  if (missing.length) throw new Error(`API key needs these permissions: ${missing.join(', ')}`);
  return collectHoldings({ materials, bank, shared, wallet, characters, armory, delivery });
}

// Turn raw API responses into: Map(id -> { total, where: Map(location -> count) }).
// Item ids are numbers; currencies are 'c<id>'.
export function collectHoldings({ materials = [], bank = [], shared = [], wallet = [], characters = [], armory = [], delivery = null }) {
  const h = new Map();
  const add = (id, n, where) => {
    if (!id || !n) return;
    const e = h.get(id) || { total: 0, where: new Map() };
    e.total += n;
    e.where.set(where, (e.where.get(where) || 0) + n);
    h.set(id, e);
  };
  for (const m of materials) add(m.id, m.count, 'Material storage');
  for (const s of bank) if (s) add(s.id, s.count, 'Bank');
  for (const s of shared) if (s) add(s.id, s.count, 'Shared slots');
  for (const w of wallet) add(`c${w.id}`, w.value, 'Wallet');
  for (const c of characters) {
    for (const bag of c.bags || []) {
      if (!bag) continue;
      add(bag.id, 1, `${c.name} (bag)`);
      for (const s of bag.inventory || []) if (s) add(s.id, s.count, c.name);
    }
    for (const e of c.equipment || []) add(e.id, 1, `${c.name} (equipped)`);
  }
  for (const d of delivery?.items || []) add(d.id, d.count, 'Trading Post pickup');
  const owned = new Set((armory || []).map((a) => a.id));
  return { holdings: h, ownedLegendaries: owned };
}

// ---------- 2. Have vs need (top-down) ----------
// Walk the recipe tree from the legendary down. At every node, use what the account already
// holds first (a finished gift counts before its raw materials), then craft the rest.
// Each legendary gets its own copy of the holdings so plans don't steal from each other.
export function plan(rootId, recipes, holdings, pickRecipe = defaultPick) {
  const pool = new Map([...holdings].map(([id, e]) => [id, e.total]));
  const used = new Map();     // id -> count taken from the account
  const missing = new Map();  // id -> count still needed (leaves only)
  const steps = [];           // crafting steps, children before parents
  const take = (id, n) => {
    const have = pool.get(id) || 0;
    const t = Math.min(have, n);
    if (t) { pool.set(id, have - t); used.set(id, (used.get(id) || 0) + t); }
    return n - t;
  };
  const need = (id, n, path, root) => {
    let rest = root ? n : take(id, n);    // the legendary itself is the goal, never "used"
    if (!rest) return;
    // Skip loops such as Mystic Forge material promotion (T6 needs T6): buy those instead.
    const next = new Set(path).add(id);
    const ok = path.size < 14 && (recipes[id] || []).filter((x) => !x.ing.some(([i]) => next.has(i)));
    const r = ok && ok.length && pickRecipe(ok);
    if (!r) { missing.set(id, (missing.get(id) || 0) + rest); return; }
    const crafts = Math.ceil(rest / (r.out || 1));
    for (const [ing, c] of r.ing) need(ing, c * crafts, next, false);
    steps.push({ id, crafts, src: r.src, disc: r.disc, rating: r.rating });
  };
  need(rootId, 1, new Set(), true);
  return { used, missing, steps };
}

// Prefer normal crafting over the Mystic Forge when both exist (fewer random outcomes).
function defaultPick(list) {
  return list.find((r) => r.src === 'craft') || list[0];
}

// Where each used item sits, for the "You have" list.
export function locations(id, holdings) {
  return [...(holdings.get(id)?.where || [])].map(([where, count]) => ({ where, count }));
}
