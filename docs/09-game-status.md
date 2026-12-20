# 09 Game status (handoff, tag `game-v1`)

Numbering: `07-capacity-and-cost.md` keeps 07; this file replaces the old `07-game-status.md` (deleted). Values here are in code; docs/03 is the original spec.

## Structure (`src/site/game`)
| Path | What |
|---|---|
| `index.html` | The game: CSS, markup, one IIFE script (state, input, physics, spawn, render, `sfx` audio, cards, gauge, glow, embers, confetti) |
| `content.js` | Win-card copy, counter-panel copy, scam stat line. All `TODO-COMMS`; the scam stat is `TODO-VERIFY` |
| `stats.js` | Counter client: polls `GET /api/stats` every 30 s, "counting starts soon" if empty or unreachable |
| `art/` | Webp: walls (`back_*`, `side_*`), `obj_*`, doodles, `hearth`, `top`, `ui_*_bg` (torn-paper backgrounds) |
| `santa/`, `fonts/` | Santa puppet parts and faces; chimney-hand and Nunito Sans |
Also: `src/site/title/` (title page, see Open), `src/worker/` (trap and API, untouched by game work), `tools/art/` (art pipeline: `run_all.sh`, `snow.py`, `paper_bgs.py`, `check_tiles.py`), `docs/copy-review.md` (every content.js string with font and size).

## Run and test
```
cd src/site && python3 -m http.server 8000      # open /game/ (add ?debug for the overlay)
python3 tests/game_play.py                      # 84 checks, about 4 min (headless Chrome)
python3 tests/perf.py --dpr 1.5                 # frame time at 0, 600 and 1,000 m
python3 tests/wall_check.py                     # side wall darkness
python3 tools/art/check_tiles.py                # 3x3 seam check on the six wall tiles
python3 tests/shots.py <dir> title over level3 [--size 390x844]
sh tools/art/run_all.sh                         # whole art pipeline, raw to game
```

## Done
- Game, ragdoll Santa (arms raised, hands wobble), obstacles, snowflake pickup (owner's art, 25% bigger), lives, boost, pause, soundtrack toggle
- Local best score on start, game-over, win cards and the depth ruler
- Win card: confetti (off with reduced motion), copy from `content.js`, counter link, FTC line
- Live counter panel on the left (bots trapped, optional curious humans, flags "at least" and "test data")
- Depth glow from 40 m, soft flicker at the hearth, a few embers from about 250 m
- Walls tile exactly in both directions (min-error join, wrapping warps), checked 3x3
- Rough headline and note text (SVG displacement, static, off with reduced motion)
- Owner's torn-paper backgrounds on gauge, lives, counter, music and sound buttons, all three cards, red buttons and the bot note popup. All are nine-slice (`border-image`), so edges keep their shape at any size
- No dotted focus outline on red buttons: keyboard focus is a lift and a darker shadow
- Damage recording removed (see below); code-made hit sounds play

## Open
- **Tests:** `game_play.py` ends 82 pass, 2 fail. Both checks are out of date, not game bugs: "note jitter" reads `fillText`, but notes are now cached sprites; "torn edges" looks for clip-path masks, now `border-image`. Update both checks
- **Title page:** `src/site/title/index.html` has uncommitted-before-handoff edits from another thread (fire and logo canvas) plus `btn_how.webp`, `btn_play.webp`. Committed as found, not reviewed or tested here
- **Counter page:** `/counter/` does not exist; the win-card link would 404. Confirm the URL
- **"How it works" screen** not built; gingerbread has no art
- **Copy:** all `TODO-COMMS`. FTC figure ($12.5 billion, 2024) was written from memory: verify
- **Damage sound:** `sound/damage.m4a` (supplied recording, rights unconfirmed) was removed. It is still in git history. Re-add only with confirmed rights, set `DAMAGE_FILE`
- Soundtrack mix not ear-checked against the hit sounds
- Font rule: counter title (19 and 15 px) and "counting starts soon" on phones (16 px) use Hand below 20 px
- Game-over and win cards use the older, narrower paper; check text near the edges

## Known issues and risks
- Frame time (headless, software render, DPR 1.5, worst of 600 frames): 0 m 22 ms, 600 m 23 ms, 1,000 m 28 ms (2 frames over 25). Compositing of the glow layer is not measured. Check a real device
- Safari, Firefox and real phones not tested by hand (headless Chrome only). Safari has no canvas filter, so on-wall notes stay plain there
- Counter assumes `/api/stats` on the same origin; otherwise set `window.STATS_URL` (and the Worker needs CORS)
- Short phones: the start card scrolls if taller than the screen
- `wrangler.toml` holds a staging D1 id (an identifier, not a secret). Production id is a placeholder; do not deploy
- `game_play.py` can flake under load on "play again after win" and art-load checks
