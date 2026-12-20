# Down the Chimney: guide for any coding agent

## What this project is
A Christmas PR stunt and open-source tool from Valtech. One public website with four parts:

1. **The trap:** a hidden, bottomless "chimney" of pages that wastes the time of AI bots that ignore the site's rules, and a fake "Santa admin key" that catches bots trying to misuse credentials.
2. **The live counter:** public numbers of bots trapped, shown in three honest tiers.
3. **The game:** humans steer a ragdoll Santa down a hand-sketched chimney in the browser.
4. **The open-source kit:** any IT team can deploy the trap themselves.

The goal is press coverage (Wired, Mashable and similar) with a story that is funny *and* defensible. Accuracy of the counter matters more than size of the numbers.

## Story rules
- Two chimneys. The game has a bottom and only humans play it. The trap is a separate bottomless chimney of web pages that bots crawl. Bots never play.
- The live counter says "bots trapped in the chimney". Never invent numbers. If `/api/stats` is unreachable or empty, show "counting starts soon".
- No visible human link from the start screen or game to `/chimney/*`. Only the existing lures (`robots.txt`, `llms.txt`, hidden link, HTML comment) point there.
- Scam tips appear only on the game-over and win cards.

## Read these before working
| File | What it covers |
|---|---|
| `docs/01-concept.md` | The idea, the science behind it, the PR angle, honesty rules |
| `docs/02-creative-vision.md` | Art direction. The look is not up for reinterpretation |
| `docs/03-game-spec.md` | Gameplay rules and tuned values |
| `docs/04-trap-and-counter-spec.md` | Trap, bot classification, data model, API, privacy |
| `docs/05-asset-pipeline.md` | Art file naming, specs, processing, integration |
| `docs/06-build-plan.md` | Order of work, milestones, acceptance criteria |
| `docs/09-game-status.md` | Current structure, run command, and what is left |
| `prototype/down-the-chimney.html` | Working single-file prototype. **Source of truth for game feel** |

## Who does what
- **Product owner:** makes all art, approves every milestone.
- **Creative direction and project management:** happens in a separate review chat. Visual reviews happen there; the owner brings screenshots.
- **You (any coding agent):** build, test, deploy. Ask before making product or art-direction decisions that the docs don't cover.

## Priorities, in order
1. **Trap and counter live as early as possible.** The counter needs days of data before the pitch.
2. Keep the game, start screen, and trap as one site on one origin.
3. Integrate art as files arrive (backgrounds, then objects, then Santa).
4. Open-source packaging.

## Stack
- Cloudflare Workers for the trap, API, and static site; D1 plus a Durable Object for counters.
- Game: vanilla JavaScript and Canvas 2D for the world; Santa is a 2D cut-out puppet with a code-drawn fallback.
- Handwriting: chimney-hand font (Nunito Sans under 20 px). Shared files live in `src/site/fonts/`.
- Asset processing: Python 3 with Pillow, scripts in `tools/`.
- Check current platform limits and pricing yourself; do not assume them.
- Confirm the production domain with the Valtech owner before any production deploy.
- Local development: `npm run dev` (same as `npx wrangler dev --env staging --local --port 8787`). Open `http://127.0.0.1:8787/`. Production is not deployable until the domain and real D1 id are confirmed.

## Repo structure
```
/                     CLAUDE.md, wrangler.toml, package.json
/docs                 specs
/prototype            original single-file prototype (read-only reference)
/src/worker           trap routes, honeypot, classification, stats API
/src/site             public pages served as Worker static assets
/src/site/index.html  start screen
/src/site/game        the game
/src/site/how         plain How it works page
/src/site/title       title art, layers, and a redirect from /title/ to /
/src/site/fonts       shared Chimney Hand files
/src/site/stats.js    shared live-counter client
/src/site/name.js     GAME_NAME
/assets/raw           art exactly as delivered by the owner (never edited)
/assets/processed     pipeline output
/tools                asset pipeline scripts
/tests                unit tests and smoke tests
```

## Working rules
- **Security:** no secrets in the repo; use platform secrets. Least-privilege API tokens. Never log raw IP addresses. Validate and size-limit every input on the honeypot.
- **Safe deploys:** dry-run before every deploy, keep the previous version for rollback, deploy to a staging URL before production. Do not deploy production until the domain and real D1 id are confirmed.
- **Honesty:** classification exactly as in `docs/04`. Never mix lab-test data with real-world data. Show user-agents as "self-identified as…".
- **Cost:** rate limits and spending caps must exist before the trap is public.
- **Accessibility:** keyboard controls, visible focus, `prefers-reduced-motion` respected.
- **Copy:** sentence case, plain language, typographic apostrophes (’) in visible text.
- **Dependencies:** ask before adding any.
- **Commits:** small, with a clear message about what changed and why.
- **Testing:** one test run per step. Never repeat a failed run more than once. If it fails twice, skip it and note that.

## Definition of done (every milestone)
- Works on current Chrome, Safari and Firefox, desktop and phone.
- No console errors. Tests pass.
- Screenshot or short recording ready for the owner to review.
