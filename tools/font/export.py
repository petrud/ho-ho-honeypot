"""Stage 3: glyph bitmaps -> spacing, kerning, traced outlines -> OTF (+ WOFF) with two rotating versions per character.
usage: export.py <fonts dir>     (reads glyphs/*.png + glyphs.json, writes chimney-hand.otf/.woff and chimney-hand-b.otf/.woff,
                                  spacing.json, plus kerning.txt)
Open-source tools only: OpenCV, NumPy, fontTools. WOFF2 needs the brotli package."""
import sys, os, json
import cv2, numpy as np
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.ttLib import TTFont

CAP = 700
UPM = 1000
M0 = 0.06 * CAP                  # side margin: ink edge + 6% of cap height
WORD = 0.35 * CAP                # word space
DEPTH = 0.30 * CAP               # open space deeper than this does not count for the optical balance
ALPHA = 0.5                      # how much of an open side's depth is given back as tighter spacing
KERN_PAIRS = ['AV', 'AW', 'TA', 'LT', 'LY', 'PA', 'VA', 'WA', 'YA', 'FA', 'To', 'Ty']
KERN_TARGET = 0.07 * CAP         # minimum clearance between ink of a kerned pair
GUARD = 0.03 * CAP               # no other pair may come closer than this (rounded marker ends must not touch)
FAMILY = 'Chimney Hand'

D = sys.argv[1]
J = json.load(open(D + '/glyphs.json'))
GL = {}                          # key -> [ (mask uint8 (y down), x, top) ]
for m in sorted(J['glyphs'], key=lambda m: (m['cp'], m['v'])):
    im = cv2.imread(f"{D}/glyphs/{m['file']}", cv2.IMREAD_UNCHANGED)
    GL.setdefault(m['key'], []).append(dict(a=im[..., 3], x=m['x'], top=m['top']))

# ---------- twin versions: same cap height, same baseline ----------
# The two drawn versions of a character are scaled (uniformly) to the pair's mean top and bottom, so swapping them
# (the boil) changes the stroke shape but never the size or the position of the letter.
def match_pair(k):
    gs = GL[k]
    if len(gs) < 2: return
    a, b = gs[0], gs[1]
    T = (a['top'] + b['top']) / 2; B = (a['top'] - a['a'].shape[0] + b['top'] - b['a'].shape[0]) / 2
    for g in (a, b):
        h = g['a'].shape[0]; s = (T - B) / h
        if abs(s - 1) > 1e-3:
            w = max(1, int(round(g['a'].shape[1] * s))); hh = max(1, int(round(h * s)))
            g['a'] = cv2.resize(g['a'], (w, hh), interpolation=cv2.INTER_AREA)
        g['top'] = T
for k in GL: match_pair(k)

# ---------- spacing ----------
def rows(g):
    """for each y (unit, baseline 0) in [-200, 800): left / right ink edge x (relative to the ink box), nan where no ink"""
    a = g['a'] > 0; h, w = a.shape; L = np.full(1000, np.nan); R = np.full(1000, np.nan)
    for r in range(h):
        nz = np.flatnonzero(a[r])
        if len(nz):
            y = int(round(g['top'] - r - 0.5)) + 200
            if 0 <= y < 1000: L[y] = nz[0]; R[y] = nz[-1] + 1
    return L, R
for k, gs in GL.items():
    for g in gs:
        g['L'], g['R'] = rows(g); g['w'] = g['a'].shape[1]

def depths(g):
    sl = slice(200, 200 + CAP)
    dl = np.where(np.isnan(g['L'][sl]), DEPTH, np.minimum(g['L'][sl], DEPTH)).mean()
    dr = np.where(np.isnan(g['R'][sl]), DEPTH, np.minimum(g['w'] - g['R'][sl], DEPTH)).mean()
    return dl, dr
LET = [k for k in GL if k.isalnum() and k not in 'iÅÄÖåäö']
dl_ref = float(np.median([depths(g)[0] for k in LET for g in GL[k]])); dr_ref = float(np.median([depths(g)[1] for k in LET for g in GL[k]]))
for k, gs in GL.items():
    for g in gs:
        dl, dr = depths(g)
        if not (k.isalnum() or k in '?!&'):                  # punctuation, brackets, dashes: plain margins
            g['lsb'] = g['rsb'] = M0 if k not in ',.:;’“”-–' else 0.5 * M0
        else:
            g['lsb'] = float(np.clip(M0 - ALPHA * (dl - dl_ref), 0.0, 1.5 * M0))
            g['rsb'] = float(np.clip(M0 - ALPHA * (dr - dr_ref), 0.0, 1.5 * M0))
        if k in 'Gg': g['rsb'] += 0.10 * CAP              # G's crossbar reaches far to the right: extra room before the next letter or the word space
        g['adv'] = g['w'] + g['lsb'] + g['rsb']
# twin versions share one advance width: the narrower drawing is centred in it (so the neighbours never move)
for k, gs in GL.items():
    if len(gs) > 1:
        adv = max(g['adv'] for g in gs)
        for g in gs:
            extra = (adv - g['adv']) / 2; g['lsb'] += extra; g['rsb'] += extra; g['adv'] = adv

def clearance(a, b):
    """smallest horizontal gap between the ink of a (left) and b (right), same y, with b placed at a's advance"""
    ra = a['lsb'] + a['R'] - 0                                  # right edge of a's ink in a's coordinates
    lb = a['adv'] + b['lsb'] + b['L']
    both = ~np.isnan(ra) & ~np.isnan(lb)
    both[:200 - 120] = False                                      # ignore tails far below the baseline
    return float((lb - ra)[both].min()) if both.any() else 9e9

KERN = {}
def kern_for(ka, kb, target):
    cl = min(clearance(a, b) for a in GL[ka] for b in GL[kb])
    return int(round(target - cl)), cl
for p in KERN_PAIRS:
    if p[0] in GL and p[1] in GL:
        v, cl = kern_for(p[0], p[1], KERN_TARGET)
        if v < 0: KERN[p] = max(v, -int(0.26 * CAP))          # never tuck a letter further than a quarter of cap height
        print(f"kern {p}: clearance {cl:.0f} -> {KERN.get(p, 0)}")
guard = {}
keys = [k for k in GL if k not in ' ']
for ka in keys:
    for kb in keys:
        if ka + kb in KERN: continue
        v, cl = kern_for(ka, kb, GUARD)
        if cl < GUARD: guard[ka + kb] = v
print(f"guard pairs (would touch otherwise): {len(guard)}")
KERN.update(guard)
# G (and g, which is cut from it): its crossbar must never sit closer to the next letter than the normal gap between letters
G_GAP = 2 * M0
gfix = {}
for ka in 'Gg':
    for kb in keys:
        v, cl = kern_for(ka, kb, G_GAP)
        if v > 0: gfix[ka + kb] = v
KERN.update(gfix)
print(f"G / g: {len(gfix)} pairs opened up to a {G_GAP:.0f}-unit minimum gap (largest +{max(gfix.values(), default=0)})")

# ---------- outlines ----------
def trace(g):
    """bitmap (1px = 1 unit) -> list of contours of cubic segments, in font coordinates (origin at lsb - ink left edge)"""
    P = 4; a = cv2.copyMakeBorder(g['a'], P, P, P, P, cv2.BORDER_CONSTANT, value=0)
    big = cv2.resize(a, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC); big = cv2.GaussianBlur(big, (0, 0), 3.0)
    big = (big > 127).astype(np.uint8) * 255
    cs, hier = cv2.findContours(big, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for i, c in enumerate(cs):
        if cv2.contourArea(c) < 60 * 16: continue
        c = cv2.approxPolyDP(c, 4.5, True)[:, 0, :].astype(float)          # 4.5 px at 4x = 1.1 unit tolerance
        if len(c) < 3: continue
        xs = g['lsb'] + (c[:, 0] + 0.5) / 4 - P; ys = g['top'] + P - (c[:, 1] + 0.5) / 4
        pts = np.stack([xs, ys], 1)
        area = 0.5 * np.sum(pts[:, 0] * np.roll(pts[:, 1], -1) - np.roll(pts[:, 0], -1) * pts[:, 1])
        outer = hier[0][i][3] < 0
        want_ccw = outer                                                    # CFF: outer counter-clockwise, holes clockwise
        if (area > 0) != want_ccw: pts = pts[::-1]
        out.append(pts)
    return out

def draw(pen, contours):
    for pts in contours:
        n = len(pts); pen.moveTo(tuple(pts[0]))
        for i in range(n):                                                  # Catmull-Rom -> cubic, tangents capped to avoid overshoot
            p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
            seg = np.linalg.norm(p2 - p1)
            t1 = (p2 - p0) / 6; t2 = (p3 - p1) / 6
            for t in (t1, t2):
                l = np.linalg.norm(t)
                if l > 0.45 * seg: t *= 0.45 * seg / l
            c1 = p1 + t1; c2 = p2 - t2
            pen.curveTo(tuple(c1), tuple(c2), tuple(p2))
        pen.closePath()

# ---------- build the fonts ----------
ALIASES = {"'": '’', '‘': '’', '"': '”', '\u00a0': ' '}
def uname(k): return 'uni%04X' % ord(k)

def build(flip, fam, path):
    order = ['.notdef', 'space']; metrics = {'.notdef': (500, 0), 'space': (int(WORD), 0)}; cmap = {32: 'space', 0xA0: 'space'}
    chars = {}; defaults = []; alts = []
    pen_cache = {}
    cs = {}
    def add(name, g):
        pen = T2CharStringPen(g['adv'], None); draw(pen, trace(g)); cs[name] = pen.getCharString(); metrics[name] = (int(round(g['adv'])), 0)
        order.append(name)
    for k in sorted(GL, key=ord):
        if k == ' ': continue
        vs = GL[k]; v1, v2 = (vs[0], vs[1] if len(vs) > 1 else vs[0])
        assert int(round(v1['adv'])) == int(round(v2['adv'])), k
        if flip: v1, v2 = v2, v1
        add(uname(k), v1); add(uname(k) + '.alt', v2)
        cmap[ord(k)] = uname(k); defaults.append(uname(k)); alts.append(uname(k) + '.alt')
    for src, dst in ALIASES.items():
        if dst in GL or dst == ' ': cmap[ord(src)] = cmap[ord(dst)] if dst != ' ' else 'space'
    # .notdef: an open box
    pen = T2CharStringPen(500, None)
    for pts, ccw in (([(60, 0), (440, 0), (440, 700), (60, 700)], True), ([(110, 50), (110, 650), (390, 650), (390, 50)], False)):
        pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
    cs['.notdef'] = pen.getCharString(); pen_sp = T2CharStringPen(int(WORD), None); cs['space'] = pen_sp.getCharString()

    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
    ps = fam.replace(' ', '') + '-Regular'
    fb.setupCFF(ps, dict(FullName=fam, FamilyName=fam, Weight='Regular'), cs, dict())
    fb.setupHorizontalMetrics({n: (a, 0) for n, (a, _) in metrics.items()})
    fb.setupHorizontalHeader(ascent=800, descent=-200, lineGap=0)
    fb.setupNameTable(dict(familyName=fam, styleName='Regular', uniqueFontIdentifier=ps + ';1.0', fullName=fam, psName=ps, version='Version 1.000',
                           copyright='Down the Chimney handwriting font, drawn by the project owner'))
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, sTypoLineGap=0, usWinAscent=1000, usWinDescent=300, sCapHeight=700, sxHeight=546,
                fsType=0, achVendID='VLTC')
    fb.setupPost(); fb.setupDummyDSIG = None
    fb.save(path)
    # OpenType features: calt rotates the two versions (1st default, 2nd alt, 3rd default ...); kern pairs on both versions
    cls = lambda k: f"[{uname(k)} {uname(k)}.alt]"
    kernlines = ''.join(f"    pos {cls(p[0])} {cls(p[1])} {v};\n" for p, v in sorted(KERN.items()))
    fea = f"""languagesystem DFLT dflt;
languagesystem latn dflt;
@dflt = [{' '.join(defaults)}];
@alt = [{' '.join(alts)}];
lookup TOALT {{ sub @dflt by @alt; }} TOALT;
feature calt {{ sub @dflt @dflt' lookup TOALT; }} calt;
feature kern {{
{kernlines}}} kern;
"""
    font = TTFont(path); addOpenTypeFeaturesFromString(font, fea); font.save(path)
    for flavor, ext in (('woff', 'woff'), ('woff2', 'woff2')):
        f = TTFont(path); f.flavor = flavor; f.save(path.replace('.otf', '.' + ext))
    return fea

build(False, FAMILY, D + '/chimney-hand.otf')
build(True, FAMILY + ' B', D + '/chimney-hand-b.otf')
json.dump(dict(word_space=WORD, margin=M0, kern=KERN, glyph_advances={k: [round(g['adv']) for g in gs] for k, gs in GL.items()}), open(D + '/spacing.json', 'w'), ensure_ascii=False, indent=1)
print('kerned pairs:', {p: v for p, v in KERN.items() if p in KERN_PAIRS})
for f in sorted(os.listdir(D)):
    if f.startswith('chimney-hand'): print(f, os.path.getsize(D + '/' + f) // 1024, 'KB')
