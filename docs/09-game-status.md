# 09 Game status

Numbering: `07-capacity-and-cost.md` keeps 07; this file replaces the old `07-game-status.md` (deleted). Values here are in code; docs/03 is the original spec.

## Structure
One origin. `npm run dev` serves the Worker, the start screen, the game, and the trap together.

| Path | What |
|---|---|
| `src/site/index.html` | Start screen at `/`. Play goes to `/game`. How it works goes to `/how/`. Hidden `/chimney/1` lure and HTML comment stay on this page |
| `src/site/title/` | Title art, `layers.js`, button images. `/title/` redirects to `/` |
| `src/site/how/index.html` | Plain How it works page. Copy is `TODO-COMMS`. No link into `/chimney/*` |
| `src/site/game/index.html` | The game: CSS, markup, one IIFE script |
| `src/site/game/content.js` | Win-card copy, counter-panel copy, scam stat line, snowflake "Power up!", personal-best lines. All `TODO-COMMS`; the scam stat is `TODO-VERIFY` |
| `src/site/stats.js` | Shared counter client for the start page and the game. Polls `GET /api/stats` every 30 s. Uses only `tiers.visitor.count`. Empty, zero, or unreachable shows "counting starts soon" |
| `src/site/name.js` | `GAME_NAME`, "Ho Ho Honeypot". Signed off |
| `src/site/fonts/` | Shared Chimney Hand files, plus self-hosted Roboto 400 and 500 for body copy |
| `src/site/game/art/`, `santa/`, `sound/` | Game art, Santa puppet, `damage.m4a` |
| `src/worker/` | Trap and API. Staging runs the Worker first, then falls through to static assets for `/`, `/game`, and `/how/` |
| `tools/art/`, `tools/title/` | Art pipelines |
| `docs/copy-review.md` | Every `content.js` string with font and size |

`assets/raw/` is not in the Worker asset directory.

`.DS_Store` is in `.gitignore` and is not tracked. Finder can recreate it on disk. Wrangler uploads files from `src/site` even when git ignores them, so keep those files out of the site folder. The 20 Dec 2026 staging deploy no longer serves `/.DS_Store` or `/game/.DS_Store`.

## Run and test
```
npm run dev                                         # http://127.0.0.1:8787/  start screen
                                                    # /game  game (assets redirect /game to /game/)
                                                    # /how/  how it works
                                                    # /api/stats, /chimney/*, /santa-admin  trap and API
npm test                                            # Worker unit tests
python3 tests/game_play.py                          # game play-through (headless Chrome)
python3 tests/jump_hearth.py <dir> hearth over      # test-only jump to the hearth or game-over card
python3 tests/perf.py --dpr 1.5                     # frame time at 0, 600 and 1,000 m
python3 tests/wall_check.py                         # side wall darkness
python3 tools/art/check_tiles.py                    # 3x3 seam check on the six wall tiles
python3 tests/shots.py <dir> title over level3 [--size 390x844]
sh tools/art/run_all.sh                             # whole art pipeline, raw to game
```

Local D1 needs `schema.sql` applied once: `npm run db:local`. `HASH_SALT` stays in `.dev.vars` or a platform secret, never in the repo.

## Production
Do not deploy production. Production route config was left unchanged: the Worker still runs first only for `/chimney/*`, `/santa-admin`, and `/api/stats`. Because `/` is already a static asset in production, a future production deploy would serve `src/site/index.html` as the start screen without a Worker `/` handler.

Production still needs, before any deploy:
- the Valtech owner to confirm the domain
- the real production D1 id in place of the placeholder
- `HASH_SALT` as a production secret
- a dry run, then a staging deploy, then production

## Done
- Game, ragdoll Santa, obstacles, snowflake pickup, lives, boost, pause, soundtrack toggle
- Start screen at `/`, game at `/game`, shared fonts, shared counter client
- Live counter on the start screen and the game left panel
- Win card: confetti, copy from `content.js`, no `/counter/` link
- FTC line uses the docs/01 wording and is marked `TODO-VERIFY`
- Torn-paper backgrounds use nine-slice `border-image`
- Hit and game-over sound: `sound/damage.m4a`
- `.DS_Store` files removed from the repo on disk; staging no longer serves them
- Body copy is self-hosted Roboto 400 and 500. Chimney Hand stays for headings, notes and buttons. No Google Fonts request on `/`, `/game/` or `/how/`
- Full-lives snowflake pickup pops "Power up!"
- Soundtrack is on by default and starts on Start falling. A manual off is remembered in `localStorage`
- Depth-ruler hearth icon is a flame cut from `fx_flame_sheet`. The old code-drawn icon stays as fallback
- Personal best shows on the start screen and both end cards as "your best: X m", stored on this device only
- Start screen has extra fireplace sparkles, and a public-domain fireplace loop. On a phone the loop waits for a real tap (touchend), then keeps playing when the phone locks. Main menu returns to that same title page so the fire can resume without a second tap

## Open
- **Next step:** real AI-agent traffic against the lab deployment, to see how the backend classifies and counts named models. 
- **"How it works" screen** is a plain stand-in. The owner has not designed it yet
- Gingerbread has no art
- **Copy:** all `TODO-COMMS`. `GAME_NAME` is signed off as Ho Ho Honeypot
- FTC figure still needs a check against the primary source
- Soundtrack mix not ear-checked against the hit sounds. Music gain is 0.1, below the effects gain of 0.3
- Font rule: some counter strings still use Hand below 20 px
- Game-over and win cards use the older, narrower paper; check text near the edges
- Title fire-through, mouth Play button, and the two title button images still need an owner review
- `llms.txt` still starts with "Down the chimney" because that lure text was left unchanged
- Trap pages in `src/worker/html.js` still name Nunito Sans. Those pages were left unchanged
- docs/02 still names Nunito Sans for body copy. The site now uses Roboto
- Safari soundtrack unlock on Start falling was not checked: Safari remote automation is off

## Known issues and risks
- Frame time (headless, software render, DPR 1.5, worst of 600 frames): 0 m 22 ms, 600 m 23 ms, 1,000 m 28 ms. Do not add more per-frame effects. Check a real device
- Safari, Firefox and real phones not tested by hand
- Short phones: the game start card scrolls if taller than the screen
- `wrangler.toml` holds a staging D1 id (an identifier, not a secret). Production id is a placeholder; do not deploy
- `game_play.py` can flake under load on "play again after win" and art-load checks
- If Finder writes `.DS_Store` back into `src/site`, the next staging deploy can upload it again. Delete those files before deploying
