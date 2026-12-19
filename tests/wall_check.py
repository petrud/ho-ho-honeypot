"""Side walls: 40% less grey than the first version (mean grey ink 74.0 -> about 44), and still darker than the back wall.
Measured on the shipped WebP files and on a rendered screenshot. usage: python3 tests/wall_check.py"""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ink = lambda im: float((255 - np.asarray(im.convert('L'), float)).mean())
A = ROOT + '/src/site/game/art/'
side, back = ink(Image.open(A + 'side_1.webp')), ink(Image.open(A + 'back_1.webp'))
FIRST = 74.0
bad = 0
def check(name, cond, info):
    global bad; bad += not cond; print('PASS' if cond else 'FAIL', name, info)
check('side wall file has about 40% less grey than the first version', 0.55 <= side / FIRST <= 0.65, f'{side:.1f} vs {FIRST} ({side / FIRST:.0%} remains)')
check('side wall file is still darker than the back wall file', side > 1.5 * back, f'side {side:.1f}, back {back:.1f}')
d = tempfile.mkdtemp(); subprocess.run([sys.executable, ROOT + '/tests/shots.py', d, 'mid', '--size', '1100x900'], capture_output=True)
im = Image.open(d + '/mid_1100x900.png'); w, h = im.size
l = ink(im.crop((20, 60, 250, h - 60))); b = ink(im.crop((300, 60, 800, h - 60)))
check('rendered: side wall region reads darker than the back wall region', l > 1.3 * b, f'side {l:.1f}, back {b:.1f}')
sys.exit(1 if bad else 0)
