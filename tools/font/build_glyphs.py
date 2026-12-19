"""Run stages 1-2 and write the glyph set + the review sheet.
usage: build_glyphs.py <source.png> <outdir>   (outdir gets glyphs/*.png, glyphs.json, contact_sheet.html)"""
import sys, os, json, base64, html, io
import cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract import extract, CAP
from derive import assemble, MARGIN, HAND, BUILT, USE_HAND, HAND_KEYS, components, stroke_width
from gl import Gl

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT + '/glyphs', exist_ok=True)
log_lines = []
def log(s): print(s); log_lines.append(s)

ext, info, cal = extract(SRC, log)
F, src, w = assemble(ext, log)

def rgba_png(g):
    rgba = np.zeros(g.a.shape + (4,), np.uint8); rgba[..., :3] = (64, 59, 59)    # BGR graphite
    rgba[..., 3] = g.a
    ok, buf = cv2.imencode('.png', rgba); return buf.tobytes()

WANT = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ") + ['i'] + list("abcdefghjklmnopqrstuvwxyz") + list("0123456789") + \
       list("!?,.:;’“”()&/+=*%-–↓→←↑ÅÄÖåäö")
MISSING = ['@', '#']
meta = []
for k, gs in F.items():
    for v, g in enumerate(gs):
        name = f"U{ord(k):04X}_v{v + 1}.png"
        open(f"{OUT}/glyphs/{name}", 'wb').write(rgba_png(g))
        meta.append(dict(key=k, cp=ord(k), v=v + 1, file=name, kind=g.meta.get('kind', 'source'), src=g.meta.get('src'),
                         cut=bool(g.meta.get('cut')), x=g.x, top=g.top, w=g.w, h=g.h,
                         lsb=MARGIN, adv=g.w + 2 * MARGIN))
json.dump(dict(glyphs=meta, cal=cal, lines=info, stroke_width=w, missing=MISSING), open(OUT + '/glyphs.json', 'w'), indent=1, ensure_ascii=False)

# ---------------- sheet ----------------
K = 0.15                       # px per font unit -> cap height 105 px
TOP, BOT = 1010, -260           # visible vertical range in units
H = (TOP - BOT) * K
def b64(g): return 'data:image/png;base64,' + base64.b64encode(rgba_png(g)).decode()
def tile(g, label='', cls=''):
    wpx = (g.w + 2 * MARGIN) * K
    return (f'<figure class="t {cls}" style="width:{wpx:.0f}px;height:{H:.0f}px;--h:{H:.0f}px">'
            f'<i class="gl base" style="top:{(TOP) * K:.0f}px"></i><i class="gl cap" style="top:{(TOP - CAP) * K:.0f}px"></i>'
            f'<i class="gl low" style="top:{(TOP - 0.78 * CAP) * K:.0f}px"></i><i class="gl desc" style="top:{(TOP + 200) * K:.0f}px"></i>'
            f'<img src="{b64(g)}" style="left:{MARGIN * K:.0f}px;top:{(TOP - g.top) * K:.1f}px;width:{g.w * K:.1f}px">'
            f'<figcaption>{label}</figcaption></figure>')
def cell(k, gs):
    tiles = ''
    for v, g in enumerate(gs):
        kind = g.meta.get('kind', 'source'); cut = g.meta.get('cut')
        tag = {'built': 'built', 'fixedJ': 'fixed J', 'lower': '78%', 'source': g.meta.get('src', '') + (' · cut' if cut else '')}.get(kind, kind)
        tiles += tile(g, f'v{v + 1} · {tag}', {'built': 'built', 'fixedJ': 'fixj'}.get(kind, ''))
    one = ' <b class="one">1 version</b>' if len(gs) == 1 else ''
    return f'<div class="cell"><div class="lab">{html.escape(k)}{one}</div><div class="tiles">{tiles}</div></div>'
def group(title, keys, note=''):
    cs = ''.join(cell(k, F[k]) for k in keys if k in F)
    return f'<h2>{title}</h2><p class="n">{note}</p><div class="grp">{cs}</div>'

# J before / after
jb = ''.join(tile(g, f'before v{i + 1} · {g.meta.get("src")}') for i, g in enumerate(src['J']))
ja = ''.join(tile(g, f'after v{i + 1}', 'fixj') for i, g in enumerate(F['J']))
ctx = ''.join(tile(F[c][0], c) for c in "UDGEJ")
jsec = f'<h2>The J: before and after</h2><div class="jrow"><div><div class="lab2">Before (source, reads like a U)</div><div class="tiles">{jb}</div></div><div><div class="lab2">After (hook ends at 30% of cap height, T-bar on top)</div><div class="tiles">{ja}</div></div><div><div class="lab2">Next to its neighbours</div><div class="tiles">{ctx}</div></div></div>'

# hand-drawn (rows 8, 9) vs built, before / after
def hrow(k):
    b = ''.join(tile(g, f'built v{i + 1}', 'built') for i, g in enumerate(BUILT[k]))
    h = tile(HAND[k], 'hand-drawn', '' if k in USE_HAND else 'bad')
    parts = components(HAND[k].a)[0] - 1
    r = stroke_width(HAND[k]) / w
    used = 'hand-drawn' if k in USE_HAND else 'built (hand-drawn is broken)'
    return (f'<div class="cell"><div class="lab">{html.escape(k)} <span class="n">{parts} part(s), stroke {r * 100:.0f}% of capital weight; <b>used: {used}</b></span></div>'
            f'<div class="tiles">{b}<div style="width:14px"></div>{h}</div></div>')
hsec = '<h2>Hand-drawn marks from rows 8 and 9: before (built) and after (hand-drawn)</h2><p class="n">Yellow = built from existing strokes. White = drawn by hand. The one marked “used” goes in the font.</p><div class="grp">' + ''.join(hrow(k) for k in HAND_KEYS if k in HAND) + '</div>'
ones = [k for k in WANT if k in F and len(F[k]) == 1]
missing = [k for k in WANT if k not in F] + MISSING
built = [k for k in WANT if k in F and F[k][0].meta.get('kind') == 'built']
summary = f'''<div class="sum"><h2>Summary</h2><ul>
<li><b>Ink threshold:</b> {cal['thr']:.2f} (half of full ink). Mean stroke width: source {cal['w_src']:.2f} px, result {cal['w_res']:.2f} px, a difference of {100 * (cal['w_res'] / cal['w_src'] - 1):+.1f}% (target: within 10%).</li>
<li><b>Capital stroke width in the font:</b> about {w:.0f} units ({w / CAP * 100:.0f}% of cap height). Lowercase is thickened by {(1 - 0.78) * w / 2:.1f} units a side to match.</li>
<li><b>Per-line scale</b> (cap height 700 units, one factor per whole line): {'; '.join(f"line {L}: ×{v['scale']:.2f}, source baseline tilt {v['tilt_deg']:.1f}°" for L, v in info.items())}</li>
<li><b>Built from strokes</b> (yellow tiles): {' '.join(built)}</li>
<li><b>Missing:</b> {' '.join(missing)}</li>
<li><b>Only one version:</b> {' '.join(ones)}</li></ul>
<p class="n">Tiles are drawn at true relative size on a shared baseline. Solid line = baseline, blue dashed = cap height (700), green dotted = lowercase height (78%), grey dotted = descender (−200). Margins shown are the planned 6% side bearings.</p></div>'''

css = '''body{font:14px system-ui;margin:24px;background:#f6f5f1;color:#3b3b40}h1{margin:0 0 8px}h2{margin:28px 0 4px;font-size:18px}.n{color:#6a6a70;margin:0 0 8px;font-size:13px}
.grp{display:flex;flex-wrap:wrap;gap:14px 18px}.cell{display:block}.lab{font:700 15px system-ui;margin-bottom:2px}.lab2{font-size:12px;color:#6a6a70;margin-bottom:2px}
.one{font-weight:400;font-size:11px;color:#b8323a;background:#fbe9ea;padding:0 4px;border-radius:2px;margin-left:4px}
.tiles{display:flex}.t{position:relative;margin:0;background:#fff;border-right:1px dotted #e4e4e4;box-sizing:content-box}.t img{position:absolute}
.t.bad{background:#fdecec}.t.built{background:#fff8e1}.t.fixj{background:#e8f5ec}.t figcaption{position:absolute;bottom:-17px;left:0;right:0;font-size:10px;color:#6a6a70;text-align:center;white-space:nowrap;overflow:visible}
.t{margin-bottom:20px}.gl{position:absolute;left:0;right:0;height:0;border-top:1px solid #3b3b40}.gl.cap{border-top:1px dashed #5b8fd1}.gl.low{border-top:1px dotted #57a06f}.gl.desc{border-top:1px dotted #bbb}.gl.base{border-top:1.5px solid #3b3b40}
.jrow{display:flex;gap:40px;flex-wrap:wrap}.sum{background:#fff;border:1px solid #ddd;padding:4px 18px 12px}.sum li{margin:4px 0}'''
caps = list("ABCDEFGHIJKLMNOPQRSTUVWXYZ")
body = ''.join([
    '<h1>Handwriting font: glyph sheet (step 16 review)</h1>', summary, jsec, hsec,
    group('Capitals', caps + ['I'][:0], 'As written in lines 5 and 6 (I from line 9). J is the rebuilt one.'),
    group('Capital I and small dotted i', ['I', 'i'], 'Tall I from line 9; small i with its dot from lines 5 and 6.'),
    group('Lowercase', list("abcdefghjklmnopqrstuvwxyz"), 'The capitals at 78% height, stroke weight compensated.'),
    group('Digits', list("0123456789"), 'Line 7 only.'),
    group('Punctuation from the source', list("!?,.:’()&↓→"), 'Line 7 only.'),
    group('Built from existing strokes', list("-–;“”/+=*%←↑ÅÄÖåäö"), 'Pieces of T and E bars, the tall I, the ’, the : dot, the comma, O rings, the i dot, mirrored arrows.'),
])
open(OUT + '/contact_sheet.html', 'w').write(f'<!doctype html><meta charset="utf-8"><title>Glyph sheet</title><style>{css}</style>{body}')
print('sheet written', len(meta), 'glyph files')
