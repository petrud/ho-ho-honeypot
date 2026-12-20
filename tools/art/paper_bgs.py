"""Torn-paper backgrounds for the HUD and the game-over card. The owner's scans sit on black, so (like snow.py) the paper is whatever is
clearly brighter than black: biggest piece, holes filled, edge pulled in a little so no black fringe stays, colours under the edge taken from the paper.
Output: WebP with alpha in src/site/game/art (stretched to the element by CSS) plus a lossless PNG in assets/processed/art."""
from common import *
SRC = {   # name: (raw file, exported width in px). Heights follow each drawing's own proportions.
  'ui_gauge_bg': ('progression_bar_bg.jpeg', 256),         # depth ruler, tall strip
  'ui_hats_bg': ('red_hat_bg.jpeg', 640),                  # lives strip, wide
  'ui_stats_bg': ('bots_trapped_coutner_bg.jpeg', 560),    # live counter note, square
  'ui_over_bg': ('gameover_bg.jpeg', 900),                 # game-over card, portrait
  'ui_start_bg': ('start_bg_wide.jpeg', 1100),            # start card, 25% wider than the first version
  'ui_btn_bg': ('button_red_bg.jpeg', 640),                # red marker on torn paper: background of the card buttons
}
k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))
def cut(rgb):
    h, w = rgb.shape[:2]; s = 1600 / max(h, w)
    rgb = cv2.resize(rgb, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA).astype(np.float32)
    m = (cv2.GaussianBlur(rgb.max(2), (0, 0), 1.2) > 70).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m); m = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    n2, lab2 = cv2.connectedComponents(1 - m)
    bord = set(lab2[0].tolist()) | set(lab2[-1].tolist()) | set(lab2[:, 0].tolist()) | set(lab2[:, -1].tolist())
    m = (~np.isin(lab2, list(bord))).astype(np.uint8)
    core = cv2.erode(m, k(5)).astype(np.float32)
    num = cv2.GaussianBlur(rgb * core[..., None], (0, 0), 3); den = cv2.GaussianBlur(core, (0, 0), 3)[..., None]
    col = np.where(core[..., None] > .5, rgb, num / np.maximum(den, 1e-3))
    alpha = cv2.GaussianBlur(cv2.erode(m, k(7)).astype(np.float32), (0, 0), 1.3)
    rgba = np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)
    ys, xs = np.where(rgba[..., 3] > 20); p = 2
    return rgba[max(0, ys.min() - p):ys.max() + 1 + p, max(0, xs.min() - p):xs.max() + 1 + p]
for name, (src, w) in SRC.items():
    rgba = cut(load(src)); h = int(round(rgba.shape[0] * w / rgba.shape[1]))
    rgba = cv2.resize(rgba, (w, h), interpolation=cv2.INTER_AREA)
    print(name, rgba.shape[1], 'x', rgba.shape[0], save(name, rgba, webp_q=88), 'KB (png, webp)')
