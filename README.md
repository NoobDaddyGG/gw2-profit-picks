# GW2 Profit Picks

A free web page showing the most profitable Guild Wars 2 crafts and Trading Post flips, with a new list every 15 minutes and live prices every minute, plus an optional daily post to a guild's Discord through a webhook. Everything runs on free tiers.

## How it works
| Part | Where it runs | What it does |
|---|---|---|
| `scripts/build-data.mjs` | GitHub Actions, every 15 minutes | Pulls every TP price and recipe from the public GW2 API, works out the picks, writes `docs/data.json` |
| `docs/index.html` | GitHub Pages | The page people see. Reads `data.json` |
| `docs/live.js` | The visitor's browser, every minute | Re-checks live Trading Post prices for the listed picks and hides any that stopped being profitable |
| `worker/worker.js` | Cloudflare Workers (free) | Saves the Discord webhooks guilds sign up with |
| `scripts/post-daily.mjs` | GitHub Actions, at 00:xx UTC | Posts the top 5 crafts and flips to every saved webhook |
| `lib/profit.mjs` | (shared) | Profit maths. Tested in `test/profit.test.mjs` |

Profit maths (all picks must also trade daily: crafts sell 20+ a day, flips 50+ bought and sold a day, from DataWars2 volume data; with no volume data, no picks are shown): crafts buy ingredients instantly from sell listings and list the result 1c under the lowest listing. Flips place a buy order 1c over the top order and relist 1c under. Both take off the 15% TP fee (5% listing + 10% exchange). Items with fewer than 250 buy orders (crafts) or 500 orders and listings (flips) are skipped as too slow to sell. Crafts and flips with ROI over 300% are skipped as likely manipulated.

## Launch steps

### Stage 1: the web page (owner: about 2 minutes)
1. On GitHub, create an **empty public repository** called `gw2-profit-picks` under NoobDaddyGG. Don't add a README. Public repos get free unlimited Actions minutes.
2. Push the code, turn on GitHub Pages (from `/docs`), and start the first data run.
3. The page goes live at `https://noobdaddygg.github.io/gw2-profit-picks/` after the owner approves it.

### Stage 2: the daily Discord posts (later, once the page has users)
1. The owner creates a free Cloudflare account.
2. Deploy the worker (`npx wrangler login`, then `kv namespace create`, `secret put LIST_SECRET` and `deploy`).
3. In repo settings, set the variables `WORKER_URL`, `PAGE_URL` and `DISCORD_ENABLED=true`, plus the secret `LIST_SECRET`, and put the worker URL into `docs/index.html`.

Until stage 2, the signup box on the page is hidden behind the placeholder URL, and the daily post step is skipped.

## Tests
`node --test test/*.test.mjs`

## Open source
This project is open source under the MIT licence (see `LICENSE`). You are free to read, copy, change and reuse the code. Issues and pull requests are welcome.

Run it yourself:
1. Install Node.js 22.
2. `node scripts/build-data.mjs` builds `docs/data.json` from the public GW2 API (no key needed).
3. Open `docs/index.html` through any local web server, for example `npx serve docs`.

## Licences and notices
- Code: MIT (see LICENSE).
- Daily trade volumes: [DataWars2](https://datawars2.ie).
- Unofficial fan project, free and non-commercial, built with AI assistance.
- © ArenaNet LLC. All rights reserved. NCSOFT, ArenaNet, Guild Wars, Guild Wars 2, GW2, Heart of Thorns, Path of Fire, End of Dragons, Secrets of the Obscure, Janthir Wilds, Visions of Eternity, and all associated logos, designs, and composite marks are trademarks or registered trademarks of NCSOFT Corporation. All other trademarks are the property of their respective owners.
