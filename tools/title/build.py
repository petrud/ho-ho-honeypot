"""Title screen layers: assets/raw/title_*.png -> src/site/title/art/*.webp + layers.js

usage: python3 tools/title/build.py [--raw assets/raw] [--out src/site/title/art] [--preview /tmp/title_recomposite.jpg]

What it does, adapting to the files that exist:
  1. Finds where every layer sits in the composite (title_MAIN_FINAL.png). A layer with the composite's canvas size is
     taken at 0,0; a cropped layer is located by matching it against the composite, ignoring the parts hidden by layers
     in front of it.
  2. Background: uses title_bg.png when it exists. Otherwise rebuilds it from the composite plus the owner's hearth drawing
     (assets/raw/art/bg_hearth.jpeg, which is the same drawing): hearth is aligned and tone-matched, and fills everything
     the other layers cover.
  3. Cuts the layers out with clean edges (alpha eroded ~1.5 px, edge colours rebuilt from the solid interior), as for
     the Santa parts.
  4. Flames: every flame file is one flame with its own place in the composite. Each gets three stop-motion frames: the
     drawing itself plus two gently warped copies (code-made stand-ins for hand-redrawn versions).
  5. Logo: exported with a small mask texture (R = where the letters are, G = closeness to the paper's lower edge).
  6. Sweat: title_sweat_drops.png is split into single drops when it exists; otherwise the page draws drops in code.
Raw files are never modified.
"""
import argparse, glob, json, os, re, sys
import cv2, numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BG_SCALE, FLAME_SCALE, LOGO_SCALE, HEAD_W = 0.6, 0.5, 0.6, 1024
ERODE_PX = 1.5
FLAME_WARP_PX = 13          # how far the two stand-in flame frames are pushed around, in raw pixels
FOUND_SCORE = 1500          # a layer counts as found in the composite below this colour error


def log(*a): print('[title]', *a); sys.stdout.flush()
def read(path): return cv2.imread(path, cv2.IMREAD_UNCHANGED)


def save_webp(path, bgr, alpha=None, q=85):
    rgb = cv2.cvtColor(np.clip(bgr, 0, 255).astype(np.uint8), cv2.COLOR_BGR2RGB)
    if alpha is None:
        Image.fromarray(rgb).save(path, 'WEBP', quality=q, method=6)
    else:
        a = np.clip(alpha * 255 + .5, 0, 255).astype(np.uint8)
        Image.fromarray(np.dstack([rgb, a]), 'RGBA').save(path, 'WEBP', quality=q, method=6, exact=True)   # exact: keep the colours under transparent pixels
    return os.path.getsize(path)


# ---------- finding a cropped layer in the composite ----------
def locate(comp, visible, tpl, f=0.25, min_vis=0.03):
    """Best position of tpl in comp (scale 1), scoring only pixels that no nearer layer hides. Returns x, y, colour error."""
    def score(C, V, t, a_min, min_px):
        m = (t[..., 3] > a_min).astype(np.float32); T = t[..., :3].astype(np.float32)
        cnt = cv2.matchTemplate(V, m, cv2.TM_CCORR); ssd = 0
        for c in range(3):
            Tc, Cc = T[..., c], C[..., c]
            ssd = ssd + cv2.matchTemplate(V, m * Tc * Tc, cv2.TM_CCORR) - 2 * cv2.matchTemplate(V * Cc, m * Tc, cv2.TM_CCORR) + cv2.matchTemplate(V * Cc * Cc, m, cv2.TM_CCORR)
        s = ssd / np.maximum(cnt, 1); s[cnt < max(min_px, min_vis * m.sum())] = 1e9
        return s
    th, tw = tpl.shape[:2]; H, W = comp.shape[:2]
    # the layer may stick out of the composite a little: pad the composite, count the padding as hidden
    pad = 64
    Cp = cv2.copyMakeBorder(comp[..., :3], pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0).astype(np.float32)
    Vp = cv2.copyMakeBorder(visible.astype(np.float32), pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0)
    Cs = cv2.resize(Cp, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    Vs = (cv2.resize(Vp, None, fx=f, fy=f, interpolation=cv2.INTER_AREA) > 0.98).astype(np.float32)
    ts = cv2.resize(tpl, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    s = score(Cs, Vs, ts, 200, 60); mn, _, loc, _ = cv2.minMaxLoc(s)
    cx, cy = int(round(loc[0] / f)), int(round(loc[1] / f)); r = int(round(2 / f)) + 4
    x1, y1 = max(0, cx - r), max(0, cy - r)
    s = score(Cp[y1:cy + th + r, x1:cx + tw + r], Vp[y1:cy + th + r, x1:cx + tw + r], tpl, 235, 400)
    mn2, _, loc, _ = cv2.minMaxLoc(s)
    return x1 + loc[0] - pad, y1 + loc[1] - pad, float(min(mn, 1e9)), float(mn2)


def paste_mask(mask, tpl_alpha, x, y, thr=0):
    H, W = mask.shape; h, w = tpl_alpha.shape
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    if x1 > x0 and y1 > y0:
        mask[y0:y1, x0:x1] |= (tpl_alpha[y0 - y:y1 - y, x0 - x:x1 - x] > thr)


# ---------- clean cut-outs ----------
def bleed(bgr, solid):
    """Colours of the solid pixels, spread outwards over everything else (push-pull), so no edge or transparent pixel carries a halo."""
    f = bgr.astype(np.float32) * solid[..., None]; w = solid.astype(np.float32); levels = [(f, w)]
    while min(w.shape) > 2 and (w == 0).any():
        size = ((w.shape[1] + 1) // 2, (w.shape[0] + 1) // 2)
        f = cv2.resize(f, size, interpolation=cv2.INTER_AREA); w = cv2.resize(w, size, interpolation=cv2.INTER_AREA); levels.append((f, w))
    f, w = levels[-1]; cur = f / np.maximum(w[..., None], 1e-6)
    for f, w in reversed(levels[:-1]):
        up = cv2.resize(cur, (w.shape[1], w.shape[0]), interpolation=cv2.INTER_LINEAR)
        t = np.clip(w * 4, 0, 1)[..., None]
        cur = (f / np.maximum(w[..., None], 1e-6)) * t + up * (1 - t)
    return np.where(solid[..., None] > 0, bgr.astype(np.float32), cur)


def clean_cutout(bgra, erode=ERODE_PX, solid_in=4.0, min_blob=200):
    """-> (bgr float with rebuilt edge colours, alpha 0..1 eroded by about `erode` px with a soft edge)."""
    a = bgra[..., 3].astype(np.float32) / 255
    hard = (a > 0.5).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(hard, connectivity=8)          # drop dust
    if n > 2:
        keep = np.zeros(n, np.uint8); keep[1:] = st[1:, 4] >= min_blob; hard = keep[lab]
    dist = cv2.distanceTransform(hard, cv2.DIST_L2, 5)
    ramp = np.clip((dist - (erode - 0.5)) / 1.5, 0, 1)
    solid = ((dist > solid_in) & (a > 0.7)).astype(np.uint8)
    return bleed(bgra[..., :3], solid), np.minimum(a, ramp)


def shrink(bgr, alpha, scale):
    size = (max(1, int(round(bgr.shape[1] * scale))), max(1, int(round(bgr.shape[0] * scale))))
    return cv2.resize(bgr, size, interpolation=cv2.INTER_AREA), (cv2.resize(alpha, size, interpolation=cv2.INTER_AREA) if alpha is not None else None)


# ---------- background ----------
def rebuild_background(comp, covered, hearth_path):
    """The pencil fireplace with nothing in front of it, on a canvas that may be larger than the composite.
    Returns (bgr, x, y) where x, y is the canvas origin in composite coordinates."""
    H, W = comp.shape[:2]
    vis = (~covered) & (comp[..., 3] == 255)
    if not os.path.exists(hearth_path):
        log('no hearth drawing either: filling the covered areas by smearing (poor stand-in)')
        small = cv2.resize(comp[..., :3], None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
        msk = cv2.resize((~vis).astype(np.uint8) * 255, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_NEAREST)
        fill = cv2.resize(cv2.inpaint(small, msk, 9, cv2.INPAINT_TELEA), (W, H), interpolation=cv2.INTER_CUBIC)
        return np.where(vis[..., None], comp[..., :3], fill), 0, 0, 'smeared from the composite (no hearth drawing found)'
    hearth = cv2.imread(hearth_path)
    f = 0.5
    cg = cv2.cvtColor(cv2.resize(comp[..., :3], None, fx=f, fy=f, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    m = cv2.erode(cv2.resize(vis.astype(np.uint8) * 255, (cg.shape[1], cg.shape[0]), interpolation=cv2.INTER_NEAREST), np.ones((15, 15), np.uint8))
    sift = cv2.SIFT_create(8000)
    k1, d1 = sift.detectAndCompute(cg, m); k2, d2 = sift.detectAndCompute(cv2.cvtColor(hearth, cv2.COLOR_BGR2GRAY), None)
    good = [a for a, b in cv2.BFMatcher().knnMatch(d1, d2, k=2) if a.distance < 0.75 * b.distance]
    src = np.float32([k2[g.trainIdx].pt for g in good]); dst = np.float32([k1[g.queryIdx].pt for g in good]) / f
    M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=4.0)
    n_in = int(inl.sum()); log(f'hearth drawing aligned: {n_in} matching points, scale {np.hypot(M[0,0], M[1,0]):.4f}, offset ({M[0,2]:.1f}, {M[1,2]:.1f})')
    if n_in < 80: raise SystemExit('the hearth drawing does not match the composite background')
    hh, hw = hearth.shape[:2]
    corners = (M[:, :2] @ np.float32([[0, 0], [hw, 0], [0, hh], [hw, hh]]).T).T + M[:, 2]
    x0 = int(np.floor(min(0, corners[:, 0].min() + 1))); y0 = int(np.floor(min(0, corners[:, 1].min() + 1)))
    x1 = int(np.ceil(max(W, corners[:, 0].max() - 1))); y1 = int(np.ceil(max(H, corners[:, 1].max() - 1)))
    Mx = M.copy(); Mx[0, 2] -= x0; Mx[1, 2] -= y0
    warped = cv2.warpAffine(hearth, Mx, (x1 - x0, y1 - y0), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    wg = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY)
    # tone curve hearth -> composite, measured where the composite background is visible (the composite is a levels-adjusted greyscale of the hearth)
    cgf = cv2.cvtColor(comp[..., :3], cv2.COLOR_BGR2GRAY); inner = wg[-y0:-y0 + H, -x0:-x0 + W]
    sums = np.bincount(inner[vis], weights=cgf[vis].astype(np.float64), minlength=256); cnts = np.bincount(inner[vis], minlength=256)
    ok = cnts > 200; lut = np.interp(np.arange(256), np.arange(256)[ok], (sums[ok] / cnts[ok]))
    lut = np.maximum.accumulate(lut); lut[np.arange(256) > np.arange(256)[ok].max()] = 255
    toned = lut[wg].astype(np.float32)
    err = np.abs(toned[-y0:-y0 + H, -x0:-x0 + W][vis] - cgf[vis]).mean(); log(f'tone-matched hearth differs from the visible composite background by {err:.1f} grey levels on average')
    out = cv2.merge([toned, toned, toned])
    feather = cv2.GaussianBlur(cv2.erode(vis.astype(np.uint8), np.ones((31, 31), np.uint8)).astype(np.float32), (0, 0), 10)[..., None]
    region = out[-y0:-y0 + H, -x0:-x0 + W]
    out[-y0:-y0 + H, -x0:-x0 + W] = comp[..., :3].astype(np.float32) * feather + region * (1 - feather)
    return out, x0, y0, 'rebuilt from the composite plus assets/raw/art/bg_hearth.jpeg (aligned and tone-matched)'


# ---------- flames ----------
def warp_frames(bgr, alpha, seed, n=2, amp=FLAME_WARP_PX):
    """Two more versions of one flame drawing: the same picture pushed around by a smooth random field, more towards the tips."""
    h, w = alpha.shape; rng = np.random.default_rng(seed); out = []
    gy, gx = np.mgrid[0:h, 0:w].astype(np.float32)
    ys = np.where(alpha.max(1) > .2)[0]; tipness = np.clip((ys.max() - gy) / max(1, ys.max() - ys.min()), 0, 1) * .75 + .25   # the root moves least
    for i in range(n):
        cells = (max(3, h // 150), max(3, w // 150))
        dx = cv2.resize(rng.uniform(-1, 1, cells).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * amp * tipness
        dy = cv2.resize(rng.uniform(-1, 1, cells).astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC) * amp * tipness
        mx, my = (gx + dx).astype(np.float32), (gy + dy).astype(np.float32)
        out.append((cv2.remap(bgr, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE),
                    cv2.remap(alpha, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', default=os.path.join(ROOT, 'assets/raw')); ap.add_argument('--out', default=os.path.join(ROOT, 'src/site/title/art'))
    ap.add_argument('--preview', default='')
    args = ap.parse_args(); RAW, OUT = args.raw, args.out; os.makedirs(OUT, exist_ok=True)
    P = lambda n: os.path.join(RAW, n); have = lambda n: os.path.exists(P(n))
    files = sorted(os.path.basename(p) for p in glob.glob(P('title_*.png'))); log('raw title files:', ', '.join(files))
    standins, sizes = [], {}

    comp_name = next((n for n in files if re.search(r'(MAIN|FINAL|composite)', n)), None)
    if not comp_name: raise SystemExit('no composite (title_MAIN_FINAL.png) in ' + RAW)
    comp = read(P(comp_name)); H, W = comp.shape[:2]; log(f'composite {comp_name}: {W} x {H}')
    if comp.shape[2] == 3: comp = cv2.cvtColor(comp, cv2.COLOR_BGR2BGRA)
    covered = np.zeros((H, W), bool)
    layers = {'design': {'w': W, 'h': H}}

    def place(name, front_first_cover=True):
        """-> (bgra cropped to its content, x, y) in composite coordinates"""
        im = read(P(name))
        if im.shape[:2] == (H, W) or (im.shape[1] == W and im.shape[0] <= H):          # full canvas (or full width from the top): sits at 0,0
            ys, xs = np.where(im[..., 3] > 8); x, y = int(xs.min()), int(ys.min()); im = im[y:ys.max() + 1, x:xs.max() + 1]
            log(f'{name}: same canvas as the composite, content at ({x}, {y}) {im.shape[1]} x {im.shape[0]}'); return im, x, y, 0.0
        x, y, coarse, fine = locate(comp, ~covered, im)
        log(f'{name}: cropped layer, found at ({x}, {y}), colour error {fine:.1f}'); return im, x, y, fine

    # head first (nothing is in front of it), then the logo, then flames from the most to the least visible
    head, hx, hy, e = place('title_head_scream_lit.png'); paste_mask(covered, head[..., 3], hx, hy)
    split_logo = have('title_logo_paper.png') and have('title_logo_letters.png')
    logo, lx, ly, _ = place('title_logo.png') if have('title_logo.png') else (None, 0, 0, 0)
    if logo is None: raise SystemExit('title_logo.png is missing')
    paste_mask(covered, logo[..., 3], lx, ly)
    if split_logo: log('title_logo_paper.png and title_logo_letters.png exist, but the page only animates the combined logo so far (see TITLE_NOTES.md)')

    flame_files = [n for n in files if re.match(r'title_flame_(left|right)_v\d+\.png$', n)]; flames = []; todo = list(flame_files)
    while todo:
        cands = []
        for n in todo:
            im = read(P(n)); x, y, coarse, fine = locate(comp, ~covered, im); cands.append((fine, n, im, x, y))
        cands.sort(key=lambda c: c[0]); fine, n, im, x, y = cands[0]
        if fine > FOUND_SCORE:
            for c in cands: log(f'{c[1]}: NOT found in the composite (colour error {c[0]:.0f}); left out'); standins.append(f'{c[1]} could not be placed and is not used')
            break
        log(f'{n}: found at ({x}, {y}), colour error {fine:.1f}'); paste_mask(covered, im[..., 3], x, y)
        flames.append((n, im, x, y)); todo.remove(n)

    # background
    cover_wide = cv2.dilate(covered.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool)
    log(f'the layers hide {covered.mean() * 100:.0f}% of the composite')
    if have('title_bg.png'):
        bg = read(P('title_bg.png'))[..., :3].astype(np.float32); bx, by = 0, 0; log('title_bg.png used as delivered')
    else:
        bg, bx, by, how = rebuild_background(comp, cover_wide, os.path.join(RAW, 'art', 'bg_hearth.jpeg')); standins.append('title_bg.png missing: background ' + how)
    bgs, _ = shrink(bg, None, BG_SCALE); sizes['bg.webp'] = save_webp(os.path.join(OUT, 'bg.webp'), bgs, q=80)
    layers['bg'] = {'src': 'art/bg.webp', 'x': bx, 'y': by, 'w': bg.shape[1], 'h': bg.shape[0], 'px': [bgs.shape[1], bgs.shape[0]]}

    # head
    hb, ha = clean_cutout(head); s = HEAD_W / head.shape[1]; hbs, has = shrink(hb, ha, s)
    sizes['head.webp'] = save_webp(os.path.join(OUT, 'head.webp'), hbs, has, q=92)
    layers['head'] = {'src': 'art/head.webp', 'x': hx, 'y': hy, 'w': head.shape[1], 'h': head.shape[0], 'px': [hbs.shape[1], hbs.shape[0]]}

    # logo + mask (R letters, G closeness to the lower paper edge)
    lb, la = clean_cutout(logo); lbs, las = shrink(lb, la, LOGO_SCALE)
    sizes['logo.webp'] = save_webp(os.path.join(OUT, 'logo.webp'), lbs, las, q=90)
    grey = cv2.cvtColor(logo[..., :3], cv2.COLOR_BGR2GRAY); ink = ((grey < 150) & (logo[..., 3] > 230)).astype(np.uint8)
    ink &= cv2.erode((logo[..., 3] > 230).astype(np.uint8), np.ones((41, 41), np.uint8))                     # the grey torn edge is not lettering
    letters = cv2.GaussianBlur(cv2.dilate(ink, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))).astype(np.float32), (0, 0), 9)
    solid = logo[..., 3] > 128; hgt = solid.shape[0]
    bottom = np.where(solid.any(0), hgt - 1 - np.argmax(solid[::-1], axis=0), hgt - 1).astype(np.float32)
    bottom = cv2.blur(bottom.reshape(1, -1), (81, 1)).ravel()
    yy = np.arange(hgt, dtype=np.float32)[:, None]; edge = np.clip(1 - (bottom[None, :] - yy) / 300.0, 0, 1)
    msz = (lbs.shape[1] // 4, lbs.shape[0] // 4)
    mask = np.dstack([cv2.resize(letters, msz, interpolation=cv2.INTER_AREA), cv2.resize(edge, msz, interpolation=cv2.INTER_AREA), np.zeros(msz[::-1], np.float32)])
    Image.fromarray(np.clip(mask * 255 + .5, 0, 255).astype(np.uint8), 'RGB').save(os.path.join(OUT, 'logo_mask.png'), optimize=True); sizes['logo_mask.png'] = os.path.getsize(os.path.join(OUT, 'logo_mask.png'))
    xs = np.arange(logo.shape[1]); mid = (xs > logo.shape[1] * .4) & (xs < logo.shape[1] * .6)
    layers['logo'] = {'src': 'art/logo.webp', 'mask': 'art/logo_mask.png', 'x': lx, 'y': ly, 'w': logo.shape[1], 'h': logo.shape[0], 'px': [lbs.shape[1], lbs.shape[0]],
                      'midBottom': int(ly + bottom[mid].min()), 'split': False}
    if not split_logo: standins.append('title_logo_letters.png / title_logo_paper.png missing: the combined title_logo.png is animated as one layer (no per-letter stamping)')

    # flames
    layers['flames'] = []; PAD = 32; flame_clean = []
    if not any(re.search(r'_v3\.png$', n) for n in flame_files): standins.append('no v3 flame drawings: every flame gets two code-warped copies of its own drawing as extra stop-motion frames')
    for z, (n, im, x, y) in enumerate(flames):
        im = cv2.copyMakeBorder(im, PAD, PAD, PAD, PAD, cv2.BORDER_CONSTANT, value=0); x -= PAD; y -= PAD
        fb, fa = clean_cutout(im); flame_clean.append((fb, fa, x, y))
        frames = [(fb, fa)] + warp_frames(fb, fa, seed=1000 + z)
        key = re.match(r'title_flame_((left|right)_v\d+)\.png', n); ident, side = key.group(1), key.group(2); srcs = []
        for i, (b, a) in enumerate(frames):
            bs, as_ = shrink(b, a, FLAME_SCALE); fn = f'flame_{ident}_{"abc"[i]}.webp'; sizes[fn] = save_webp(os.path.join(OUT, fn), bs, as_, q=84); srcs.append('art/' + fn)
        rows = np.where(fa.max(1) > .3)[0]; low = fa[int(rows.max() - (rows.max() - rows.min()) * .08):rows.max() + 1]
        rx = float((low.sum(0) * np.arange(low.shape[1])).sum() / max(low.sum(), 1e-6))
        layers['flames'].append({'id': ident, 'side': side, 'x': x, 'y': y, 'w': im.shape[1], 'h': im.shape[0], 'frames': srcs,
                                 'root': [round(x + rx), int(y + rows.max())], 'depth': z})        # depth 0 = nearest to the viewer

    # sweat drops
    layers['sweat'] = None
    if have('title_sweat_drops.png'):
        sw = read(P('title_sweat_drops.png')); sb, sa = clean_cutout(sw, erode=1.0, solid_in=2.5, min_blob=40)
        n, lab, st, _ = cv2.connectedComponentsWithStats((sa > .3).astype(np.uint8), connectivity=8)
        boxes = sorted([st[i] for i in range(1, n) if st[i, 4] >= 120], key=lambda b: -b[4])[:12]
        if boxes:
            cell = 96; sheet_b = np.zeros((cell, cell * len(boxes), 3), np.float32); sheet_a = np.zeros((cell, cell * len(boxes)), np.float32)
            for i, (bx0, by0, bw, bh, _) in enumerate(boxes):
                k = min((cell - 4) / bw, (cell - 4) / bh, 1.0); b, a = shrink(sb[by0:by0 + bh, bx0:bx0 + bw], sa[by0:by0 + bh, bx0:bx0 + bw], k)
                oy, ox = (cell - a.shape[0]) // 2, i * cell + (cell - a.shape[1]) // 2
                sheet_b[oy:oy + a.shape[0], ox:ox + a.shape[1]] = b; sheet_a[oy:oy + a.shape[0], ox:ox + a.shape[1]] = a
            sizes['sweat.webp'] = save_webp(os.path.join(OUT, 'sweat.webp'), sheet_b, sheet_a, q=90)
            layers['sweat'] = {'src': 'art/sweat.webp', 'cell': cell, 'count': len(boxes)}; log(f'title_sweat_drops.png: {len(boxes)} drops')
    if not layers['sweat']: standins.append('title_sweat_drops.png missing: sweat drops are drawn in code')

    layers['standins'] = standins
    with open(os.path.join(os.path.dirname(OUT), 'layers.js'), 'w') as fh:
        fh.write('/* Written by tools/title/build.py. Positions are in composite pixels (x right, y down). Do not edit by hand. */\n')
        fh.write('window.TITLE_LAYERS = ' + json.dumps(layers, indent=1) + ';\n')
    for k, v in sizes.items(): log(f'  {k}: {v / 1024:.0f} KB')
    log(f'total {sum(sizes.values()) / 1024:.0f} KB; stand-ins: ' + ('; '.join(standins) or 'none'))

    # check: stack the cleaned layers at their positions and compare with the composite
    canvas = bg[-by:-by + H, -bx:-bx + W].copy()
    def over(b, a, x, y):
        h, w = a.shape; x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
        aa = a[y0 - y:y1 - y, x0 - x:x1 - x, None]; canvas[y0:y1, x0:x1] = b[y0 - y:y1 - y, x0 - x:x1 - x] * aa + canvas[y0:y1, x0:x1] * (1 - aa)
    for fb, fa, x, y in reversed(flame_clean): over(fb, fa, x, y)
    over(lb, la, lx, ly); over(hb, ha, hx, hy)
    d = np.abs(canvas - comp[..., :3].astype(np.float32)).mean(2)[comp[..., 3] == 255]
    log(f'restacked layers vs composite: mean difference {d.mean():.2f} of 255, {100 * (d > 40).mean():.2f}% of pixels differ clearly (edges)')
    if args.preview:
        u8 = lambda im: np.clip(cv2.resize(im, None, fx=.3, fy=.3, interpolation=cv2.INTER_AREA), 0, 255).astype(np.uint8)
        cv2.imwrite(args.preview, u8(canvas)); cv2.imwrite(args.preview.replace('.jpg', '_bg.jpg'), u8(bg))


if __name__ == '__main__':
    main()
