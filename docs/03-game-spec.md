# 03: Game spec

All values below are tuned in `prototype/down-the-chimney.html`. Port them as they are, then tune only with the owner's approval.

## Core loop
Santa falls down an endless-feeling chimney. The player steers him to avoid obstacles. Reach the hearth at **1,225 m** (12/25) to win. Three hits and he is "wrapped."

## Controls
| Input | Action |
|---|---|
| Mouse move / finger drag | Santa's chest is pulled toward the pointer |
| Arrow keys | Move the steering target |
| Mouse click / Space / on-screen "boost!" button | Rocket boost |
| Enter / Space on focused buttons | Start, retry |

## World and camera
- Side view, chimney shaft centred: width = `min(560px, 80% of viewport)`. Scale factor `S = clamp(shaftW/520, 0.68, 1.08)` applied to all sizes.
- 36 px per metre. Target depth 1,225 m.
- Back wall scrolls at 0.7x (parallax); side walls, obstacles and notes at 1x.
- Steering target limited to the shaft and to 16–62% of screen height.

## Speed and difficulty
- Base fall speed: `240 + 520 × progress^1.15` px/s (progress = depth / 1,225 m). Roughly triples by the bottom.
- Obstacle spacing: `(300 − 175 × progress) × S × random(0.8–1.25)` px.
- Moving obstacles drift faster with depth.

## Rocket boost
- Speed × 1.9 for 1.1 s, eased in quickly and out more slowly.
- Cooldown 4 s, shown as a red ring filling on the button.
- Visuals: rocket on Santa's back, upward flame particles, "whoosh!!" label, light shake.
- The win screen shows the time to the hearth, which makes boosting worth the risk.

## Lives and hits
- 3 lives, shown as Santa hats top-left; lost hats get a pencil cross.
- On hit: 1.5 s of invulnerability (blinking), confetti burst in the obstacle's colours, knock-back, screen shake (off with reduced motion), the obstacle disappears.

## Obstacles (spawn share)
| Type | Share | Collision | Notes |
|---|---|---|---|
| Candy cane | 28% | Bar from either wall (32–60% of shaft width) + hook circle | Static |
| Present | 22% | Box | Drifts sideways deeper down |
| Bauble | 16% | Circle | Drifts |
| Christmas tree | 17% | Three tier boxes | Slow drift |
| Gingerbread man | 17% | Circle | Spins and drifts |
About 30% of obstacles get a handwritten note with an arrow pointing at them.

## Ragdoll (Verlet)
- 11 points: head, chest, pelvis, 2 elbows, 2 hands, 2 knees, 2 feet. Sticks between them plus a head–pelvis spine stick. 8 constraint iterations, fixed 60 Hz step.
- Chest spring toward the target (stiffness 95, damping 0.84). Head and pelvis springs keep him upright (stiffness 40).
- Hands float up strongly, knees slightly, feet barely, plus a little flutter, so he reads as falling but stays upright.
- When the photo parts arrive, each body part image is drawn along its stick with a little overlap at the joints.

## Text moments
- Every 150 m a taped note appears for 6 s, alternating between a Christmas fact and a scam tip.
- Facts and tips live in one content file so they can be edited and fact-checked. **Every fact must be checked before launch.**

## Screens
- Start, game over (depth, personal best, one scam tip), win (time, link to the live counter).
- Personal best is stored in localStorage, wrapped in try/catch.

## Later (only if time allows)
- Share card with depth or time.
- Win screen showing the live "bots still falling" number from the stats API.
- Sound (off by default).
