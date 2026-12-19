# Title screen notes (experimental, `src/site/title/`)

Status: **only phase 1 and the UI are built.** The session ran out of time. Phases 2, 3 and 5 (sound) and most of 4 are not built, and the finish tests were not run as specified.

## What works
- Standalone page `src/site/title/index.html` (serve `src/site` over http, open `/title/`).
- Stack: pencil background, four flames, logo, embers, head, UI. `LOGO_IN_FRONT_OF_HEAD` (default false).
- Background covers the viewport, anchored bottom centre. On narrow screens the scene shrinks so the head and logo fit the width, and the UI moves under the head. On wide screens the UI sits bottom right, beside the beard (no room under the head in the composite).
- Flames: stop-motion swaps at 8 fps per side with ±6 px, ±3% and ±2° jitter, sides half a step apart. Firelight (multiply plus screen) steps with the same random value, kept small so it pulses rather than flashes. Pencil lines shift ±1 px four times a second.
- Embers: 40 on desktop, 20 on phones.
- Head and logo, in plain CSS (a stand-in for phases 2 and 3, no face deformation): the head trembles ±1.5 px, breathes 2% and leans up to 6° toward the cursor; the logo sways ±0.5°.
- Click or tap: flame flare, ember burst, a 1 s bigger head shake, and the logo jolts up 6 px.
- UI: "Start falling", tagline, counter slot, "Sc. 1: title card". Start: head and logo fly up, flames fade, camera pans, then `title:start` on `window` and a "game goes here" placeholder.
- Counter: `/api/stats` every 30 s, shows the visitor tier ("Bots that fell in"). Unreachable or malformed: "counting starts soon". Two additions for the honesty rules: lab data is labelled "(lab test)", and a "+" follows the number when `counts_complete` is false. The API sends no CORS header, so the counter only loads when the page is served by the same worker.
- `prefers-reduced-motion`: no swaps, jitter, parallax or embers; a slow light flicker only.

## Layers: used or faked (`python3 tools/title/build.py` rebuilds `art/` and `layers.js`)
The raw files were not full-canvas layers, and several were missing. The tool finds each cropped layer in `title_MAIN_FINAL.png`; restacked, they differ from the composite by 2 of 255 on average.
- `title_bg.png`: **missing.** Rebuilt from the composite plus `assets/raw/art/bg_hearth.jpeg`, which is the same drawing (aligned, tone-matched). Used automatically if `title_bg.png` is delivered.
- Flames: only v1 and v2 per side, and they are **four separate flames at four places in the composite**, not versions of one flame. All four are shown; each gets two code-warped copies as extra stop-motion frames. No v3.
- `title_head_scream_lit.png`, `title_logo.png`: used, edges cleaned (1.5 px erode, edge colours rebuilt).
- `title_logo_letters.png`, `title_logo_paper.png`, `title_sweat_drops.png`: missing.

## Config constants (top of the script in `index.html`)
`LOGO_IN_FRONT_OF_HEAD`, `FLAME_FPS`, `FLAME_JITTER`, `PENCIL_SWAPS`, `EMBERS`, `PARALLAX`, `HEAD_FIT`, `TOP_SAFE`, `STATS_URL`, `STATS_EVERY_MS`. Deformation strength and eye positions do not exist yet (phase 2). Measured eye centres in the raw head image, for later: (686, 602) and (1030, 602), iris radius about 36 px.

## Not built
- Phase 2 (rubber face, eye fire, latex firelight): the head is one flat image; only the CSS tremble, breathing and lean exist.
- Phase 3 (logo intro, boil, ripple, glow): only the CSS sway and click jolt exist. `art/logo_mask.png` (R letters, G lower edge) is ready for it but unused.
- Phase 4: sweat and heat haze.
- Phase 5: scream reaction on the head, all sound, mute button.
- three.js is not in the repo. 0.185.0 is the newest npm release that ships the official minified builds.
- No WebGL, so there is no separate fallback path; the page is already plain CSS and Canvas.

## Testing done
One headless Chrome screenshot each at 1100 x 900 and 390 x 844 at about 3 s, after the last change. The only console message at 1100 x 900 was the blocked `/api/stats` request (CORS, see above); the phone run was not checked for console messages. The click reaction and the Start transition were not exercised in a browser. Not done: console-error capture, the 3-second bounding-box check, frame time, the 0/1/3 s screenshots, Safari and Firefox.
