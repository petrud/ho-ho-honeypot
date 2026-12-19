"""Remove the white background of a raw Santa image: flood fill from the border over near-white pixels, keep a clean
anti-aliased edge and take the white halo out of the edge colours. usage: cutout.py in.png out.png"""
import sys, cv2, numpy as np

def cutout(path, thr=238):
    im = cv2.imread(path); h, w = im.shape[:2]
    bg = (im.min(2) >= thr).astype(np.uint8)
    n, lab = cv2.connectedComponents(bg, connectivity=4)
    edge = (set(lab[0, :]) | set(lab[-1, :]) | set(lab[:, 0]) | set(lab[:, -1])) - {0}
    fg = (~np.isin(lab, list(edge))).astype(np.uint8) * 255
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)      # drop dust, keep the figure (and its gloves etc.)
    keep = [i for i in range(1, n) if st[i, 4] > 4000]
    fg = np.where(np.isin(lab, keep), 255, 0).astype(np.uint8)
    cs, hier = cv2.findContours(fg, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)     # fill pin-holes
    for i, c in enumerate(cs):
        if hier[0][i][3] >= 0 and cv2.contourArea(c) < 400: cv2.drawContours(fg, cs, i, 255, -1)
    core = cv2.erode(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    alpha = cv2.GaussianBlur(core, (0, 0), 1.1)                                # soft 1-2 px edge
    # decontaminate: edge pixels take their colour from the nearest solid pixel (no white fringe)
    solid = cv2.erode(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    src = im.copy(); src[solid == 0] = 0
    ring = (alpha > 0) & (solid == 0)
    dil = cv2.dilate(np.where(solid[..., None] > 0, im, 0), np.ones((9, 9), np.uint8))    # grey-dilate fill outwards
    k = 1
    fill = np.where(solid[..., None] > 0, im, 0).astype(np.float32); wsum = (solid > 0).astype(np.float32)
    for _ in range(6):
        fill = cv2.blur(fill, (5, 5)); wsum = cv2.blur(wsum, (5, 5)); 
        est = fill / np.maximum(wsum[..., None], 1e-4)
        fill = np.where(solid[..., None] > 0, im.astype(np.float32), est * (wsum[..., None] > 1e-3)); wsum = np.maximum(wsum > 1e-3, solid > 0).astype(np.float32)
    out = np.where(solid[..., None] > 0, im, np.clip(fill, 0, 255).astype(np.uint8))
    return np.dstack([out, alpha])

if __name__ == '__main__':
    cv2.imwrite(sys.argv[2], cutout(sys.argv[1]))
