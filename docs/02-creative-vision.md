# 02: Creative vision

## The feeling
We are inside an animation studio's pre-production: a storyboard on the desk, in the middle of the creative process. A professional illustrator drew the world in pencil, coloured the props with quick marker, and scribbled production notes in the margins. Into that drawn world drops one real, photographed Santa, flopping like a paper puppet.

## Three visual layers (each has a job)
| Layer | Look | Job |
|---|---|---|
| Pencil world | Graphite on white paper, boiling lines | Background. Harmless. Never coloured |
| Marker props | Pencil outline plus quick marker colour that slightly misses the lines | Obstacles. **Colour means danger** |
| Photo Santa | Photographic cut-out with a soft paper-cut drop shadow | The hero. The only "real" thing on screen |

Never blur these layers. If a background element gets colour, players will try to dodge it.

## Palette
| Name | Hex | Use |
|---|---|---|
| Paper | `#f6f5f1` | Base (overridden by the scanned paper texture) |
| Graphite | `#3b3b40` | All pencil lines and UI text |
| Soft graphite | `#6a6a70` | Secondary text |
| Red pencil | `#b8323a` | Production notes, scene labels |
| Marker red | `#e2434b` | Props, buttons |
| Marker green | `#57a06f` | Props |
| Marker gold | `#f2c14e` | Props, the key |
| Marker blue | `#5b8fd1` | Props |
| Marker brown | `#c98a4b` | Gingerbread, tree trunk |
| Flame orange / yellow | `#f39a4c` / `#f7d84a` | Rocket flame only |

Marker colours are blended with **multiply** over paper, so they look translucent like real ink.

## Texture and motion
- **Paper grain** over everything, multiplied, fixed to the screen.
- **Boiling lines:** pencil drawings swap between 3 hand-traced versions about 8 times per second. Off when `prefers-reduced-motion` is set.
- **Motion that answers the player:** hit shake, confetti bursts, rocket flames. No decorative animation for its own sake.

## Typography
- **Handwriting (Caveat, or the owner's own handwriting font if delivered):** production notes, headlines, scene labels, numbers on the depth ruler, buttons.
- **Nunito Sans:** body text in cards and tips, for readability.
- No text is ever baked into background art (it would repeat and cannot change).

## Production notes (annotations)
- Short handwritten notes with sketched arrows, scattered in the shaft and pointing at obstacles.
- Two kinds: **studio jokes** ("more soot here?", "keep Santa floppy!!") and **story jokes** about the bots ("AI bots enter here ↓", "this chimney has NO bottom").
- Some in graphite, some in red pencil. Slight rotation. Never more than two on screen at once.
- Scam tips appear as taped paper notes, not as system pop-ups.

## Screens as storyboard frames
- Start: "Sc. 1: title card"
- Game over: "Sc. 4: Santa gets wrapped (retake?)"
- Win: "Sc. 5: final shot"
- Cards have hand-drawn borders and an offset pencil shadow.

## Santa
- A real person in a real velvet suit, photographed straight-on in a neutral star pose, cut into body parts (see `docs/05`).
- Four swappable faces: calm, panic (on hit), dizzy (low lives), joy (win).
- Ragdoll physics animates the parts. The stiffness of photo limbs on loose joints is part of the joke.
- During a boost: a marker-drawn rocket on his back, flames trailing upward, "whoosh!!" in red pencil.

## Voice
Plain, warm, a bit cheeky. Laugh at the bots, never at people who get scammed. Sentence case everywhere.

## Do and don't
- **Do** keep the marker palette tight and the pencil lines confident.
- **Do** leave white space; the drawing should feel light.
- **Don't** copy any studio's or brand's characters, or any existing branded Santa design.
- **Don't** use AI-generated text inside images.
- **Don't** add glossy gradients, drop shadows on UI, or rounded "app card" styling.
