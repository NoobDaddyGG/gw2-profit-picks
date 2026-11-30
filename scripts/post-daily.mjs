// Daily job (GitHub Actions, 00:05 UTC): post the top 5 crafts and flips to every subscribed Discord webhook.
// Env: WORKER_URL, LIST_SECRET, PAGE_URL
import { readFile } from 'node:fs/promises';
import { coins } from '../lib/profit.mjs';

const { WORKER_URL, LIST_SECRET, PAGE_URL } = process.env;
const data = JSON.parse(await readFile(new URL('../docs/data.json', import.meta.url), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const line = (x, i, extra) => `**${i + 1}. ${x.name}**  +${coins(x.profit)} (${Math.round(x.roi * 100)}%)${extra ? ` · ${extra}` : ''}`;
const payload = {
  username: 'GW2 Profit Picks',
  embeds: [{
    title: "Today's GW2 Profit Picks",
    url: PAGE_URL,
    color: 0xc9a227,
    fields: [
      { name: '🔨 Top crafts', value: data.crafts.slice(0, 5).map((x, i) => line(x, i, x.disciplines[0])).join('\n') || 'None today' },
      { name: '💱 Top flips', value: data.flips.slice(0, 5).map((x, i) => line(x, i, `buy ${coins(x.buy)}`)).join('\n') || 'None today' },
    ],
    footer: { text: 'Profit after the 15% Trading Post fee. Prices move fast, so check before you buy.' },
    timestamp: data.updated,
  }],
};

const res = await fetch(`${WORKER_URL}/subscribers`, { headers: { Authorization: `Bearer ${LIST_SECRET}` } });
if (!res.ok) throw new Error(`subscriber list: ${res.status}`);
const { hooks } = await res.json();

let sent = 0, gone = 0;
for (const hook of hooks) {
  const r = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  if (r.ok) sent++;
  else if (r.status === 404) { // webhook deleted on Discord's side
    gone++;
    await fetch(`${WORKER_URL}/unsubscribe`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ webhook: hook }) });
  } else if (r.status === 429) await sleep(5000);
  await sleep(1000); // stay well under Discord's webhook rate limit
}
console.log(`Posted to ${sent}/${hooks.length} guilds, removed ${gone} dead webhooks`);
