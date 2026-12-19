"""Mean displacement (Farneback optical flow, px at the shipped size) between the three wall versions. usage: python3 tests/warp_check.py"""
import os, cv2, numpy as np
from PIL import Image
A = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/src/site/game/art/'
def flow(a, b):
    g = lambda n: np.asarray(Image.open(A + n).convert('L'))
    f = cv2.calcOpticalFlowFarneback(g(a), g(b), None, 0.5, 4, 41, 4, 7, 1.5, 0); return float(np.hypot(f[..., 0], f[..., 1]).mean())
for w in ('back', 'side'): print(w, 'mean displacement 1->2 %.2f px, 1->3 %.2f px' % (flow(f'{w}_1.webp', f'{w}_2.webp'), flow(f'{w}_1.webp', f'{w}_3.webp')))
