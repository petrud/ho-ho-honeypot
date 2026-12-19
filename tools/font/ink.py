"""Red-marker ink isolation with a stroke-width-matched threshold.

score = how red a pixel is (grey pencil and paper score ~0). The source's own stroke width is measured
from the soft score (sub-pixel coverage), then the binary threshold of the 4x upscaled result is searched
until its mean stroke width matches the source within 10%."""
import sys, json, cv2, numpy as np
SCALE = 4
SMOOTH = 3.0          # gaussian sigma at 4x (= 0.75 source px): removes pixel jaggies, keeps marker wobble
TEXT_Y0 = 285         # source rows (px) below this hold the lettering we use (box note above is ignored)

def red_score(path):
    bgr = cv2.imread(path).astype(np.float32) / 255
    b, g, r = bgr[..., 0], bgr[..., 1], bgr[..., 2]
    return np.clip((r - np.maximum(g, b)) / (r + 0.2), 0, 1)   # ratio: stays red where grey pencil darkens the ink

def upscale(score, scale=SCALE, sigma=SMOOTH):
    up = cv2.resize(score, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    return cv2.GaussianBlur(up, (0, 0), sigma)

def skeleton_length(mask):
    """morphological skeleton pixel count (Lantuejoul); ~ centre-line length in px"""
    k = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    img = mask.copy(); skel = np.zeros_like(mask)
    while img.any():
        er = cv2.erode(img, k)
        skel |= img & ~cv2.dilate(er, k)
        img = er
    return int(np.count_nonzero(skel))

def calibrate(path, log=print):
    sc = red_score(path)
    reg = sc[TEXT_Y0:]
    ink = reg[reg > 0.3]
    core = float(np.percentile(ink, 95))                    # fully inked level
    ref_area = float(np.clip(reg / core, 0, 1).sum())       # sub-pixel ink area in source px
    up = upscale(sc)[TEXT_Y0 * SCALE:]
    lo, hi = 0.10, 0.80
    best = None
    for _ in range(14):                                       # bisect: higher threshold -> thinner ink
        thr = (lo + hi) / 2
        m = (up > thr).astype(np.uint8)
        area = m.sum() / SCALE ** 2
        if area > ref_area: lo = thr
        else: hi = thr
        best = (thr, m, area)
    thr, m, area = best
    half = 0.5 * core                                         # prefer the principled half-max edge if it is within 10%
    mh = (up > half).astype(np.uint8); ah = mh.sum() / SCALE ** 2
    if abs(ah / ref_area - 1) < 0.10: thr, m, area = half, mh, ah
    L = skeleton_length(m) / SCALE                            # centre-line length in source px
    w_src, w_res = ref_area / L, area / L
    log(f"ink core level {core:.2f}; threshold {thr:.3f}; mean stroke width source {w_src:.2f} px, result {w_res:.2f} px "
        f"(difference {100 * (w_res / w_src - 1):+.1f}%)")
    return thr, dict(core=core, thr=thr, w_src=w_src, w_res=w_res)

def ink_mask(path, thr):
    return (upscale(red_score(path)) > thr).astype(np.uint8) * 255

if __name__ == "__main__":
    calibrate(sys.argv[1])
