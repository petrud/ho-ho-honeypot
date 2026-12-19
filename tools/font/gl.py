"""Tiny glyph-bitmap toolkit. A glyph is a uint8 mask at 1 pixel = 1 font unit (y up), with the
unit-space position of its top-left corner: x = left edge, top = y of the top row (baseline = 0)."""
import cv2, numpy as np

class Gl:
    def __init__(s, a, x=0.0, top=0.0, **meta):
        s.a = a; s.x = float(x); s.top = float(top); s.meta = dict(meta)
    h = property(lambda s: s.a.shape[0]); w = property(lambda s: s.a.shape[1])
    bottom = property(lambda s: s.top - s.a.shape[0]); right = property(lambda s: s.x + s.a.shape[1])
    def copy(s, **m): return Gl(s.a.copy(), s.x, s.top, **{**s.meta, **m})

def trim(g):
    ys, xs = np.nonzero(g.a)
    if len(xs) == 0: return g
    return Gl(g.a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], g.x + xs.min(), g.top - ys.min(), **g.meta)

def shift(g, dx=0, dy=0): return Gl(g.a, g.x + dx, g.top + dy, **g.meta)

def union(gs, **meta):
    gs = [g for g in gs if g is not None]
    x0 = int(np.floor(min(g.x for g in gs))); x1 = int(np.ceil(max(g.right for g in gs)))
    top = int(np.ceil(max(g.top for g in gs))); bot = int(np.floor(min(g.bottom for g in gs)))
    a = np.zeros((top - bot, x1 - x0), np.uint8)
    for g in gs:
        c, r = int(round(g.x - x0)), int(round(top - g.top))
        sub = a[r:r + g.h, c:c + g.w]; np.maximum(sub, g.a[:sub.shape[0], :sub.shape[1]], out=sub)
    return Gl(a, x0, top, **meta)

def affine(g, M):
    """M: 2x3 affine in unit space (x, y-up) -> new glyph, binarised after resampling"""
    cs = np.array([[g.x, g.top], [g.right, g.top], [g.x, g.bottom], [g.right, g.bottom]])
    pts = (M[:, :2] @ cs.T).T + M[:, 2]
    x0, x1 = np.floor(pts[:, 0].min()) - 2, np.ceil(pts[:, 0].max()) + 2
    y0, y1 = np.floor(pts[:, 1].min()) - 2, np.ceil(pts[:, 1].max()) + 2
    W, H = int(x1 - x0), int(y1 - y0)
    A = np.vstack([M, [0, 0, 1]])
    src2u = np.array([[1, 0, g.x], [0, -1, g.top], [0, 0, 1]], float)       # image px -> unit
    u2dst = np.array([[1, 0, -x0], [0, -1, y1], [0, 0, 1]], float)          # unit -> new image px
    T = (u2dst @ A @ src2u)[:2]
    out = cv2.warpAffine(g.a, T, (W, H), flags=cv2.INTER_CUBIC)
    out = cv2.GaussianBlur(out, (0, 0), 1.2)
    return trim(Gl((out > 127).astype(np.uint8) * 255, x0, y1, **g.meta))

def rot(g, deg, cx, cy):
    c, s_ = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    M = np.array([[c, -s_, cx - c * cx + s_ * cy], [s_, c, cy - s_ * cx - c * cy]])
    return affine(g, M)

def scale(g, k, cx=None, cy=None):
    cx = (g.x + g.right) / 2 if cx is None else cx; cy = (g.top + g.bottom) / 2 if cy is None else cy
    return affine(g, np.array([[k, 0, cx * (1 - k)], [0, k, cy * (1 - k)]]))

def mirror_x(g, cx=None):
    cx = (g.x + g.right) / 2 if cx is None else cx
    return affine(g, np.array([[-1, 0, 2 * cx], [0, 1, 0.]]))

def mirror_y(g, cy=None):
    cy = (g.top + g.bottom) / 2 if cy is None else cy
    return affine(g, np.array([[1, 0, 0.], [0, -1, 2 * cy]]))

def pad(a, p): return cv2.copyMakeBorder(a, p, p, p, p, cv2.BORDER_CONSTANT, value=0)

def dilate(g, r):
    """thicken strokes by r units each side"""
    if r < 0.5: return g
    p = int(r) + 3
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(round(r)) + 1,) * 2)
    return trim(Gl(cv2.dilate(pad(g.a, p), k), g.x - p, g.top + p, **g.meta))

def opening(g, r, window=None):
    """round convex corners/ends by morphological opening (radius r); optional window (x0,y0,x1,y1) in units"""
    p = int(r) + 3
    a = pad(g.a, p); k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(r) + 1,) * 2)
    o = cv2.morphologyEx(a, cv2.MORPH_OPEN, k)
    if window:
        wx0, wy0, wx1, wy1 = window
        m = np.zeros_like(a)
        c0, c1 = int(wx0 - (g.x - p)), int(wx1 - (g.x - p)); r0, r1 = int((g.top + p) - wy1), int((g.top + p) - wy0)
        m[max(r0, 0):max(r1, 0), max(c0, 0):max(c1, 0)] = 255
        o = np.where(m > 0, o, a)
    return trim(Gl(o, g.x - p, g.top + p, **g.meta))

def smooth(g, sigma=2.0, level=127):
    p = int(sigma * 3) + 2
    a = cv2.GaussianBlur(pad(g.a, p), (0, 0), sigma)
    return trim(Gl((a > level).astype(np.uint8) * 255, g.x - p, g.top + p, **g.meta))

def closing(g, r):
    p = int(r) + 3; k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(r) + 1,) * 2)
    return trim(Gl(cv2.morphologyEx(pad(g.a, p), cv2.MORPH_CLOSE, k), g.x - p, g.top + p, **g.meta))

def components(a, min_area=1):
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0).astype(np.uint8), connectivity=8)
    return n, lab, st

def skel_len(a):
    k = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3)); img = (a > 0).astype(np.uint8); sk = np.zeros_like(img)
    while img.any():
        er = cv2.erode(img, k); sk |= img & ~cv2.dilate(er, k); img = er
    return int(sk.sum())

def stroke_width(g): return float((g.a > 0).sum()) / max(skel_len(g.a), 1)
