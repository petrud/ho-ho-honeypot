"""Checks that both drawn versions of every glyph share advance width, cap height and baseline.
usage: python3 tests/font_twin_check.py [fonts dir]   (exit 1 on failure)"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
D = sys.argv[1] if len(sys.argv) > 1 else 'assets/processed/fonts'
TOL = 3          # units out of 700 (0.4%): tracing rounding only
bad = 0; n = 0
fonts = {k: TTFont(f'{D}/chimney-hand{k}.otf') for k in ('', '-b')}
def info(f, name):
    gs = f.getGlyphSet(); bp = BoundsPen(gs); gs[name].draw(bp)
    return f['hmtx'][name][0], bp.bounds
for k, f in fonts.items():
    for name in f.getGlyphOrder():
        if not name.startswith('uni') or name.endswith('.alt'): continue
        a, ba = info(f, name); b, bb = info(f, name + '.alt'); n += 1
        if a != b or abs(ba[1]-bb[1]) > TOL or abs(ba[3]-bb[3]) > TOL:
            bad += 1; print('MISMATCH', k or 'A', name, 'adv', a, b, 'yMin', ba[1], bb[1], 'yMax', ba[3], bb[3])
# font B must be font A with the versions swapped: same advances everywhere
A, B = fonts[""], fonts["-b"]
for name in A.getGlyphOrder():
    if name.startswith('uni') and A['hmtx'][name][0] != B['hmtx'][name][0]: bad += 1; print('A/B advance differs', name)
print(f'{n} glyph pairs checked, {bad} problems')
sys.exit(1 if bad else 0)
