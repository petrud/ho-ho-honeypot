# 07 Game status

Source: `src/site/game/index.html`. Values below are in code; docs/03 is the original spec.

## File map (`src/site/game`)
| Path | What |
|---|---|
| `index.html` | The whole game: CSS, markup, one IIFE script. Sections: state, input, physics (ragdoll), spawn, render, `sfx` audio module, UI cards, gauge |
| `art/` | Webp: `back_*`, `side_*`, `paper`, `obj_*` (obstacles, pickups), `doodle_*`, `fx_flames`, `hearth` |
| `santa/parts/`, `santa/faces/` | Santa puppet pieces and face states |
| `fonts/` | chimney-hand (headings) and Nunito Sans (small text) |
| `sound/damage.m4a` | Supplied hit and game-over recording. Played from 0.64 s for 0.4 s (`DMG_SKIP`, `DMG_LEN`) |

All other sounds, the soundtrack and the code-drawn fallbacks are made in code.

## Tuned values that differ from docs/03
| Item | docs/03 | Now |
|---|---|---|
| Fall speed | `240 + 520·p^1.15` | `<200 m: 200 + 130·(m/200)`; after: `330 + 370·((m−200)/1025)^.9` px/s |
| Obstacle gap | `(300−175p)·S·rand(.8–1.25)` | `(450−262p)·S·rand(.8–1.25)·(1−.02·(level−1))` |
| First 100 m | not specified | exactly 4 obstacles, 800 px apart |
| Lane | not specified | every row keeps a clear lane of 2.5× Santa's width |
| Santa size | prototype size | `SK=1.275`; hit shapes `HITK=.8` of drawn size |
| Obstacle size | prototype | `OS=1.3` |
| Boost | speed ×1.9, 1.1 s | world scrolls at ×0.5 for 1.1 s, Santa pushed up ~150·S px; cooldown 4 s |
| Chill pill | not in spec | 3 s at ×0.8 speed; restores one life (max 3) |
| Invulnerability | not specified | 1.5 s after a hit |
| Obstacle mix | percentage table | weights: cane .20, gift .17, ball .12, tree .12, phone .11, reindeer .09, stocking .08; gingerbread 0 (no art) |
| Unlock level | all from start | gift, ball 1; cane 2; tree 3; reindeer 4; stocking, phone 5 |
| Levels | not in spec | one per 100 m, levels 1–12, FINAL STRETCH from 1,200 m |
| Render scale | not specified | DPR capped 1.5; steps down 1.5 → 1.25 → 1 automatically on slow frames |

## Done
- Game, ragdoll Santa, all obstacle art, pickups, levels with banner and sound
- Lives, chill pill, boost with cooldown ring, pause (P or Esc), win and game-over cards
- Onboarding notes, bot-themed toasts, game-over jokes, scam tips
- Sounds: hits (recording, code fallback), level airhorn, pill chime, boost
- Soundtrack: looping hardstyle "Deck the Halls", off by default, own toggle, follows mute and pause
- Local high score: best depth and level (start card, game-over card, ruler label)
- `prefers-reduced-motion` respected; keyboard controls

## Open
- Live counter and "How it works" screen: not built (brief was incomplete)
- Gingerbread has no art (code-drawn, share 0)
- No tuned or ear-checked mix of the soundtrack against the recording
- Safari, Firefox and real phones not yet tested by hand (headless Chrome only)
- Damage recording: confirm rights before the open-source release

## Known issues
- Frame time (headless software render, DPR 1.5): 19 ms average, 34 ms worst at 600 m. Not measured on real devices
- Soundtrack cost is estimated offline (~0.2 ms main thread per second of music), not profiled live
- `game_play.py` can flake under load on "play again after win" and art-load checks

## Run and test
```
cd src/site && python3 -m http.server 8000      # open /game/ (add ?debug for the overlay)
python3 tests/game_play.py                      # 84 checks, desktop and phone, ~4 min
python3 tests/sound_check.py                    # sound levels and music cost
python3 tests/perf.py --dpr 2                   # frame time, 3 min (--rev HEAD to compare)
python3 tests/shots.py assets/processed/screens title over [--size 390x844]
node --check tests/game_harness.js              # after editing the harness
```
Tests use headless Chrome at `/Applications/Google Chrome.app`.
