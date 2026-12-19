# Down the Chimney: guide for Claude Code

## What this project is
A Christmas PR stunt and open-source tool from Valtech. One public website with four parts:

1. **The trap:** a hidden, bottomless "chimney" of pages that wastes the time of AI bots that ignore the site's rules, and a fake "Santa admin key" that catches bots trying to misuse credentials.
2. **The live counter:** public numbers of bots trapped, shown in three honest tiers.
3. **The game:** humans steer a ragdoll Santa down a hand-sketched chimney in the browser.
4. **The open-source kit:** any IT team can deploy the trap themselves.

The goal is press coverage (Wired, Mashable and similar) with a story that is funny *and* defensible. Accuracy of the counter matters more than size of the numbers.

## Read these before working
| File | What it covers |
|---|---|
| `docs/01-concept.md` | The idea, the science behind it, the PR angle, honesty rules |
| `docs/02-creative-vision.md` | Art direction. The look is not up for reinterpretation |
| `docs/03-game-spec.md` | Gameplay rules and tuned values |
| `docs/04-trap-and-counter-spec.md` | Trap, bot classification, data model, API, privacy |
| `docs/05-asset-pipeline.md` | Art file naming, specs, processing, integration |
| `docs/06-build-plan.md` | Order of work, milestones, acceptance criteria |
| `prototype/down-the-chimney.html` | Working single-file prototype. **Source of truth for game feel** |

## Who does what
- **Product owner:** makes all art, approves every milestone.
- **Creative direction and project management:** happens in a separate Claude chat. Visual reviews happen there; the owner brings screenshots.
- **You (Claude Code):** build, test, deploy. Ask before making product or art-direction decisions that the docs don't cover.

## Priorities, in order
1. **Trap and counter live as early as possible.** The counter needs days of data before the pitch.
2. Port the game from the prototype into the repo, with an asset loader and code-drawn fallbacks.
3. Integrate art as files arrive (backgrounds, then objects, then Santa).
4. Open-source packaging.

## Stack
- Cloudflare Workers for the trap and API; Pages for the site; D1 plus a Durable Object for counters.
- Game: vanilla JavaScript and Canvas 2D for the world; three.js for the glossy latex 3D Santa.
- Handwriting: chimney-hand font (Nunito Sans under 20 px).
- Asset processing: Python 3 with Pillow, scripts in `tools/`.
- Check current platform limits and pricing yourself; do not assume them.
- Confirm the production domain with the Valtech owner before any production deploy.
- Local trap development: `npx wrangler dev --env staging`. Production is not deployable until the domain and real D1 id are confirmed.

## Target repo structure
```
/                     CLAUDE.md, README.md, LICENSE (MIT), wrangler.toml
/docs                 specs (this package)
/prototype            original single-file prototype (read-only reference)
/src/worker           trap routes, honeypot, classification, stats API
/src/site             public pages: game, counter, methodology
/src/site/game        game modules (physics, render, obstacles, input, ui)
/assets/raw           art exactly as delivered by the owner (never edited)
/assets/processed     pipeline output used by the game
/assets/manifest.json asset list with fallback flags
/tools                asset pipeline scripts
/tests                unit tests (classification, rate limits) and smoke tests
```

## Working rules
- **Security:** no secrets in the repo; use platform secrets. Least-privilege API tokens. Never log raw IP addresses. Validate and size-limit every input on the honeypot.
- **Safe deploys:** dry-run before every deploy, keep the previous version for rollback, deploy to a staging URL before production.
- **Honesty:** classification exactly as in `docs/04`. Never mix lab-test data with real-world data. Show user-agents as "self-identified as…".
- **Cost:** rate limits and spending caps must exist before the trap is public.
- **Accessibility:** keyboard controls, visible focus, `prefers-reduced-motion` respected.
- **Copy:** sentence case, plain language, typographic apostrophes (’) in visible text.
- **Dependencies:** ask before adding any.
- **Commits:** small, with a clear message about what changed and why.

## Definition of done (every milestone)
- Works on current Chrome, Safari and Firefox, desktop and phone.
- No console errors. Tests pass.
- Screenshot or short recording ready for the owner to review in the creative-direction chat.
