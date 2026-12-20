"""Marker objects (obstacles, pickup, key, rocket, hat) and the doodle sheet: cut out, trim, write collision circles, write the manifest.
Cut-out: the white page background is flood-filled from the image edges (interior whites stay solid), pencil construction lines
that stick out of the drawing are removed, the edge is softened and de-haloed."""
from common import *

# robots and the paper clip are left out on purpose (removed from the game)
# name -> (source file, longest side in px of the exported sprite: about 2x the largest size used in the game)
OBJ = {
  'gift_green': ('obj_gift_green_v1.jpeg', 300), 'gift_red': ('obj_gift_red_v1.jpeg', 300), 'gift_blue': ('obj_gift_blue_v1.jpeg', 300),
  'bauble_red': ('obj_bauble_red_v1.jpeg', 256), 'bauble_gold': ('obj_bauble_gold_v1.jpeg', 256),
  'tree_a': ('obj_tree_a_v1.jpeg', 400), 'cane': ('obj_cane_v1.jpeg', 720), 'key': ('obj_key_v1.jpeg', 320),
  'phone': ('obj_phone_v1.jpeg', 320),
  'reindeer': ('obj_reindeer_v1.jpeg', 640), 'stocking': ('obj_stocking_v1.jpeg', 320), 'cookies': ('pickup_cookies_v1.jpeg', 300),
  'rocket': ('fx_rocket_v1.jpeg', 300), 'hat': ('ui_hat.jpeg', 160), 'lights': ('obj_lights_v1.jpeg', 900),
}
WORK = 1200          # cut at this size, then resize to the export size

def cutout(rgb):
    h, w = rgb.shape[:2]; s = WORK / max(h, w)
    rgb = cv2.resize(rgb, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA).astype(np.float32)
    minc = rgb.min(2); sat = rgb.max(2) - minc
    bg0 = ((minc >= 232) & (sat < 28)).astype(np.uint8)
    n, lab = cv2.connectedComponents(bg0)
    border = set(lab[0].tolist()) | set(lab[-1].tolist()) | set(lab[:, 0].tolist()) | set(lab[:, -1].tolist()); border.discard(0)
    bg = np.isin(lab, list(border))
    fg = (~bg).astype(np.uint8)
    k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))
    core = cv2.morphologyEx(fg, cv2.MORPH_OPEN, k(11))                        # thin construction lines vanish here
    n, lab, st, _ = cv2.connectedComponentsWithStats(core)
    big = st[1:, cv2.CC_STAT_AREA].max() if n > 1 else 0
    keep = np.zeros_like(core)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= 0.02 * big: keep[lab == i] = 1
    near = cv2.dilate(keep, k(21))
    a = (fg & near).astype(np.uint8)
    a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, k(5))
    # fill holes that do not touch the border (closed outlines): flood the outside of the final mask
    out = 1 - a; n2, lab2 = cv2.connectedComponents(out)
    bord = set(lab2[0].tolist()) | set(lab2[-1].tolist()) | set(lab2[:, 0].tolist()) | set(lab2[:, -1].tolist())
    a = (~np.isin(lab2, list(bord))).astype(np.uint8)
    core_m = cv2.erode(a, k(3)).astype(np.float32)
    num = cv2.GaussianBlur(rgb * core_m[..., None], (0, 0), 2.5); den = cv2.GaussianBlur(core_m, (0, 0), 2.5)[..., None]
    ext = num / np.maximum(den, 1e-3)
    af = cv2.GaussianBlur(cv2.erode(a, k(3)).astype(np.float32), (0, 0), 1.1)
    col = np.where(core_m[..., None] > .5, rgb, ext)
    return np.dstack([np.clip(col, 0, 255), af * 255]).astype(np.uint8), keep

def trim(rgba, pad=0.02):
    ys, xs = np.where(rgba[..., 3] > 20)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    p = int(pad * max(y1 - y0, x1 - x0))
    return np.pad(rgba[y0:y1, x0:x1], ((p, p), (p, p), (0, 0)))

def circles(alpha, min_r=0.03, max_n=14, cover=0.93, shrink=0.85):
    """Greedy cover of the drawing with circles (distance transform). Units: sprite widths, origin at the sprite centre."""
    h, w = alpha.shape; sc = 160 / max(h, w)
    m = cv2.resize((alpha > 100).astype(np.uint8), (int(w * sc), int(h * sc)), interpolation=cv2.INTER_AREA)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    if n > 1:
        big = st[1:, cv2.CC_STAT_AREA].max(); keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] >= 0.15 * big]
        m = np.isin(lab, keep).astype(np.uint8)
    dt = cv2.distanceTransform(m, cv2.DIST_L2, 5); total = m.sum(); covered = np.zeros_like(m, bool)
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]; res = []
    for _ in range(max_n):
        d = np.where(covered, 0, dt); i = np.argmax(d); r = d.flat[i]
        if r < min_r * m.shape[1]: break
        cy, cx = np.unravel_index(i, d.shape)
        covered |= (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r
        res.append([round((cx + .5 - m.shape[1] / 2) / m.shape[1], 4), round((cy + .5 - m.shape[0] / 2) / m.shape[1], 4), round(r * shrink / m.shape[1], 4)])
        if (covered & (m > 0)).sum() >= cover * total: break
    return res

manifest = {}
sizes = {}
cache = {}
for name, (src, size) in OBJ.items():
    rgba, keep = cutout(load(src)); rgba = trim(rgba)
    h, w = rgba.shape[:2]; s = size / max(h, w)
    rgba = cv2.resize(rgba, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)
    # resizing RGBA straight loses nothing important here: edge colours were already extended under the soft edge
    sizes[name] = save('obj_' + name, rgba, webp_q=86)
    h, w = rgba.shape[:2]
    manifest[name] = dict(file=f'art/obj_{name}.webp', w=w, h=h, ready=True, circles=circles(rgba[..., 3], min_r=0.025 if name != 'cane' else 0.012, max_n=14 if name != 'cane' else 22))
    cache[name] = rgba

# flames: three frames from the sheet, cut at the gaps between them
rgb = load('fx_flame_sheet.jpeg'); h, w = rgb.shape[:2]
rgba_all, _ = cutout(rgb)                                     # three flames kept as separate components
cols = np.where(rgba_all[..., 3].max(0) > 20)[0]
gaps = np.where(np.diff(cols) > 40)[0]
bounds = [cols[0]] + [c for g in gaps for c in (cols[g], cols[g + 1])] + [cols[-1]]
frames = []
for i in range(0, len(bounds), 2):
    f = trim(rgba_all[:, bounds[i]:bounds[i + 1] + 1], 0.02)
    s = 300 / max(f.shape[:2]); f = cv2.resize(f, (int(f.shape[1] * s), int(f.shape[0] * s)), interpolation=cv2.INTER_AREA)
    frames.append(f)
H = max(f.shape[0] for f in frames); W = max(f.shape[1] for f in frames)
sheet = np.zeros((H, W * len(frames), 4), np.uint8)
for i, f in enumerate(frames): sheet[H - f.shape[0]:, i * W + (W - f.shape[1]) // 2: i * W + (W - f.shape[1]) // 2 + f.shape[1]] = f   # all frames sit on the same base line
sizes['flames'] = save('fx_flames', sheet, webp_q=86)
manifest['flames'] = dict(file='art/fx_flames.webp', w=W * len(frames), h=H, frames=len(frames), frame_w=W, ready=True, note='3 frames side by side, base on the bottom line, flame points up')

# depth-ruler hearth icon: the leftmost flame from the same sheet, cut out and trimmed, at 2x the 44 px display size
gauge = trim(rgba_all[:, bounds[0]:bounds[1] + 1], 0.04)
gs = 88 / max(gauge.shape[:2]); gauge = cv2.resize(gauge, (max(1, int(gauge.shape[1] * gs)), max(1, int(gauge.shape[0] * gs))), interpolation=cv2.INTER_AREA)
sizes['ui_gauge_flame'] = save('ui_gauge_flame', gauge, webp_q=86)
manifest['ui_gauge_flame'] = dict(file='art/ui_gauge_flame.webp', w=gauge.shape[1], h=gauge.shape[0], ready=True, note='leftmost flame from fx_flame_sheet, depth-ruler hearth icon')

# doodles: arrows (with tail and head points) and loose marks, drawn in graphite with the drawing's own darkness as alpha
rgb = load('bg_doodles.jpeg'); g = levels(flatten_light(rgb, 0.08), 90, 235); ink = np.clip(((1 - g / 255.) - 0.12) * 1.8, 0, 1)      # the faint paper stains of the scan fall below the cut
m = cv2.dilate(((1 - g / 255.) > 0.18).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
NAMES = {(282, 259): 'arrow_a', (673, 274): 'arrow_b', (1094, 215): 'arrow_c', (1660, 293): 'scribble_circle', (257, 740): 'star', (660, 766): 'ring',
         (1250, 720): 'spiral', (1787, 754): 'cross', (264, 1229): 'dash_a', (1326, 1234): 'snowflake', (699, 1394): 'dash_b'}
for i in range(1, n):
    x, y, w, h, a = st[i]; name = NAMES.get((x, y))
    if not name: continue
    A = (ink[y:y + h, x:x + w] * (lab[y:y + h, x:x + w] == i)); A = (np.clip(A, 0, 1) * 255).astype(np.uint8)
    rgba = np.dstack([np.full(A.shape, 59, np.uint8), np.full(A.shape, 59, np.uint8), np.full(A.shape, 64, np.uint8), A])
    rgba = trim(rgba, 0.03); s = 260 / max(rgba.shape[:2]); rgba = cv2.resize(rgba, (int(rgba.shape[1] * s), int(rgba.shape[0] * s)), interpolation=cv2.INTER_AREA)
    ent = dict(file=f'art/doodle_{name}.webp', w=rgba.shape[1], h=rgba.shape[0], ready=True)
    if name.startswith('arrow'):
        al = rgba[..., 3].astype(np.float32); ys, xs = np.where(al > 60)
        dens = cv2.GaussianBlur(al, (0, 0), 7); hy, hx = np.unravel_index(np.argmax(dens), dens.shape)       # the arrow head is the densest spot
        d = (xs - hx) ** 2 + (ys - hy) ** 2; j = np.argmax(d)
        ent.update(head=[round(hx / rgba.shape[1], 4), round(hy / rgba.shape[0], 4)], tail=[round(xs[j] / rgba.shape[1], 4), round(ys[j] / rgba.shape[0], 4)])
    sizes['doodle_' + name] = save('doodle_' + name, rgba, webp_q=90, lossless=True)
    manifest['doodle_' + name] = ent
    cache['doodle_' + name] = rgba

def _j(o):
    if isinstance(o, (np.floating, np.integer)): return o.item()
    raise TypeError(type(o))
json.dump(manifest, open(PROC + '/art_manifest.json', 'w'), indent=1, default=_j)
tot = sum(v[1] for v in sizes.values())
print({k: v for k, v in sizes.items()}); print('objects+doodles webp total', tot, 'KB')
# contact sheet for review (cut-outs on paper and on dark, with collision circles)
T = 240; cols_n = 8; keys = list(cache); rows_n = (len(keys) + cols_n - 1) // cols_n
sh = np.full((rows_n * T, cols_n * T, 3), 246, np.uint8); sh[:, :, 2] = 241
for i, k in enumerate(keys):
    im = cache[k]; s = (T - 16) / max(im.shape[:2]); im = cv2.resize(im, (int(im.shape[1] * s), int(im.shape[0] * s)), interpolation=cv2.INTER_AREA)
    y0 = (i // cols_n) * T + (T - im.shape[0]) // 2; x0 = (i % cols_n) * T + (T - im.shape[1]) // 2
    a = im[..., 3:4] / 255.; reg = sh[y0:y0 + im.shape[0], x0:x0 + im.shape[1]]
    reg[:] = (im[..., :3] * a + reg * (1 - a)).astype(np.uint8)
    for cx, cy, r in manifest[k].get('circles', []):
        px = x0 + im.shape[1] / 2 + cx * im.shape[1] / 1.0; py = y0 + im.shape[0] / 2 + cy * im.shape[1]
        cv2.circle(sh, (int(px), int(py)), max(1, int(r * im.shape[1])), (0, 120, 255), 1)
Image.fromarray(sh).save(PROC + '/_preview_objects.png')
