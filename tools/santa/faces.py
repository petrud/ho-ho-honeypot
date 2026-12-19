"""Cut the face area out of the panic / dizzy / joy variants and register it to the rig's head.
Each variant is the same pose at another size: scale by the figure height, then refine scale and position on the hat and
upper head (which do not change with the expression). The face patch (eyebrows to moustache and mouth) is feathered at its edge.
Output: assets/processed/santa/faces/<name>.png (RGBA, in head-part pixels) + entries in the manifest."""
import os, sys, json, math
import cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cutout import cutout
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = ROOT + '/assets/processed/santa'
rig = cutout(ROOT + '/assets/raw/santa_rig_front.png')
M = json.load(open(ROOT + '/assets/manifest.json'))['santa_puppet']['parts']
S = 0.5                                                      # same scale as the part images

def bbox(rgba):
    ys, xs = np.nonzero(rgba[..., 3] > 128); return xs.min(), ys.min(), xs.max(), ys.max()
rb = bbox(rig)
# face window in rig px: eyebrows down to the moustache / open mouth. Elliptical, so no hard edge.
FACE = dict(cx=864, cy=452, rx=152, ry=112)
def window_alpha(shape, feather=26):
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]].astype(np.float32)
    d = np.sqrt(((xx - FACE['cx']) / FACE['rx']) ** 2 + ((yy - FACE['cy']) / FACE['ry']) ** 2)
    return np.clip((1.0 - d) * (FACE['rx'] / feather), 0, 1)          # 1 inside, ramps to 0 over ~feather px at the edge

# head region used for registration: hat + forehead, above the eyebrows (unchanged by expressions)
RX0, RY0, RX1, RY1 = 640, 205, 1090, 372
def register(name):
    v = cutout(ROOT + f'/assets/raw/santa_face_{name}.png'); vb = bbox(v)
    s0 = (rb[3] - rb[1]) / (vb[3] - vb[1])
    best = None
    for k in (0.96, 0.98, 1.0, 1.02, 1.04):
        s = s0 * k
        r = cv2.resize(v, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
        b = bbox(r)
        ox = int(round((rb[0] + rb[2]) / 2 - (b[0] + b[2]) / 2)); oy = int(round(rb[1] - b[1]))
        # refine translation by template matching on the hat
        tmpl = cv2.cvtColor(rig[RY0:RY1, RX0:RX1, :3], cv2.COLOR_BGR2GRAY)
        canvas = np.zeros((rig.shape[0] + 200, rig.shape[1] + 200, 4), np.uint8)
        ys0, xs0 = max(oy, -100), max(ox, -100)
        # place r on a canvas with offset (ox, oy) (+100 margin)
        cx, cy = ox + 100, oy + 100
        h, w = r.shape[:2]
        sx0, sy0 = max(0, -cx), max(0, -cy); dx0, dy0 = max(0, cx), max(0, cy)
        ww = min(w - sx0, canvas.shape[1] - dx0); hh = min(h - sy0, canvas.shape[0] - dy0)
        canvas[dy0:dy0 + hh, dx0:dx0 + ww] = r[sy0:sy0 + hh, sx0:sx0 + ww]
        g = cv2.cvtColor(canvas[..., :3], cv2.COLOR_BGR2GRAY)
        search = g[RY0 + 100 - 40:RY1 + 100 + 40, RX0 + 100 - 40:RX1 + 100 + 40]
        res = cv2.matchTemplate(search, tmpl, cv2.TM_CCOEFF_NORMED); _, mx, _, loc = cv2.minMaxLoc(res)
        dx, dy = loc[0] - 40, loc[1] - 40
        if best is None or mx > best[0]: best = (mx, s, ox - dx, oy - dy)
    mx, s, ox, oy = best
    r = cv2.resize(v, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
    out = np.zeros_like(rig); h, w = r.shape[:2]
    x0, y0 = max(ox, 0), max(oy, 0); x1, y1 = min(ox + w, rig.shape[1]), min(oy + h, rig.shape[0])
    out[y0:y1, x0:x1] = r[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
    print(f'{name}: scale {s:.3f}, offset ({ox},{oy}), hat match {mx:.3f}')
    return out

os.makedirs(OUT + '/faces', exist_ok=True)
hp = M['head']; faces = {}
# head part frame: pivot = neck (864,640) -> stored upright, u0/v0 not in the manifest, so recompute from the pivot: part px = (rig - neck) * S + pivot
piv = hp['pivot']
def to_head_px(x, y): return ((x - 864) * S + piv[0], (y - 640) * S + piv[1])
for name in ('panic', 'dizzy', 'joy'):
    reg = register(name)
    win = window_alpha(rig.shape[:2])
    rgb = reg[..., :3].astype(np.float32); a = (reg[..., 3].astype(np.float32) / 255.0) * win
    # match the colour of the variant to the rig around the window's rim (lighting differs a little between renders)
    rim = ((win > 0.02) & (win < 0.9) & (reg[..., 3] > 200) & (rig[..., 3] > 200))
    if rim.sum() > 200:
        gain = (rig[..., :3][rim].astype(np.float32).mean(0) + 1) / (reg[..., :3][rim].astype(np.float32).mean(0) + 1)
        rgb = np.clip(rgb * np.clip(gain, 0.85, 1.15), 0, 255)
    # crop to the window and store at half size
    x0, x1 = FACE['cx'] - FACE['rx'] - 6, FACE['cx'] + FACE['rx'] + 6; y0, y1 = FACE['cy'] - FACE['ry'] - 6, FACE['cy'] + FACE['ry'] + 6
    patch = np.dstack([rgb, a * 255])[y0:y1, x0:x1]
    pm = patch[..., :3] * (patch[..., 3:4] / 255.0)
    w_, h_ = int((x1 - x0) * S), int((y1 - y0) * S)
    pm = cv2.resize(pm, (w_, h_), interpolation=cv2.INTER_AREA); aa = cv2.resize(patch[..., 3], (w_, h_), interpolation=cv2.INTER_AREA)
    col = np.where(aa[..., None] > 1, pm / np.maximum(aa[..., None] / 255.0, 1e-3), 0)
    png = np.dstack([np.clip(col, 0, 255), aa]).astype(np.uint8)
    cv2.imwrite(f'{OUT}/faces/{name}.png', png)
    hx, hy = to_head_px(x0, y0)
    faces[name] = dict(file=f'assets/processed/santa/faces/{name}.png', x=round(hx, 1), y=round(hy, 1), size=[w_, h_])
mf = json.load(open(ROOT + '/assets/manifest.json'))
mf['santa_puppet']['faces'] = dict(note='RGBA face patches in head-part pixels (x,y = top-left corner in the head image); drawn over the head to swap expressions', **faces)
json.dump(mf, open(ROOT + '/assets/manifest.json', 'w'), indent=1)

# preview: neutral head vs each expression composited on the head part
head = cv2.imread(ROOT + '/' + hp['file'], cv2.IMREAD_UNCHANGED)
def comp(base, patch, x, y):
    out = base.astype(np.float32).copy(); h, w = patch.shape[:2]
    a = patch[..., 3:4] / 255.0
    y0, x0 = int(round(y)), int(round(x)); out[y0:y0 + h, x0:x0 + w, :3] = patch[..., :3] * a + out[y0:y0 + h, x0:x0 + w, :3] * (1 - a)
    return out.astype(np.uint8)
tiles = [head]
for n, f in faces.items(): tiles.append(comp(head, cv2.imread(ROOT + '/' + f['file'], cv2.IMREAD_UNCHANGED), f['x'], f['y']))
bg = lambda t: (t[..., :3].astype(np.float32) * (t[..., 3:4] / 255.0) + np.array([241, 245, 246], np.float32) * (1 - t[..., 3:4] / 255.0)).astype(np.uint8)
sheet = np.hstack([cv2.resize(bg(t), None, fx=1.6, fy=1.6, interpolation=cv2.INTER_CUBIC) for t in tiles])
cv2.imwrite(OUT + '/preview_faces.png', sheet)
