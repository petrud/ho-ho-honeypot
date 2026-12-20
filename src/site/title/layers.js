/* Written by tools/title/build.py. Positions are in composite pixels (x right, y down). Do not edit by hand. */
window.TITLE_LAYERS = {
 "design": {
  "w": 3462,
  "h": 2889
 },
 "bg": {
  "src": "art/bg.webp",
  "x": -250,
  "y": -85,
  "w": 3960,
  "h": 2974,
  "px": [
   2376,
   1784
  ]
 },
 "head": {
  "src": "art/head.webp",
  "x": 937,
  "y": 695,
  "w": 1544,
  "h": 2107,
  "px": [
   1024,
   1397
  ]
 },
 "logo": {
  "src": "art/logo.webp",
  "mask": "art/logo_mask.webp",
  "x": 101,
  "y": 148,
  "w": 3263,
  "h": 1081,
  "px": [
   1958,
   649
  ],
  "midBottom": 801,
  "split": false
 },
 "flames": [
  {
   "id": "right_v1",
   "side": "right",
   "x": 2007,
   "y": 662,
   "w": 1056,
   "h": 1356,
   "frames": [
    "art/flame_right_v1_a.webp",
    "art/flame_right_v1_b.webp",
    "art/flame_right_v1_c.webp"
   ],
   "root": [
    2383,
    1973
   ],
   "depth": 0
  },
  {
   "id": "right_v2",
   "side": "right",
   "x": 1578,
   "y": 153,
   "w": 922,
   "h": 1415,
   "frames": [
    "art/flame_right_v2_a.webp",
    "art/flame_right_v2_b.webp",
    "art/flame_right_v2_c.webp"
   ],
   "root": [
    1833,
    1526
   ],
   "depth": 1
  },
  {
   "id": "left_v1",
   "side": "left",
   "x": 386,
   "y": 714,
   "w": 1073,
   "h": 1271,
   "frames": [
    "art/flame_left_v1_a.webp",
    "art/flame_left_v1_b.webp",
    "art/flame_left_v1_c.webp"
   ],
   "root": [
    1198,
    1937
   ],
   "depth": 2
  },
  {
   "id": "left_v2",
   "side": "left",
   "x": 844,
   "y": -20,
   "w": 952,
   "h": 1497,
   "frames": [
    "art/flame_left_v2_a.webp",
    "art/flame_left_v2_b.webp",
    "art/flame_left_v2_c.webp"
   ],
   "root": [
    1532,
    1434
   ],
   "depth": 3
  }
 ],
 "sweat": null,
 "standins": [
  "title_bg.png missing: background rebuilt from the composite plus assets/raw/art/bg_hearth.jpeg (aligned and tone-matched)",
  "title_logo_letters.png / title_logo_paper.png missing: the combined title_logo.png is animated as one layer (no per-letter stamping)",
  "no v3 flame drawings: every flame gets two code-warped copies of its own drawing as extra stop-motion frames",
  "title_sweat_drops.png missing: sweat drops are drawn in code"
 ]
};
