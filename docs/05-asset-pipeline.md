# 05: Asset pipeline

## Principle
The owner delivers raw art into `assets/raw/`. Scripts in `tools/` process it into `assets/processed/`. Raw files are never edited. Every asset has a code-drawn fallback, so the game always runs.

## Naming
`<group>_<name>[_<variant>]_v<boil frame>.png`
- Group: `bg` (background), `obj` (obstacle), `ui`, `fx`, `santa`.
- Variant: `a`, `b`, `red`, `gold` and so on.
- Boil frame: `v1`, `v2`, `v3` (hand-traced versions of the same drawing).

## Asset list
| File(s) | Content | Delivered as |
|---|---|---|
| `bg_paper.png` | Photographic paper texture | Square, large |
| `bg_back_v1–v3.png` | Light, sparse back-wall bricks | 3:1, pencil on white |
| `bg_side_v1–v3.png` | Dense, darker side-wall bricks | 3:1, pencil on white |
| `bg_top.png` | Chimney top with snow (opening) | 16:9, pencil on white |
| `bg_hearth.png` | Hearth at the bottom (ending) | 16:9, pencil on white |
| `bg_doodles.png` | Sheet of loose doodles and arrows | Square, pencil on white |
| `obj_gift_{green,red,blue}_v1.png` | Presents | Square, pencil + marker |
| `obj_bauble_{red,gold}_v1.png` | Baubles | Square |
| `obj_tree_{a,b}_v1.png` | Christmas trees | Square |
| `obj_ginger_{a,b}_v1.png` | Gingerbread men | Square |
| `obj_cane_v1.png` | Candy cane, hook on the right | 4:1 |
| `obj_key_v1.png` | Golden key | Square |
| `ui_hat.png` | Santa hat (lives) | Square |
| `fx_rocket_v1.png`, `fx_flame_v1–v3.png` | Rocket, flames | Square |
| `santa_head_{calm,panic,dizzy,joy}.png`, `santa_torso.png`, `santa_upperarm_{l,r}.png`, `santa_forearm_{l,r}.png`, `santa_thigh_{l,r}.png`, `santa_shin_{l,r}.png` | Photo Santa parts | Transparent PNG, consistent lighting |

## Processing rules
**Pencil layers (backgrounds, doodles)**
1. Convert to greyscale, then adjust levels so the paper is pure white and the graphite keeps its texture.
2. Tiles: make them seamless (offset by half, blend the seam, check by tiling 3×3).
3. Keep white. The game draws these with `multiply`, so white disappears over the paper texture.
4. Align v1–v3 so bricks sit in exactly the same place (allow only line wobble).

**Marker objects**
1. Flood-fill the white background from the image edges to transparency. Interior whites (icing, highlights) stay solid because the outline is closed.
2. Trim to content, add 4% padding, check the edges for halos.
3. Keep colour; draw with normal blending so objects are opaque over the bricks.

**Photo Santa parts**
1. Delivered already cut out. Check that every part extends past its joint so the pieces overlap when they swing.
2. Record each part's pivot points in `manifest.json`.

**All**
- Export at 2× the largest size used in game, as WebP with a PNG fallback.
- Report file sizes; keep the total page weight reasonable for phones.

## manifest.json
Lists every asset with its file paths, size, pivots (for Santa) and `ready: true/false`. The game draws the code version whenever `ready` is false or a file fails to load.

## Quality check before an asset is marked ready
- Matches the approved reference style (owner confirms in the creative-direction chat).
- No AI-garbled text, no signatures or watermarks.
- No resemblance to any existing studio or brand character.
- Reads clearly at game size on a phone.
