"""Checks that the wall tiles tile exactly: tiles each one 3x3 and compares the join (last row/column -> first) with every other neighbouring
row/column pair inside the tile. The join must look like any other neighbouring pair (z-score under 3). Also saves a 3x3 contact image for the eye.
usage: python3 tools/art/check_tiles.py   (exit code 1 on a visible seam)"""
import sys
from common import *
bad = 0; crops = []
for n in ('back_1', 'back_2', 'back_3', 'side_1', 'side_2', 'side_3'):
    g = np.asarray(Image.open(f'{PROC}/{n}.png').convert('L'), np.float32); t = np.tile(g, (3, 3)); h, w = g.shape
    res = []
    for axis in (0, 1):
        x = t if axis == 0 else t.T; hh = h if axis == 0 else w
        d = np.abs(np.diff(x, axis=0)).mean(1)                 # difference between each neighbouring pair of rows, across the 3x3 tiling
        seams = [hh - 1, 2 * hh - 1]; inner = np.delete(d, [hh - 1, 2 * hh - 1])
        z = max((d[i] - inner.mean()) / inner.std() for i in seams); res.append((round(float(d[seams[0]]), 1), round(float(inner.mean()), 1), round(float(z), 2)))
        bad += z > 3
    print(f'{n}: {w}x{h}  top-bottom join {res[0][0]} vs usual {res[0][1]} (z {res[0][2]}) | left-right join {res[1][0]} vs usual {res[1][1]} (z {res[1][2]})')
    crops.append(t[h - 150:h + 150, w - 250:w + 250])
Image.fromarray(np.vstack([np.hstack(crops[:3]), np.hstack(crops[3:])]).astype(np.uint8)).save(PROC + '/_tiles_3x3_joins.png')
print('SEAM FOUND' if bad else 'all joins look like any other neighbouring pair')
sys.exit(1 if bad else 0)
