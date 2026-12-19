"""Stage 1: segment source lines 5, 6, 7 (+ the three tall I's of line 9), clean each glyph,
align it to its line's baseline and scale each WHOLE LINE so its cap height is 700 units.
Returns a dict  key -> list of Gl  (unit space, y up, baseline 0, 1 px = 1 unit)."""
import os, json, cv2, numpy as np
from ink import calibrate, ink_mask, SCALE as S
from gl import Gl, trim, smooth

CAP = 700
CLAMP = 0.04 * CAP                      # letters may sit at most 4% of cap height above/below the baseline
LINES = {4: 320, 5: 385, 6: 452, 7: 522, 8: 600, 9: 672}      # approx. row centres in source px
TEXT = {5: "SPHiNX OF BLACK QUARTZ, JUDGE MY VOW", 6: "PACK MY BOX WiTH FiVE DOZEN LiQUOR JUGS"}
L8 = ["–", ";", "“", "”", "@", "#", "%", "+", "=", "/", "\\", "*"]      # row 8: @ # \ are not used
L7 = list("1234567890!?,.:") + ["’", "(", ")", "&", "↓", "→"]
# stray marker bits and the red scribble above the 7 and 8 (source px rectangles x0,y0,x1,y1 around the centre)
DROP_RECTS = [(1568, 480, 1600, 525), (808, 498, 838, 548), (690, 455, 812, 497)]
SHEAR = 0.25
# ink blobs of lines 5 and 6, left to right, and the letters each contains (touching letters are cut apart)
BLOBS = {5: ["S","P","H","i","N","X","O","F","B","LAC","K","Q","U","ARTZ",",","J","U","DG","E","M","Y","V","OW"],
         6: ["P","A","C","K","M","Y","BO","X","W","i","TH","F","i","V","E","D","O","Z","E","N","L","i","Q","U","O","R","J","U","G","S"]}
EXCLUDE = {('C', 5)}          # the C in BLACK is drawn as a broken arc; not used
WID = {'I': .45, 'i': .45, 'J': .8, 'M': 1.35, 'W': 1.5, 'L': .9, 'F': .9, 'E': .9, 'T': 1.0, 'Y': 1.0, ',': .4}

def split_blob(mask, k, chars):
    """split a mask into k letters at minima of the sheared (italic-aware) vertical projection"""
    h, w = mask.shape
    ys, xs = np.nonzero(mask); xs2 = xs + (ys - h / 2) * SHEAR
    lo, hi = xs2.min(), xs2.max()
    hist, _ = np.histogram(xs2, bins=int(hi - lo) + 1, range=(lo, hi + 1))
    wts = np.array([WID.get(c, 1.0) for c in chars]); cum = np.cumsum(wts) / wts.sum()
    cuts = []
    for j in range(k - 1):
        target = lo + cum[j] * (hi - lo); win = int(0.44 * (hi - lo) / k) + 4
        a, b = int(max(0, target - lo - win)), int(min(len(hist) - 1, target - lo + win))
        seg = hist[a:b + 1].astype(float) + 0.002 * (np.arange(a, b + 1) - (target - lo)) ** 2 * hist.max() / max(win, 1)
        cuts.append(lo + a + int(np.argmin(seg)))
    bounds = [-1e9] + cuts + [1e9]; out = []
    for j in range(k):
        sel = (xs2 >= bounds[j]) & (xs2 < bounds[j + 1]); p = np.zeros_like(mask); p[ys[sel], xs[sel]] = 255; out.append(p)
    return out

MULTI = set(";“”%=ÅÄÖ")           # characters made of several parts (dots, rings, two bars): keep every part that is not a speck

def clean(mask, ch):
    """drop specks / fragments not connected to the main strokes, except intended parts (dots)"""
    cs, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)        # pin-holes (ink pores) -> filled
    mask = mask.copy()
    for i, c in enumerate(cs):
        if hier[0][i][3] >= 0 and cv2.contourArea(c) < 500: cv2.drawContours(mask, cs, i, 255, -1)
    n, lab, st, _ = cv2.connectedComponentsWithStats((mask > 0).astype(np.uint8), connectivity=8)
    if n <= 2: return mask
    areas = st[1:, 4]; order = np.argsort(-areas) + 1
    keep = {order[0]}
    if ch in "i!?:": keep.add(order[1])                        # body + dot
    for c in order[1:]:
        if st[c, 4] >= (0.012 if ch in MULTI else 0.10) * areas.max() and ch not in "i!?:": keep.add(c)
    return np.where(np.isin(lab, list(keep)), 255, 0).astype(np.uint8)

def fit_baseline(pts):
    pts = np.array(pts, float); keep = np.ones(len(pts), bool)
    for _ in range(4):
        a, b = np.polyfit(pts[keep, 0], pts[keep, 1], 1)
        res = pts[:, 1] - (a * pts[:, 0] + b); mad = np.median(np.abs(res[keep])) + 1e-6
        keep = np.abs(res) < max(2.5 * mad, 2)
    return a, b

def extract(path, log=print):
    thr, cal = calibrate(path, log)
    m = ink_mask(path, thr)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    comps = []
    for i in range(1, n):
        x, y, w, h, a = [int(v) for v in st[i]]
        if a < 30 * S * S / 4 or w > 900 or h > 700 or a > 150000 or y < 285 * S: continue
        cx, cy = (x + w / 2) / S, (y + h / 2) / S
        line = min(LINES, key=lambda L: abs(cy - LINES[L]))
        if cy > 470 and any(r[0] <= cx <= r[2] and r[1] <= cy <= r[3] for r in DROP_RECTS): continue      # stray bits in the gap between lines 6 and 7
        if line == 4: continue
        if line == 7 and y > 480 * S and a < 600: continue
        comps.append(dict(id=i, x=x, y=y, w=w, h=h, a=a, cx=x + w / 2, cy=y + h / 2, line=line))
    rec = []        # raw glyph records at 4x: ch, line, mask, x4, y4, cut

    def crop(parts):
        x0, x1 = min(p['x'] for p in parts), max(p['x'] + p['w'] for p in parts)
        y0, y1 = min(p['y'] for p in parts), max(p['y'] + p['h'] for p in parts)
        return np.isin(lab[y0:y1, x0:x1], [p['id'] for p in parts]).astype(np.uint8) * 255, x0, y0

    for L in (5, 6):
        cs = sorted([c for c in comps if c['line'] == L], key=lambda c: c['x'])
        capg = np.median([c['h'] for c in cs if c['a'] > 3500])
        mains = [c for c in cs if not (c['h'] < .3 * capg and c['w'] < .3 * capg)]
        dots = [c for c in cs if c not in mains]
        groups = [dict(parts=[c], x0=c['x'], x1=c['x'] + c['w']) for c in mains]
        for d in dots:                                          # attach to the glyph whose centre is nearest, if overlapping
            cand = [g for g in groups if min(g['x1'], d['x'] + d['w']) - max(g['x0'], d['x']) > -0.1 * capg]
            if cand:
                g = min(cand, key=lambda g: abs((g['x0'] + g['x1']) / 2 - d['cx'])); g['parts'].append(d)
                g['x0'] = min(g['x0'], d['x']); g['x1'] = max(g['x1'], d['x'] + d['w'])
        groups.sort(key=lambda g: g['x0'])
        spec = BLOBS[L]                                          # letters in each ink blob, left to right (checked by eye)
        ar = lambda g: sum(p['a'] for p in g['parts'])
        changed = True
        while changed:                                           # pieces lying (mostly) under/over another blob belong to it
            changed = False
            for gi, g in enumerate(groups):
                wd = g['x1'] - g['x0']
                for gj, h in enumerate(groups):
                    if gi != gj and ar(g) < ar(h) and min(g['x1'], h['x1']) - max(g['x0'], h['x0']) >= 0.6 * wd:
                        h['parts'] += g['parts']; h['x0'] = min(h['x0'], g['x0']); h['x1'] = max(h['x1'], g['x1'])
                        del groups[gi]; changed = True; break
                if changed: break
        med_a = np.median([ar(g) for g in groups])
        for g in [g for g in groups if ar(g) < 0.2 * med_a]:      # tiny stray fragments join their nearest neighbour
            others = [h for h in groups if h is not g]; t = min(others, key=lambda h: abs((h['x0'] + h['x1']) - (g['x0'] + g['x1'])))
            t['parts'] += g['parts']; t['x0'] = min(t['x0'], g['x0']); t['x1'] = max(t['x1'], g['x1']); groups.remove(g)
        if len(groups) != len(spec): log('   '+' '.join(f"[{g['x0']//4},{sum(p['a'] for p in g['parts'])//16}]" for g in groups)); log(f"  ! L{L}: {len(groups)} blobs vs {len(spec)} expected"); continue
        for letters, g in zip(spec, groups):
            sub, x0, y0 = crop(g['parts'])
            if len(letters) == 1: pieces = [(sub, x0, y0)]; cut = False
            else: pieces = [(p, x0, y0) for p in split_blob(sub, len(letters), letters)]; cut = True
            for ch, (mk, px, py) in zip(letters, pieces):
                if ch != ',' and (ch, L) not in EXCLUDE: rec.append(dict(ch=ch, line=L, mask=mk, x=px, y=py, cut=cut or None))
    # line 7 and the I's of line 9: cluster by horizontal proximity
    def cluster(cs, gap):
        groups = []
        for c in sorted(cs, key=lambda c: c['x']):
            if groups and c['x'] - groups[-1]['x1'] < gap:
                g = groups[-1]; g['parts'].append(c); g['x1'] = max(g['x1'], c['x'] + c['w'])
            else: groups.append(dict(parts=[c], x1=c['x'] + c['w']))
        return groups
    g7 = cluster([c for c in comps if c['line'] == 7], 28)
    if len(g7) != len(L7): log(f"  ! L7 {len(g7)} groups vs {len(L7)}")
    for ch, g in zip(L7, g7):
        mk, x0, y0 = crop(g['parts']); rec.append(dict(ch=ch, line=7, mask=mk, x=x0, y=y0, cut=None))
    g9 = cluster([c for c in comps if c['line'] == 9 and c['cx'] < 320 * S], 28)
    for g in g9[:3]:
        mk, x0, y0 = crop(g['parts']); rec.append(dict(ch='I', line=9, mask=mk, x=x0, y=y0, cut=None))
    g9b = cluster([c for c in comps if c['line'] == 9 and c['cx'] >= 320 * S], 28)          # the hand-drawn Å Ä Ö
    if len(g9b) != 3: log(f"  ! L9 Å Ä Ö: {len(g9b)} groups vs 3")
    for ch, g in zip("ÅÄÖ", g9b):
        mk, x0, y0 = crop(g['parts']); rec.append(dict(ch=ch, line=9, mask=mk, x=x0, y=y0, cut=None))
    g8 = cluster([c for c in comps if c['line'] == 8], 28)
    if len(g8) != len(L8): log(f"  ! L8 {len(g8)} groups vs {len(L8)}")
    for ch, g in zip(L8, g8):
        if ch in "@#\\": continue
        mk, x0, y0 = crop(g['parts']); rec.append(dict(ch=ch, line=8, mask=mk, x=x0, y=y0, cut=None))
    for r in rec:
        r['mask'] = clean(r['mask'], r['ch']); ys, xs = np.nonzero(r['mask'])
        r['x'] += int(xs.min()); r['y'] += int(ys.min()); r['mask'] = r['mask'][ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        r['w'], r['h'] = r['mask'].shape[1], r['mask'].shape[0]; r['cx'] = r['x'] + r['w'] / 2

    # ---- baseline + cap height per line, one scale factor per line ----
    out = {}; info = {}
    for L in (5, 6, 7, 9, 8):
        rs = [r for r in rec if r['line'] == L]
        if L == 8:                                   # row 8 has no letters to fit a baseline to: same hand, same scale as row 9; placed by role below
            s = info[9]['scale']; a = 0.0; b = 0.0; base = lambda x: 0.0
            info[8] = dict(tilt_deg=0.0, cap_px=info[9]['cap_px'], scale=s)
        else:
            base_set = [r for r in rs if (r['ch'] not in "JQ,’“”" and (r['ch'].isalpha() or r['ch'].isdigit()))]
            a, b = fit_baseline([(r['cx'], r['y'] + r['h']) for r in base_set])
            base = lambda x: a * x + b
            capset = [r for r in rs if (r['ch'].isupper() and r['ch'] not in 'Q' and L != 9) or r['ch'].isdigit() or (L == 9 and r['ch'] == 'I')]
            capk = float(np.median([base(r['cx']) - r['y'] for r in capset]))
            s = CAP / capk
            info[L] = dict(tilt_deg=float(np.degrees(np.arctan(a))), cap_px=capk / S, scale=s)
        for r in rs:
            u = cv2.GaussianBlur(r['mask'], (0, 0), 2.2)               # smooth the 4x pixel steps first ...
            u = cv2.resize(u, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
            u = cv2.GaussianBlur(u, (0, 0), 2.5)                       # ... then lightly again at font scale (marker wobble stays)
            g = trim(Gl((u > 127).astype(np.uint8) * 255, 0, 0))
            d = (base(r['cx']) - (r['y'] + r['h'])) * s         # bottom above baseline (+) / below (-)
            ch = r['ch']
            lo = -2.5 * CAP * 0.07 if ch in "Q" else (-CAP * 0.2 if ch in ",;" else -CLAMP)
            d = float(np.clip(d, lo, CLAMP)) if ch not in "’“”()↓→&" else d
            g.top = d + g.h; g.x = 0
            # punctuation placement rules
            if ch == '.': g.top = g.h
            elif ch in "’“”": g.top = CAP
            elif ch in "()": g.top = CAP / 2 + g.h / 2
            elif ch in "↓→←↑": g.top = CAP / 2 + g.h / 2
            elif ch in ":!?": g.top = g.h
            elif ch == '&': g.top = g.h
            elif L == 8:                                           # row 8 marks: placed by role (cap = 700, baseline = 0)
                g.top = {'–': .45 * CAP + g.h / 2, '+': .45 * CAP + g.h / 2, '=': .45 * CAP + g.h / 2, '*': .70 * CAP + g.h / 2,
                         ';': .60 * CAP + g.h / 2 - 140 * 0, '%': g.h, '/': g.h}.get(ch, g.top)
            g.meta.update(ch=ch, line=L, cut=r['cut'], src=f"L{L}")
            out.setdefault(ch, []).append(g)
    return out, info, cal

if __name__ == "__main__":
    import sys
    o, info, cal = extract(sys.argv[1]); print(info); print({k: len(v) for k, v in sorted(o.items())})
