"""Stage 2: pick up to 2 versions per character, fix the J, build missing characters from existing strokes,
derive lowercase. Everything stays in unit space (UPM 1000, cap 700, baseline 0). Never uses a system font."""
import cv2, numpy as np
from gl import *
from extract import CAP, CLAMP

K_LOW = 0.78
MARGIN = 0.06 * CAP

def pick(cands, n=2):
    """prefer uncut glyphs, then spread over different source lines"""
    cs = sorted(cands, key=lambda g: (bool(g.meta.get('cut')), g.meta.get('line', 0)))
    out, lines = [], set()
    for g in cs:
        if g.meta.get('line') not in lines: out.append(g); lines.add(g.meta.get('line'))
        if len(out) == n: return out
    for g in cs:
        if g not in out: out.append(g)
        if len(out) == n: break
    return out

def at(g, cx=None, cy=None, left=None, bottom=None):
    """position a glyph: centre point and/or left edge / bottom"""
    dx = dy = 0
    if cx is not None: dx = cx - (g.x + g.right) / 2
    if left is not None: dx = left - g.x
    if cy is not None: dy = cy - (g.top + g.bottom) / 2
    if bottom is not None: dy = bottom - g.bottom
    return shift(g, dx, dy)

def sl(g, f0, f1):
    c0, c1 = int(f0 * g.w), int(f1 * g.w)
    return trim(Gl(g.a[:, c0:c1].copy(), g.x + c0, g.top, **g.meta))

def horizontals(g, w):
    """keep only the horizontal strokes (crossbars/arms): opening with a flat kernel wider than the stem"""
    k = cv2.getStructuringElement(cv2.MORPH_RECT, (int(1.8 * w), int(0.45 * w)))
    a = pad(g.a, 4); o = cv2.morphologyEx(a, cv2.MORPH_OPEN, k)
    n, lab, st, _ = cv2.connectedComponentsWithStats((o > 0).astype(np.uint8), connectivity=8)
    comps = sorted(range(1, n), key=lambda i: st[i, 1])          # top-most first
    return [trim(Gl(np.where(lab == i, 255, 0).astype(np.uint8), g.x - 4, g.top + 4)) for i in comps if st[i, 4] > 4 * w]

def lean_deg(g):
    ys, xs = np.nonzero(g.a); pts = np.stack([xs, -ys], 1).astype(np.float32)
    vx, vy, _, _ = cv2.fitLine(pts, cv2.DIST_L2, 0, 0.01, 0.01).ravel()
    if vy < 0: vx, vy = -vx, -vy
    return float(np.degrees(np.arctan2(vx, vy)))                  # + = top leans right

def parts_of(g):
    n, lab, st = components(g.a)
    return sorted([trim(Gl(np.where(lab == i, 255, 0).astype(np.uint8), g.x, g.top)) for i in range(1, n)], key=lambda p: -p.top)

def norm(g, **meta):
    g = trim(g); return Gl(g.a, 0, g.top, **{**g.meta, **meta})

def lower(g, w):
    """capitals scaled to 78% with the stroke weight compensated so lines stay as thick as in the capitals"""
    s = scale(g, K_LOW, (g.x + g.right) / 2, 0)
    s = dilate(s, (1 - K_LOW) * w / 2); s = smooth(s, 1.6)
    return norm(s, kind='lower')

def fix_J(J, bar, w):
    """J that reads as J: keep the right downstroke + bottom curve, cut the left upstroke to a short hook (ends at 30% cap
    height, blunt rounded end), add a short crossbar (60% of a T bar) on top of the downstroke"""
    g = J; probe = 0.55 * CAP
    r = int(np.clip(g.top - probe, 0, g.h - 1)); row = (g.a[r] > 0).astype(int)
    edges = np.flatnonzero(np.diff(np.r_[0, row, 0]))
    runs = list(zip(edges[::2], edges[1::2]))
    if len(runs) >= 2: gap_mid = g.x + (runs[0][1] + runs[-1][0]) / 2
    else:
        cols = (g.a > 0).sum(0); mid = g.w // 2; gap_mid = g.x + mid + int(np.argmin(cols[mid - g.w // 6: mid + g.w // 6])) - g.w // 6
    a = g.a.copy(); rows = g.top - np.arange(g.h); cols = g.x + np.arange(g.w)
    cut_y = 0.30 * CAP
    y_c = cut_y - 0.45 * w                                   # centre of the round marker end (its top lands at ~30% of cap height)
    boundary = gap_mid + 0.25 * (rows[:, None] - probe)
    a[(rows[:, None] > y_c) & (cols[None, :] < boundary)] = 0
    rc = int(np.clip(g.top - y_c + 4, 0, g.h - 1)); rowc = (a[rc] > 0).astype(int)
    ed = np.flatnonzero(np.diff(np.r_[0, rowc, 0])); rr = [(p, q) for p, q in zip(ed[::2], ed[1::2]) if g.x + q < gap_mid + 0.25 * (y_c - probe) + 20]
    if rr:
        p, q = max(rr, key=lambda t: t[1] - t[0]); cv2.ellipse(a, (int((p + q) / 2), rc - 4), (int((q - p) / 2), int(0.5 * w)), 0, 0, 360, 255, -1)
    n_, lab_, st_ = components(a); big_ = 1 + int(np.argmax(st_[1:, 4]))
    a = np.where(lab_ == big_, 255, 0).astype(np.uint8)
    hook = trim(Gl(a, g.x, g.top))
    # top bar: 60% of a T bar, natural tilt kept, centred on the downstroke's top
    piece = opening(sl(bar, 0.0, 0.60), 0.40 * w)
    topband = hook.a[:int(0.12 * CAP)] > 0; cs = np.nonzero(topband.any(0))[0]
    dx_stem = hook.x + (np.mean(cs) if len(cs) else hook.w * 0.7)
    piece = at(piece, cx=dx_stem - 0.12 * piece.w); piece = shift(piece, 0, hook.top - piece.top + 6)
    j = union([hook, piece]); j = closing(j, 0.3 * w); j = smooth(j, 1.5)
    return norm(j, kind='fixedJ')

def vary(g, w, tilt=2.0, bar_k=1.05, wob=3.0, seed=7):
    """second version of a glyph that has only one good source: tilt, crossbar length and a tiny wobble.
    The crossbar (top band, ~3 stroke widths) is stretched sideways around the stem; the stem stays put."""
    P = 60; a = pad(g.a, P); H, W = a.shape
    cols = (g.a[int(g.h * 0.45):] > 0).any(0); xs = np.nonzero(cols)[0]
    xc = (np.median(xs) if len(xs) else g.w / 2) + P
    ys, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dy_top = ys - P                                           # rows below the top of the glyph
    blend = np.clip(1 - (dy_top - 1.6 * w) / (1.6 * w), 0, 1)  # 1 in the bar zone, fades to 0 below it
    k = 1 + (bar_k - 1) * blend
    rng = np.random.RandomState(seed)
    def field(amp):
        f = rng.uniform(-amp, amp, (6, 6)).astype(np.float32); return cv2.resize(f, (W, H), interpolation=cv2.INTER_CUBIC)
    mx = (xc + (xx - xc) / k + field(wob)).astype(np.float32); my = (ys + field(wob)).astype(np.float32)
    out = cv2.remap(a, mx, my, cv2.INTER_CUBIC, borderValue=0)
    out = cv2.GaussianBlur(out, (0, 0), 1.2); out = (out > 127).astype(np.uint8) * 255
    v = trim(Gl(out, g.x - P, g.top + P, **g.meta))
    v = rot(v, tilt, (v.x + v.right) / 2, v.bottom)
    return norm(smooth(v, 1.2), kind='varied')

def fit_height(g, target, w, base0=False):
    """rescale a glyph about its baseline so its height equals target; thicken the stroke back when shrinking"""
    k = target / g.h
    s = scale(g, k, (g.x + g.right) / 2, 0)
    if k < 1:
        s = dilate(s, (1 - k) * w / 2); s = smooth(s, 1.2)
        s = scale(s, target / s.h, (s.x + s.right) / 2, 0)             # dilation added a little height back
    if base0: s = shift(s, 0, -s.bottom)
    return Gl(s.a, s.x, s.top, **{**g.meta, 'resized': round(k, 3)})

def fix_question(g, bang, w, gap=60):
    """the source ? has its dot fused into the stem. Keep its hook and stem (the largest part, without the speckle at the
    foot) and put the dot of the ! under it, so ? is as tall as ! and sits on the baseline"""
    dot = Gl(parts_of(bang)[-1].a, 0, 0); dot = shift(dot, 0, -dot.bottom)
    n, lab, st = components(g.a); big = 1 + int(np.argmax(st[1:, 4]))
    body = trim(Gl(np.where(lab == big, 255, 0).astype(np.uint8), g.x, g.top))
    body = trim(Gl(body.a[:int(body.h * 0.80)], body.x, body.top))                       # drop the fused foot
    body = smooth(closing(body, 0.3 * w), 2.0)
    room = (CAP + 1) - dot.h - gap
    body0 = shift(body, 0, -body.bottom); r = 0
    for _ in range(10):                                                                 # thin the hook until its weight matches the capitals (±6%)
        b_ = body0
        if r > 0:
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1,) * 2)
            b_ = smooth(trim(Gl(cv2.erode(pad(body0.a, 6), k), body0.x - 6, body0.top + 6)), 2.0)
        b_ = fit_height(shift(b_, 0, -b_.bottom), room, w)
        sw = stroke_width(b_)
        if abs(sw / w - 1) <= 0.06: break
        r = max(0, r + (1 if sw > w else -1) * max(1, int(abs(sw - w) / 2)))
    body = b_; QINFO.update(sw=sw, w=w, r=r)
    body = shift(body, 0, dot.h + gap - body.bottom)
    dot = at(dot, cx=body.x + body.w * 0.40)
    return norm(union([body, dot]), kind='source', src=g.meta.get('src'))

def height_stats(src, keys):
    hs = [g.h for k in keys if k in src for g in src[k]]
    return float(np.median(hs)), hs

def build(src, w):
    """src: key -> [versions]. returns derived dict key -> list[Gl]. w = typical stroke width (units)"""
    ver = lambda k, v: src[k][min(v, len(src[k]) - 1)]
    D = {}; nv = lambda k: len(src[k])
    bars = {v: horizontals(ver('T', v), w)[0] for v in (0, 1)}                 # T crossbar
    Earm = {v: horizontals(ver('E', v), w)[0] for v in (0, 1)}                 # E top arm
    I_ = {v: ver('I', v) for v in (0, 1)}
    cx0 = lambda g: (g.x + g.right) / 2
    # -- fixed J
    D['J'] = [fix_J(src['J'][v], bars[min(v, 1)], w) for v in range(len(src['J']))]
    # -- dashes: pieces of a T crossbar, centred at 45% cap height
    D['-'] = [norm(at(opening(sl(bars[v], 0.05, 0.50), .4 * w), cy=0.45 * CAP), kind='built') for v in (0, 1)]
    D['–'] = [norm(at(opening(sl(bars[v], 0.0, 0.92), .4 * w), cy=0.45 * CAP), kind='built') for v in (0, 1)]
    # -- ; : dot of ':' above the ','
    colon = parts_of(src[':'][0]); dot_hi = colon[0]; comma = src[','][0]
    dot_hi = Gl(dot_hi.a, 0, dot_hi.top)
    comma_c = Gl(comma.a, 0, comma.top)
    D[';'] = [norm(union([shift(dot_hi, comma_c.w / 2 - dot_hi.w / 2, 0), comma_c]), kind='built')]
    # -- quotes from the apostrophe of line 7
    ap = src['’'][0]; gap = 0.55 * ap.w
    pair = union([ap, shift(ap, ap.w + gap, 0)])
    D['”'] = [norm(pair, kind='built')]
    D['“'] = [norm(mirror_x(pair), kind='built')]
    # -- slash: the tall I, leaning 20 degrees, 110% of cap height, from the baseline up
    D['/'] = []
    for v in (0, 1):
        i = I_[v]; add = 20 - lean_deg(i)
        sl_ = rot(i, -add, cx0(i), (i.top + i.bottom) / 2)
        sl_ = scale(sl_, 1.10 * CAP / sl_.h, cx0(sl_), sl_.bottom)
        D['/'].append(norm(shift(sl_, 0, -sl_.bottom), kind='built'))
    # -- + and =
    D['+'] = []; D['='] = []
    for v in (0, 1):
        h = opening(sl(bars[v], 0.0, 0.62), .4 * w); h = at(h, cx=0, cy=0.45 * CAP)
        vt = at(rot(h, 90, 0, 0.45 * CAP), cx=0, cy=0.45 * CAP)
        D['+'].append(norm(union([h, vt]), kind='built'))
        L_ = min(0.62 * bars[v].w, 0.95 * Earm[v].w); t1 = opening(sl(bars[v], 0.0, L_ / bars[v].w), .4 * w); t2 = opening(sl(Earm[v], 0.0, L_ / Earm[v].w), .4 * w)
        D['='].append(norm(union([at(t1, cx=0, cy=0.45 * CAP + 85), at(t2, cx=0, cy=0.45 * CAP - 85)]), kind='built'))
    # -- *: three short strokes crossed
    D['*'] = []
    for v in (0, 1):
        p = opening(sl(bars[v], 0.0, 0.80), .4 * w); p = at(p, cx=0, cy=520)
        D['*'].append(norm(union([rot(p, a, 0, 520) for a in (90, 30, 150)]), kind='built'))
    # -- %: the slash and two small O's
    D['%'] = []
    for v in (0, 1):
        s_ = D['/'][v]; o = ver('O', v); small = smooth(dilate(scale(o, 0.36), (1 - 0.36) * w / 2 * 0.40), 1.2)
        top = at(small, cx=s_.x + 0.05 * s_.w, cy=0.80 * CAP)
        bot = at(small, cx=s_.right - 0.05 * s_.w + 10, cy=0.20 * CAP)
        D['%'].append(norm(union([s_, top, bot]), kind='built'))
    # -- Å Ä Ö from A / O with the i dot or a small O ring
    dotg = {v: Gl(parts_of(ver('i', v))[0].a, 0, 0) for v in (0, 1)}
    for ch, base_key in (('Ä', 'A'), ('Ö', 'O'), ('Å', 'A')):
        D[ch] = []
        for v in (0, 1):
            b = ver(base_key, v); top_y = b.top
            rows = b.a[:max(8, int(0.1 * b.h))] > 0; cs = np.nonzero(rows.any(0))[0]
            apex = b.x + (np.mean(cs) if len(cs) else b.w / 2) if base_key == 'A' else cx0(b)
            d = dotg[v]; y = top_y + 0.9 * d.h + 40
            if ch == 'Å':
                ring = smooth(dilate(scale(ver('O', v), 0.34), (1 - .34) * w / 2 * 0.40), 1.2)
                parts = [b, at(ring, cx=apex, cy=top_y + ring.h / 2 + 45)]
            else:
                sp = 0.20 * b.w
                parts = [b, at(d, cx=apex - sp, cy=y), at(d, cx=apex + sp, cy=y)]
            D[ch].append(norm(union(parts), kind='built'))
    # -- arrows
    D['←'] = [norm(at(mirror_x(src['→'][0]), cy=CAP / 2), kind='built')]
    D['↑'] = [norm(at(mirror_y(src['↓'][0]), cy=CAP / 2), kind='built')]
    return D

HAND_KEYS = list("–;“”%+=/*ÅÄÖ")      # drawn by hand in rows 8 and 9 of the source; the built versions are the fallback
USE_HAND = set(HAND_KEYS) - {'%'}       # hand-drawn versions that are clean. % is not: its top ring is open (a C), so the built % stays
HAND, BUILT = {}, {}
QINFO = {}

def fix_slash(g):
    """hand-drawn / : lean 20 degrees from vertical, 110% of cap height, from the baseline up"""
    s = rot(g, -(20 - lean_deg(g)), (g.x + g.right) / 2, (g.top + g.bottom) / 2)
    s = scale(s, 1.10 * CAP / s.h, (s.x + s.right) / 2, s.bottom)
    return shift(s, 0, -s.bottom)

SIZE_KEYS = list("ABCDEFGHIKLMNOPRSTUVWXYZ") + ['I'] + list("0123456789") + list("!?&")     # glyphs that stand on the baseline at cap height (not Q, J, brackets)

def y_defect(g, w):
    """how much ink a closing of the gaps would have to add (fraction of the glyph area), and the number of separate parts"""
    c = closing(g, 0.35 * w); return (c.a > 0).sum() / max((g.a > 0).sum(), 1) - 1, components(g.a)[0] - 1

def assemble(ext, log=print):
    """ext: key -> candidate glyphs from extract(). returns final: key -> list[Gl] (max 2 versions)"""
    ext = dict(ext)
    ext['T'] = [g for g in ext['T'] if g.meta.get('src') == 'L5']                   # drop the T from WiTH (reads like Z / tau)
    log(f"T: kept {len(ext['T'])} source version(s): {[g.meta.get('src') for g in ext['T']]}")
    src = {}
    for k, v in ext.items(): src[k] = pick(v, 2)
    # typical capital stroke width (units)
    w = float(np.median([stroke_width(g) for k in "OHELDPB" for g in src[k][:1]]))
    log(f"capital stroke width ≈ {w:.1f} units")
    # Y: the version after M in line 6 -- can the gaps between its strokes be closed cleanly?
    for gi, g in enumerate(list(src['Y'])):
        d, n = y_defect(g, w); log(f"Y v{gi + 1} ({g.meta.get('src')}): {n} part(s), closing the gaps would add {d * 100:.1f}% ink")
        g.meta['ydef'] = d; g.meta['yparts'] = n
    good = [g for g in src['Y'] if g.meta['yparts'] == 1 and g.meta['ydef'] < 0.04]
    if good:
        dropped = [g.meta.get('src') for g in src['Y'] if g not in good]
        src['Y'] = [smooth(closing(g, 0.35 * w), 1.5) for g in good]                 # close the hairline gap, keep the shape
        for g in src['Y']: g.meta['src'] = good[0].meta.get('src')
        if dropped: log(f"Y: version(s) from {dropped} dropped (detached arm, closing leaves a blob); kept {good[0].meta.get('src')} with its gap closed")
    # ? : join hook / stem / dot
    # size check: every cap-height glyph against the median cap height of the set
    med, _ = height_stats(src, [k for k in SIZE_KEYS if k not in '!?&'])
    log(f"median cap-height glyph: {med:.0f} units")
    rep = []
    for k in SIZE_KEYS:
        if k not in src: continue
        for vi, g in enumerate(src[k]):
            dev = g.h / med - 1
            if abs(dev) > 0.05:
                src[k][vi] = fit_height(g, med, w); rep.append(f"{k}{vi + 1} {dev * 100:+.0f}%->0")
    log("size check, rescaled to the median (were outside ±5%): " + ', '.join(rep))
    src['?'] = [fix_question(g, src['!'][0], w) for g in src['?']]
    log(f"?: hook stroke {QINFO['sw']:.0f} units vs capitals {QINFO['w']:.0f} ({(QINFO['sw']/QINFO['w']-1)*100:+.0f}%)"); log(f"?: rebuilt from the source hook and the dot of !, {src['?'][0].h:.0f} units tall (! is {src['!'][0].h:.0f}), on the baseline")
    # versions of T and (if needed) Y by variation, so the two-version rotation still works
    for k, kw in (('T', dict(tilt=2.0, bar_k=1.05, seed=7)), ('Y', dict(tilt=-2.0, bar_k=1.05, seed=11))):
        if len(src[k]) == 1:
            src[k].append(vary(src[k][0], w, **kw)); src[k][0] = norm(src[k][0], kind='source')
            log(f"{k}: version 2 made from version 1 (tilt {kw['tilt']:+.0f}°, crossbar/arms ×{kw['bar_k']}, wobble 3 units)")
    hand = {k: pick(ext[k], 1) for k in HAND_KEYS if k in ext}                          # hand-drawn marks from rows 8 and 9
    for k in HAND_KEYS: src.pop(k, None)
    D = build(src, w)
    F = {}
    for k, gs in src.items():
        F[k] = [norm(g, kind=('varied' if g.meta.get('kind') == 'varied' else 'source')) for g in gs]
    for k, gs in D.items(): F[k] = gs
    BUILT.update({k: D[k] for k in HAND_KEYS if k in D})
    for k, gs in hand.items():
        g = gs[0]
        if k == '/': g = fix_slash(g)
        if k == ';' and ':' in F: g = shift(g, 0, F[':'][0].top - g.top)               # dot level with the upper dot of :
        HAND[k] = norm(g, kind='hand', src=g.meta.get('src'))
        if k in USE_HAND: F[k] = [HAND[k]]
    # the rebuilt J has its own height now (top bar added): bring it to the same cap height
    F['J'] = [fit_height(g, med, w) if abs(g.top / med - 1) > 0.05 else g for g in F['J']]
    # lowercase from capitals (i stays the dotted small i)
    for c in "ABCDEFGHJKLMNOPQRSTUVWXYZ":
        F[c.lower()] = [lower(g, w) for g in F[c]]
    for c, lc in (('Ä', 'ä'), ('Ö', 'ö'), ('Å', 'å')): F[lc] = [lower(g, w) for g in F[c]]
    F['i'] = [norm(g, kind='source') for g in src['i']]
    # drop duplicate versions (two identical builds)
    for k, gs in F.items():
        if len(gs) == 2 and gs[0].a.shape == gs[1].a.shape and np.array_equal(gs[0].a, gs[1].a): F[k] = gs[:1]
    return F, src, w
