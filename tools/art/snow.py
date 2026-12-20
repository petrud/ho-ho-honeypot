"""Snow pickup: the owner's drawing sits on a black background (torn paper, so no flood-fill from white).
Cut-out: everything clearly brighter than black is the paper; keep the biggest piece, fill holes, soften the edge, trim, export.
Adds the 'snow' entry (file, size, collision circles) to the art manifest. Run after objects.py (run_all.sh does)."""
from common import *
import re
src = open(os.path.dirname(os.path.abspath(__file__)) + '/objects.py').read()
exec(src[src.index('def trim('):src.index('manifest = {}')])          # reuse trim() and circles() without running the rest of objects.py

SIZE = 300                                                            # longest side of the exported sprite, like the other pickups
rgb = load('pickup_snow_v1.jpeg'); h, w = rgb.shape[:2]; s = 1200 / max(h, w)
rgb = cv2.resize(rgb, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
lum = rgb.astype(np.float32).max(2)
m = (cv2.GaussianBlur(lum, (0, 0), 1.2) > 70).astype(np.uint8)         # black background is about 15; the torn fibres are lighter than that
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
m = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.uint8)  # the paper, one piece
out = 1 - m; n2, lab2 = cv2.connectedComponents(out)
bord = set(lab2[0].tolist()) | set(lab2[-1].tolist()) | set(lab2[:, 0].tolist()) | set(lab2[:, -1].tolist())
m = (~np.isin(lab2, list(bord))).astype(np.uint8)                      # fill holes
k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))
core = cv2.erode(m, k(5)).astype(np.float32)                           # pull the edge in a little so no black fringe survives
num = cv2.GaussianBlur(rgb.astype(np.float32) * core[..., None], (0, 0), 3); den = cv2.GaussianBlur(core, (0, 0), 3)[..., None]
col = np.where(core[..., None] > .5, rgb.astype(np.float32), num / np.maximum(den, 1e-3))   # colours under the edge come from the paper itself
alpha = cv2.GaussianBlur(cv2.erode(m, k(7)).astype(np.float32), (0, 0), 1.3)
rgba = trim(np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8))
h, w = rgba.shape[:2]; s = SIZE / max(h, w)
rgba = cv2.resize(rgba, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
print('snow', save('obj_snow', rgba, webp_q=86))
h, w = rgba.shape[:2]
mp = PROC + '/art_manifest.json'; M = json.load(open(mp))
M['snow'] = dict(file='art/obj_snow.webp', w=w, h=h, ready=True, circles=circles(rgba[..., 3], min_r=0.03, max_n=12))
json.dump(M, open(mp, 'w'), indent=1, default=lambda o: o.item() if hasattr(o, 'item') else o)
