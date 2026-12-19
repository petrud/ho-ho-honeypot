"""Shared helpers for the art pipeline (Pillow, NumPy, OpenCV; all open source).
Raw art is read from assets/raw/art and never edited. Lossless PNGs go to assets/processed/art, the game gets WebP copies."""
import os, json
import numpy as np, cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = ROOT + '/assets/raw/art'
PROC = ROOT + '/assets/processed/art'
GAME = ROOT + '/src/site/game/art'
for d in (PROC, GAME): os.makedirs(d, exist_ok=True)

def load(name):
    p = f'{RAW}/{name}'
    return np.asarray(Image.open(p).convert('RGB'))

def save(name, arr, webp_q=88, game=True, lossless=False):
    """arr: uint8 HxWx3 or HxWx4. Writes PNG (processed) and WebP (game); returns file sizes in KB."""
    im = Image.fromarray(arr)
    im.save(f'{PROC}/{name}.png', optimize=True)
    sizes = [os.path.getsize(f'{PROC}/{name}.png') // 1024]
    if game:
        im.save(f'{GAME}/{name}.webp', quality=webp_q, method=6, lossless=lossless)
        sizes.append(os.path.getsize(f'{GAME}/{name}.webp') // 1024)
    return sizes

def flatten_light(rgb, sigma_frac=0.05, paper_pct=92, ink_floor=None):
    """Flatten the photo lighting of a pencil drawing: divide by a heavy blur of its own paper tone, then put the paper at pure white.
    Returns float32 greyscale 0..255 (graphite keeps its texture)."""
    g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32)
    s = max(8, g.shape[1] * sigma_frac)
    # estimate the paper tone: heavy blur of the image with the ink pushed out (grey closing keeps the paper, drops dark lines)
    k = int(max(15, g.shape[1] * 0.012)) | 1
    paper = cv2.morphologyEx(g, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    paper = cv2.GaussianBlur(paper, (0, 0), s)
    out = g / np.maximum(paper, 1) * 255.0
    return np.clip(out, 0, 255)

def levels(g, lo=0.0, hi=255.0, gamma=1.0):
    x = np.clip((g - lo) / (hi - lo), 0, 1) ** gamma
    return x * 255

def seamless_v(img, frac=0.15):
    """Make an image tile vertically: cross-fade its first rows with the rows after the cut (the tile gets shorter by `frac`)."""
    h = img.shape[0]; b = int(h * frac); out = img[:h - b].astype(np.float32).copy()
    a = np.linspace(0, 1, b, dtype=np.float32).reshape(-1, *([1] * (img.ndim - 1)))
    out[:b] = (1 - a) * img[h - b:h].astype(np.float32) + a * img[:b].astype(np.float32)
    return out

def seamless_h(img, frac=0.15):
    return np.swapaxes(seamless_v(np.swapaxes(img, 0, 1), frac), 0, 1)

def warp_tile(img, seed, amp, scale=0.06, wrap_v=True):
    """Slightly warped copy of a tile (the hand re-drawing the lines): smooth random displacement, periodic vertically."""
    rng = np.random.default_rng(seed); h, w = img.shape[:2]
    def field():
        n = rng.standard_normal((h * 3, w)).astype(np.float32)
        n = cv2.GaussianBlur(n, (0, 0), max(h, w) * scale)
        n = n[h:2 * h]; return n / (np.abs(n).max() + 1e-6)
    dx, dy = field() * amp, field() * amp
    big = np.concatenate([img, img, img], 0) if wrap_v else img
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    off = h if wrap_v else 0
    return cv2.remap(big, xx + dx, yy + dy + off, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

def resize_w(img, w, interp=cv2.INTER_AREA):
    h = int(round(img.shape[0] * w / img.shape[1])); return cv2.resize(img, (w, h), interpolation=interp)
