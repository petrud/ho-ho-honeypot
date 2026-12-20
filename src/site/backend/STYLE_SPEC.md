# Bot’s-eye view: style spec

Measured from the three reference images before any page code. Visual language only. No reference text, brands, names, or logos are copied.

Source files (the brief named `assets/raw/reference/`; the files live here):

| File | Size | Role |
|---|---|---|
| `assets/raw/references/ref_backend_budget.png` | 1562 × 1578 | Dither field, dotted header, square bar, pill button, rounded black panel |
| `assets/raw/references/ref_backend_transmission.png` | 1128 × 1502 | Pure black page, wide-tracked mono labels, thin large numerals, solid blocks |
| `assets/raw/references/ref_backend_glass.png` | 1134 × 1094 | Hairline dimensions, arrows, dotted ticks, thin circle, edge tag, small labels |

The finished page is a full-height two-column tool, not a floating poster card. It takes:

- black field, type, and spacing from TRANSMISSION and GLASS
- dither edge, 5×7 header, square bar, and pill from BUDGET
- dimension lines, arrows, dotted ticks, and thin circle from GLASS

---

## 1. Colour

Exact black from TRANSMISSION and GLASS, and from the BUDGET panel interior: **`#000000`**. Page background is this black. No grey wash, no gradient, no glow.

| Token | Hex | Where measured | Use on our page |
|---|---|---|---|
| `--bg` | `#000000` | TRANSMISSION corners; GLASS corners; BUDGET panel centre `(781, 789)` = `(2,2,2)` | Page, columns, code blocks |
| `--text` | `#f4f4f4` | TRANSMISSION title peak ~`(244,244,244)`; BUDGET labels peak ~`(252,252,252)` | Primary labels, body, code |
| `--text-strong` | `#ffffff` | BUDGET filled squares `(254,254,254)`; 5×7 dots peak `(255,255,255)` | Filled bar squares, 5×7 dots, large counters |
| `--text-dim` | `#b0b0b0` | GLASS primary label peak ~`(186–203)`; TRANSMISSION body samples ~`(178–208)` | Secondary labels, “updated Ns ago”, event meta |
| `--text-mute` | `#8a8a8a` | GLASS hairline is darker; this is the quietest grey that still clears WCAG AA on black (6.08:1) | Hairlines may be dimmer; **text** stays at or above this |
| `--bar-empty` | `#6e6e6e` | BUDGET unfilled squares centre `(112,112,112)` / mean ~102–106 | Empty bar squares only, never text (4.12:1, fails AA) |
| `--bar-gap` | `#1e1e1e` | Gap between BUDGET squares `(30,30,30)` | Hairline gaps if a square gutter needs a fill; default is page black |
| `--line` | `#6a6a6a` | GLASS dimension line peak `(96,96,96)` at mid-stroke, with anti-aliased shoulders | Hairlines, arrows, dotted ticks, circle. Decorative, not text |
| `--pill-fill` | `#f9f9f9` | BUDGET pill fill `(249,249,249)` / `(253,253,253)` | Copy buttons |
| `--pill-text` | `#111111` | BUDGET pill label `(16,16,16)` / `(17,17,17)` | Copy button label |
| `--dither-light` | `#e0e2e6` | BUDGET dither light `(224,226,228)` | Light cells of the left-edge dither |
| `--dither-dark` | `#202224` | BUDGET dither dark `(32,34,36)` | Dark cells of the left-edge dither |
| `--accent` | `#e2434b` | Project marker red, not from the references | Fake-key alarm and one small status square only |

BUDGET’s outer field is a photographed dither: light left ~`(202–226)`, dark right ~`(30–52, 28–50, 26–47)`. That photographic grey is **not** the page colour. Our page stays `#000000`. The dither is a generated edge texture, not a photo.

Contrast on `#000000`:

| Pair | Ratio | AA |
|---|---|---|
| `#f4f4f4` text | 19.09 | pass |
| `#b0b0b0` dim text | 9.68 | pass |
| `#8a8a8a` mute text | 6.08 | pass |
| `#e2434b` accent | 5.14 | pass for normal text |
| `#6e6e6e` empty squares | 4.12 | decorative only |

No other hue. No neon, no glow, no gradient.

---

## 2. Type

### 2.1 Body and labels: IBM Plex Mono

Licence check:

- **IBM Plex Mono**: SIL Open Font License 1.1. Copyright 2017 IBM Corp. Reserved Font Name “Plex”. Free to self-host, embed, and redistribute with the licence file.
- **JetBrains Mono**: SIL Open Font License 1.1. Copyright 2020 The JetBrains Mono Project Authors. Same freedoms.

**Choice: IBM Plex Mono.** It is the closer match to the references: even stroke, technical grotesque, true Light / ExtraLight for the large counters. JetBrains Mono is a coding face with a taller x-height and a dotted zero; the reference labels are quieter and more widely tracked.

Self-host the files. No Google Fonts request. Weights to ship: ExtraLight 200, Light 300, Regular 400, Medium 500. Include `OFL.txt`.

Look, measured from TRANSMISSION (canvas 1128 × 1502):

| Role | Measured | Look |
|---|---|---|
| Header label | y 74–105, **32 px** tall, left margin **~90 px** (8% of width) | Uppercase, wide tracking, light grey-white |
| Body / manifesto | line box **26 px**, leading **42 px** (16 px gap) | Uppercase, wide tracking, regular weight |
| Emphasis line | **30 px** tall, peak white | Same family, heavier or brighter, still tracked out |
| Large numeral | **98 px** tall, stroke **~12 px** (stroke/height ≈ 0.12) | Thin, light, slightly cool white `(240,240,242)` |
| Footer label | ~ same size as body | Uppercase, tracked |

Letter-spacing, TRANSMISSION:

- Title `TRANSMISSION_05`: glyph width median **20 px**, gap median **7 px**, so tracking ≈ **0.22 em** at 32 px.
- Body: glyph width median **17 px**, gap median **11 px**, character pitch **26–28 px**. Tracking is wide; word gaps are about **37 px**.
- Labels are uppercase. Our page uses the same: small uppercase labels, wide tracking.

BUDGET labels (on the 1562-wide card):

- `SPENT:` / `LIMIT:` line box **24 px** (y 728–751), peak `(252,252,252)`, tracking similar to a spaced mono.
- Warning lines **24 px**, leading **40 px**.

GLASS labels:

- Top-left primary **14 px** tall (y 128–141), peak ~`(186–203)`.
- Top-left secondary **14 px** tall (y 146–159), peak ~`(148–187)`, quieter.
- Tick labels **15 px**.
- Footer primary **14 px**, secondary **16 px**.
- Right-edge tag: letters **21–28 px** tall, stacked vertically, right margin **50 px**.

Our build targets (desktop 1100 × 900, each column ~550 px):

| Role | Size / weight / tracking |
|---|---|
| Column header (5×7, not mono) | see §3 |
| Small label | IBM Plex Mono 11–12 px, 400, uppercase, `letter-spacing: 0.18em`, colour `--text-dim` |
| Body / code | IBM Plex Mono 13 px, 400, `line-height: 1.55`, colour `--text` |
| Tab | IBM Plex Mono 11 px, uppercase, `letter-spacing: 0.14em` |
| Large counter | IBM Plex Mono ExtraLight 200, **56–64 px**, tabular lining figures, colour `--text-strong` |
| Counter caption | IBM Plex Mono 11 px, uppercase, `letter-spacing: 0.18em` |
| Event row | IBM Plex Mono 12 px, tabular figures |
| Footer note | IBM Plex Mono 10–11 px, uppercase, `letter-spacing: 0.16em`, `--text-dim` |

Numbers use `font-variant-numeric: tabular-nums` and a fixed min-width so updates do not shift layout.

On phone (390 × 844) keep the same sizes; do not shrink body below 12 px.

### 2.2 Dotted pixel display: 5×7 grid, drawn in code

Measured from BUDGET `BUDGET` (crop of the panel title):

- Glyph grid: **5 columns × 7 rows**. Six letters occupy **30** dot-columns.
- Dot size: median **6 × 6 px** (range 5–7).
- Dot pitch: **8 px** horizontal and vertical (gap ≈ 2 px).
- Row centres: 577.6, 585.5, 593.5, 601.4, 609.4, 617.4, 625.2. Pitch **7.8–8.0 px**. **7 rows**.
- Title box: x 320–606, y 575–628. Height **54 px**. Width **287 px**.
- Intra-letter column gap: **1–3 px**. Inter-letter gap: **11–12 px**.
- Dot colour: near-white, peak `(255,255,255)`.
- Dots are slightly soft squares, not circles.

Build: canvas or SVG, 5×7 bitmaps, square dots, no font file. Headers `THE_TRAP.SRC` and `LIVE_FEED` use this face. Scale the cell so the header fits the column: desktop cell ≈ 4 px dot + 1 px gap (pitch 5), phone cell ≈ 3 px dot + 1 px gap. Keep 5×7, square dots, and the wide letter gap.

Underscore and period are part of the header strings and must exist in the 5×7 set.

### 2.3 Large numerals

TRANSMISSION `99%` is a thin light grotesque, not a heavy mono. Height 98 px on a 1502 px poster (6.5% of height). Stroke ~12 px.

Our counters use IBM Plex Mono ExtraLight so the figures stay tabular and fixed-width. Colour `--text-strong`. No animation of size or position.

---

## 3. Layout and margins

### TRANSMISSION (poster, 1128 × 1502)

- Left margin **~88–95 px** (~8% of width).
- Top margin to header **74 px** (~5% of height).
- Content is a single left-aligned column. Right side is open black.
- Solid blocks sit under the header, full content width, height **80 px**, with **8 px** black gaps. Those blocks are a different device from the BUDGET square bar. Our counters use the BUDGET square bar, not these solid slabs.

### GLASS (1134 × 1094)

- Left margin **67–69 px**. Top margin **61 px**. Right margin to the vertical tag **50 px**. Bottom margin **66 px**.
- Large empty black field. The diagram sits in the middle band. Labels sit in the corners.

### BUDGET panel (card on the dither field)

- Panel box: x 257–1325, y 508–1068. Size **1069 × 561**.
- Corner radius **~50 px** (left edge walks from x 293 at y 508 to x 257 at y 558).
- Inner padding: title x 320 → **~63 px** from panel left; bar x 319 → **~62 px**; bar end 1263 → **~62 px** from panel right; title top 575 → **~67 px** from panel top; warning bottom 1000 → **~68 px** from panel bottom.
- This rounded panel is the only large rounded rectangle in the three references. Our page is full-bleed black like TRANSMISSION/GLASS. We do **not** wrap each column in a 50 px card. Small rounding is allowed only on the pill button.

### Our page

Desktop 1100 × 900:

- Full viewport, `#000000`.
- Left dither strip: **48–64 px** wide, full height, generated, like the BUDGET left field. Not a photo.
- Then two columns, **50 / 50**, each `overflow: auto`, independent scroll.
- Column padding: **28–32 px** (scaled from the 8% TRANSMISSION margin and the ~62 px BUDGET panel pad).
- Hairline column divider: 1 px `--line` or a 1 px `#1a1a1a` rule.
- Vertical edge tag optional, GLASS-style, our words only: e.g. `TRAP` or `FEED`, never a reference name.

Phone 390 × 844:

- Stacked. Dashboard first, code second.
- Dither strip shrinks to **24–32 px** or sits as a top band.
- Each section scrolls with the page.

Logo lockup, top of the page or top of the left column:

- Small dithered Santa-hat glyph, generated, same square-dither language as the edge texture.
- Words **HO HO HONEYPOT** in IBM Plex Mono, uppercase, tracked like the TRANSMISSION header.

---

## 4. Segmented bars (BUDGET)

Measured bar, panel interior:

- **50 columns × 3 rows** of squares.
- Square size: median **15 × 15 px** (range 13–16).
- Column gap: median **4 px** (range 3–6). Pitch ≈ **19 px**.
- Row gap: **1 px** of black (row bands y 795–809, 811–825, 827–841).
- Bar box: x 319–1263, y 795–841. Width **945 px**. Height **47 px**.
- Filled square: near-white, centre `(254,254,254)`, mean lum ~215.
- Empty square: mid grey, centre `(112,112,112)`, mean lum ~85–105, max ~120. Token `--bar-empty` `#6e6e6e`.
- Fill ratio in the reference: **35 / 50 = 0.70**, matching the spent/limit figures in that image.

Dithered end:

- Last filled column (x 965) stays bright, with a broken, dithered bottom edge on each square (pixel dump: last rows mix `#` and `+` instead of a clean fill).
- First empty columns (x 984+) are uniformly dim, with slight edge noise.
- Build: after the last fully filled column, draw **one** transition column as a checker/dither mix of white and `--bar-empty`, then dim squares to the end. The transition column is the “dotted dither fade”.

Our counters:

- Same construction: small squares, 3 rows for the three tier bars, 1 px row gap, ~3–4 px column gap.
- Desktop square **8–10 px** so a column can hold ~28–36 squares.
- Deepest-dive bar: one long square bar, same squares, plus GLASS dimension annotations.
- Scale grows with the maximum floor. Empty state: no fake fill. Show the empty-state line, not a zero bar pretending to be data.

TRANSMISSION’s 80 px solid blocks are **not** used for the counters.

---

## 5. Pixel-dither texture (BUDGET)

Left field of BUDGET is a coarse ordered dither of a soft shape:

- Cell: dark run **~14 px**, light run **~14 px**, period **~28 px**.
- Light cell `(224,226,228)`. Dark cell `(32,34,36)`.
- Pattern: scattered squares, then checkerboard, then larger merged blocks. Edges are hard, not blurred.
- A vertical label sits in the lower-left of the light field, rotated, dark on light. We do **not** copy that label.

Our page:

- Generate the dither in code (canvas). No photo.
- Place it as a **left-edge strip**, full height, fading into `#000000` toward the content (BUDGET’s dither breaks into the dark field with a ragged pixel edge).
- Same 14 px cell on desktop; 8–10 px on phone.
- Colours: `--dither-light` and `--dither-dark` on the strip; the fade uses fewer light cells until only black remains.
- Santa-hat glyph uses the same cell language, small, next to HO HO HONEYPOT.

---

## 6. Pill button (BUDGET)

Measured `DETAILS` pill:

- Box **185 × 47 px**.
- Fill `(249–253)`. Label `(16–17)`.
- Fully rounded ends: radius **≈ 23–24 px** (half the height). Capsule, not a 4 px rounded rect.
- Label uppercase, ~15–16 px, centred, no border, no shadow, no glow.
- Horizontal padding ≈ **(185 − label width) / 2**. Label x 1104–1230 inside pill 1076–1260 → **~28 px** side pad.

Our copy buttons: same capsule, `--pill-fill` / `--pill-text`, IBM Plex Mono uppercase, height **32–36 px** on desktop so it fits a code toolbar. Focus: 2 px `--text` outline, offset 2 px. No other pill-shaped chrome.

---

## 7. Annotation lines (GLASS)

Hairlines:

- Dimension line y 682–685: visible stroke **~2 px** with anti-aliased shoulders; mid-stroke `(96,96,96)`. Second line y 785–788 similar, mid `(93,93,93)`.
- Build as **1 px** CSS/SVG strokes in `--line` `#6a6a6a`. No glow.

Arrowheads:

- Left head of the long dimension: y 678–689 (**12 px** tall), tip x 68–76. Small filled triangle, same grey as the line.
- Both ends of a dimension carry arrowheads.

Dotted ticks:

- Vertical drops under tick labels. Dot pitch ≈ **11–12 px** (bright peaks at y 442, 451–452, 463, 475). Dot width **~2 px**. Colour dim grey, peak ~`(100–103)`.
- Used on our deepest-dive scale as floor markers.

Thin circle:

- Solid ring, not dotted. Top of ring y **476**, bottom y **648**. Centre ≈ `(882, 562)`. Radius ≈ **86 px**.
- Stroke ≈ **3–4 px**, light grey, peak ~`(175–220)`.
- Optional on the deepest-dive scale to mark the current floor. One circle only.

Labels:

- Small, top-left of a figure, two lines: primary then quieter secondary. GLASS primary 14 px, secondary 14 px.
- Tick labels sit **above** the dotted drops, centred on the tick.
- A short `X` mark sits at the right end of the lower dimension (x ~1018–1025). We may use a floor number there instead of `X`.

Our use:

- Deepest-dive: long square bar, dimension line underneath with arrowheads, dotted ticks at floor marks, label `floor N, self-identified as X`.
- Scale grows with max floor. Ticks stay aligned to the bar. Labels do not jump when the number updates.

---

## 8. Label placement

From the three images:

| Pattern | Reference | Our use |
|---|---|---|
| Small caps, top-left of a block | GLASS `BMD: RANGE` + quieter second line | Section labels: `DEEPEST DIVE`, `EVENT FEED` |
| Wide-tracked header, top-left | TRANSMISSION header; BUDGET 5×7 title | `THE_TRAP.SRC`, `LIVE_FEED` |
| Pair of labels above a bar, left and right | BUDGET `SPENT` left, `LIMIT` right | Counter caption left, optional max or share right |
| Vertical tag on the right edge | GLASS stacked letters, 50 px from the right | Optional `FEED` / `TRAP` tag |
| Vertical tag on the left edge | BUDGET rotated label in the dither | Do not copy. Our left edge is dither + logo only |
| Footer, small, bottom-left | GLASS two-line credit; TRANSMISSION mark + domain | Privacy note, `Source code`, `Back to the chimney` |

---

## 9. What we will not take from the references

- Any reference wording, brand, URL, or logo.
- The BUDGET photographic dither photo. We generate dither.
- The BUDGET 50 px floating card as the page chrome.
- TRANSMISSION solid 80 px slabs as the counter bars.
- Rounded “app cards”, drop shadows, glass blur, neon, glow, gradients.
- Colour other than black, white, grey, and `#e2434b` on the fake-key alarm and one status square.

---

## 10. Motion, focus, stability

- `prefers-reduced-motion: reduce`: no blinking cursor, no bar animation, no fades.
- Otherwise the LIVE_FEED cursor is a small square that blinks. The one status square may use `--accent` when the fake-key alarm is live.
- Keyboard: tabs, copy, WILD/LAB, links. Visible focus.
- Text and numbers keep size and position while data updates. Digits are tabular.

---

## 11. Build notes that are not style

These do not change the look. They affect later steps.

- `GET /api/stats` today returns `source`, `updated_at`, `tiers`, `deepest`, `curious_humans`, `trap_status`. It does **not** return a last-20 event list. The worker is out of scope. The event feed will render events if the payload has them; otherwise it stays in the empty state. No invented rows.
- Empty / unreachable API: **WAITING FOR THE FIRST BOT**. Never show zeros as data.
- Lab data labelled LAB, never added to wild totals.
- Title link: the brief says add “See the back end” on the title screen in `src/site/title/`. The public start screen is also served from `src/site/index.html`. Step for the link waits until after this spec is approved.

Waiting for **go** before any page HTML, CSS, JS, or font files.
