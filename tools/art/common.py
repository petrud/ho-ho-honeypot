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


def periodic(img, axis=0, frac=0.2, min_keep=0.6):
    """Make a 2D float image tile exactly along `axis` (0 = top/bottom, 1 = left/right). No cross-fade ghosting:
    1) find the repeat length P (the shift where the image best matches itself, so brick courses line up),
    2) in the overlap, join the continuation of the tile end to the tile start along the minimum-error path,
    3) the tile is the first P rows. Row P-1 is followed by the (cut) row P, which is the start of the tile: exact by construction."""
    x = img if axis == 0 else img.T
    x = x.astype(np.float32); h, w = x.shape; b = max(8, int(h * frac))
    lo = cv2.GaussianBlur(x, (0, 0), 2.0)
    best, P = 1e18, None
    for q in range(int(h * min_keep), h - b + 1):
        e = float(np.mean((lo[q:q + b] - lo[:b]) ** 2))
        if e < best: best, P = e, q
    # split into smooth tone and fine pencil detail. Tone is cross-faded over the overlap (smooth, so no ghosting and no tone step);
    # detail is joined along the minimum-error path (lines stay sharp). Both start and end exactly on the neighbouring rows.
    tone = cv2.GaussianBlur(x, (0, 0), 14.0, borderType=cv2.BORDER_REFLECT); det = x - tone
    dA, dB = det[P:P + b], det[:b]
    E = cv2.GaussianBlur((dA - dB) ** 2, (0, 0), 1.5)
    E[:3] = 1e9; E[-3:] = 1e9                                  # the path stays inside the overlap, so the first row is the continuation of the last one: exact
    mid = b // 2; keep0 = E[mid, 0], E[mid, -1]; E[:, 0] = 1e9; E[:, -1] = 1e9; E[mid, 0], E[mid, -1] = keep0   # both ends of the path start at the same height, so the cut also wraps at the corner of the 3x3
    cost = np.full((b, w), 1e18, np.float32); cost[:, 0] = E[:, 0]; back = np.zeros((b, w), np.int16)
    for c in range(1, w):                                      # minimum-error path, one row per column, moving at most 1 row per step
        prev = cost[:, c - 1]; cand = np.stack([np.r_[1e18, prev[:-1]], prev, np.r_[prev[1:], 1e18]])
        k = cand.argmin(0); cost[:, c] = E[:, c] + cand[k, np.arange(b)]; back[:, c] = k - 1
    path = np.zeros(w, int); path[-1] = int(cost[:, -1].argmin())
    for c in range(w - 1, 0, -1): path[c - 1] = path[c] + back[path[c], c]
    rows = np.arange(b)[:, None]
    m = cv2.GaussianBlur((rows < path[None, :]).astype(np.float32), (0, 0), 7.0)   # above the path: A, below: B (soft join)
    m[0] = 1; m[-1] = 0
    ramp = np.linspace(0, 1, b, dtype=np.float32)[:, None]                          # tone: 100% A at the top row, 100% B at the last
    out = tone[:P].copy() + det[:P]
    out[:b] = ((1 - ramp) * tone[P:P + b] + ramp * tone[:b]) + (m * dA + (1 - m) * dB)
    return out if axis == 0 else out.T.copy()

def seamless_h(img, frac=0.15):
    return np.swapaxes(seamless_v(np.swapaxes(img, 0, 1), frac), 0, 1)

def warp_tile(img, seed, amp, scale=0.06, wrap_v=True):
    """Slightly warped copy of a tile (the hand re-drawing the lines): smooth random displacement that is periodic in both axes,
    and the image is read with wrap-around, so the copy tiles exactly if the original does."""
    rng = np.random.default_rng(seed); h, w = img.shape[:2]
    def field():
        n = np.tile(rng.standard_normal((h, w)).astype(np.float32), (3, 3))        # the same noise repeated, so the blurred field repeats too
        n = cv2.GaussianBlur(n, (0, 0), max(h, w) * scale)
        n = n[h:2 * h, w:2 * w]; return n / (np.abs(n).max() + 1e-6)
    dx, dy = field() * amp, field() * amp
    big = np.tile(img, (3, 3) if img.ndim == 2 else (3, 3, 1))
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return cv2.remap(big, xx + dx + w, yy + dy + h, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

def resize_wrap(img, w, h):
    """Resize a tile that tiles exactly, so that the result still tiles exactly: resize its 3x3 tiling and keep the middle tile."""
    big = cv2.resize(np.tile(img, (3, 3)), (3 * w, 3 * h), interpolation=cv2.INTER_AREA)
    return big[h:2 * h, w:2 * w]

def resize_w(img, w, interp=cv2.INTER_AREA):
    h = int(round(img.shape[0] * w / img.shape[1])); return cv2.resize(img, (w, h), interpolation=interp)
