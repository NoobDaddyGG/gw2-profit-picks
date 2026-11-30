// Cloudflare Worker (free tier): stores the Discord webhooks guilds sign up with.
// POST /subscribe   {webhook}  -> sends a welcome message, then saves it
// POST /unsubscribe {webhook}  -> removes it
// GET  /subscribers (Authorization: Bearer LIST_SECRET) -> list for the daily GitHub Action
// Bindings: KV namespace HOOKS, secret LIST_SECRET, var PAGE_URL.
const HOOK_RE = /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/(\d{17,20})\/[\w-]{30,100}$/;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    if (req.method === 'GET' && pathname === '/subscribers') {
      if (req.headers.get('Authorization') !== `Bearer ${env.LIST_SECRET}`) return json({ error: 'unauthorized' }, 401);
      const hooks = [];
      let cursor;
      do {
        const page = await env.HOOKS.list({ cursor });
        for (const k of page.keys) hooks.push(await env.HOOKS.get(k.name));
        cursor = page.list_complete ? null : page.cursor;
      } while (cursor);
      return json({ hooks });
    }

    if (req.method === 'POST' && (pathname === '/subscribe' || pathname === '/unsubscribe')) {
      let webhook;
      try { ({ webhook } = await req.json()); } catch { return json({ error: 'bad request' }, 400); }
      const m = HOOK_RE.exec(String(webhook || '').trim());
      if (!m) return json({ error: 'That is not a Discord webhook URL.' }, 400);
      const key = m[1];

      if (pathname === '/unsubscribe') {
        await env.HOOKS.delete(key);
        return json({ ok: true, message: 'Unsubscribed. No more daily posts.' });
      }

      // Prove the webhook works before saving it.
      const res = await fetch(m[0], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'GW2 Profit Picks',
          content: `✅ This channel will get the GW2 Profit Picks list every day at reset (00:00 UTC). Full list: ${env.PAGE_URL}`,
        }),
      });
      if (!res.ok) return json({ error: 'Discord rejected that webhook. Check it was copied fully.' }, 400);
      await env.HOOKS.put(key, m[0]);
      return json({ ok: true, message: 'Done! Check your Discord channel for a welcome message.' });
    }

    return json({ error: 'not found' }, 404);
  },
};
