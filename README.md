# GW2 Profit Picks

A free web page showing the most profitable Guild Wars 2 crafts and Trading Post flips, updated every hour, plus an optional daily post to a guild's Discord through a webhook. Everything runs on free tiers.

## How it works
| Part | Where it runs | What it does |
|---|---|---|
| `scripts/build-data.mjs` | GitHub Actions, every hour | Pulls every TP price and recipe from the public GW2 API, works out the picks, writes `docs/data.json` |
| `docs/index.html` | GitHub Pages | The page people see. Reads `data.json` |
| `worker/worker.js` | Cloudflare Workers (free) | Saves the Discord webhooks guilds sign up with |
| `scripts/post-daily.mjs` | GitHub Actions, at 00:xx UTC | Posts the top 5 crafts and flips to every saved webhook |
| `lib/profit.mjs` | (shared) | Profit maths. Tested in `test/profit.test.mjs` |

Profit maths (all picks must also trade daily: crafts sell 20+ a day, flips 50+ bought and sold a day, from DataWars2 volume data; with no volume data, no picks are shown): crafts buy ingredients instantly from sell listings and list the result 1c under the lowest listing. Flips place a buy order 1c over the top order and relist 1c under. Both take off the 15% TP fee (5% listing + 10% exchange). Items with fewer than 250 buy orders (crafts) or 500 orders and listings (flips) are skipped as too slow to sell. Crafts and flips with ROI over 300% are skipped as likely manipulated.

## Launch steps

### Stage 1: the web page (owner: about 2 minutes)
1. On GitHub, create an **empty public repository** called `gw2-profit-picks` under NoobDaddyGG. Don't add a README. Public repos get free unlimited Actions minutes.
2. Tell Claude. Claude then pushes the code, turns on GitHub Pages (from `/docs`), and starts the first data run.
3. The page goes live at `https://noobdaddygg.github.io/gw2-profit-picks/` after the owner approves it.

### Stage 2: the daily Discord posts (later, once the page has users)
1. The owner creates a free Cloudflare account.
2. Claude deploys the worker from the owner's PC (`npx wrangler login`, then `kv namespace create`, `secret put LIST_SECRET` and `deploy`), with the owner approving the browser sign-in once.
3. In repo settings, Claude sets the variables `WORKER_URL`, `PAGE_URL` and `DISCORD_ENABLED=true`, plus the secret `LIST_SECRET`, and puts the worker URL into `docs/index.html`.

Until stage 2, the signup box on the page is hidden behind the placeholder URL, and the daily post step is skipped.

## Tests
`node --test test/profit.test.mjs`

## Legendary Planner (in progress)
`scripts/build-legendary.mjs` (daily, `.github/workflows/legendary.yml`) builds `docs/legendary/recipes.json`: the full recipe tree of every legendary, from the official API (crafting) plus Mystic Forge recipes from the [Guild Wars 2 Wiki](https://wiki.guildwars2.com) (credit to its editors). The planner page reads the player's API key **in their browser only**; it is never sent anywhere else.

Code: MIT licence. Guild Wars 2 © ArenaNet; not affiliated.

## Licences and notices
- Code: MIT (see LICENSE).
- `docs/legendary/recipes.json` and `docs/legendary/vendors.json` contain data derived from the [Guild Wars 2 Wiki](https://wiki.guildwars2.com) (Mystic Forge recipes, vendor costs). That part is available under the [GNU FDL 1.3](https://www.gnu.org/licenses/fdl-1.3.html), credited to the wiki's contributors.
- Daily trade volumes: [DataWars2](https://datawars2.ie).
- Unofficial fan project, free and non-commercial, built with AI assistance (Claude).
- © ArenaNet LLC. All rights reserved. NCSOFT, ArenaNet, Guild Wars, Guild Wars 2, GW2, Heart of Thorns, Path of Fire, End of Dragons, Secrets of the Obscure, Janthir Wilds, Visions of Eternity, and all associated logos, designs, and composite marks are trademarks or registered trademarks of NCSOFT Corporation. All other trademarks are the property of their respective owners.
