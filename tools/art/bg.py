"""Backgrounds: paper, back wall (3 warped copies), side wall (3 warped copies), chimney top, hearth.
Pencil layers: paper goes to pure white and the graphite keeps its texture; the game draws them with multiply."""
from common import *

def grey_rgb(g): g = np.clip(g, 0, 255).astype(np.uint8); return np.stack([g, g, g], -1)
def crop(img, f):
    h, w = img.shape[:2]; return img[int(h * f):h - int(h * f), int(w * f):w - int(w * f)]
sizes = {}

# paper: keep the real grain; make it a seamless 1024 tile
p = load('bg_paper.png').astype(np.float32)
p = resize_w(p, 1024)
p = seamless_h(seamless_v(p, 0.2), 0.2)
sizes['paper'] = save('paper', np.clip(p, 0, 255).astype(np.uint8), webp_q=80)

# back wall: light and sparse. One big drawing the width of the chimney, flattened, vertically seamless, three warped copies for the boil
def wall(name, src, out_w, lo, hi, gamma, amp, crop_f=0.03, flat_sigma=0.06, ink_keep=None, lift=0):
    g = flatten_light(crop(load(src), crop_f), sigma_frac=flat_sigma)
    g = levels(g, lo, hi, gamma)
    # exact in both directions (a plain 3x3 tiling shows no seam). The repeat is a bit smaller than the picture, so the picture is first
    # made that much bigger: bricks keep their size, and the final resize wraps around so it stays exact.
    g0 = g; r = periodic(periodic(resize_w(g0, out_w), 0), 1).shape[1] / out_w
    g = periodic(periodic(resize_w(g0, int(round(out_w / r))), 0), 1)
    g = resize_wrap(g, out_w, int(round(g.shape[0] * out_w / g.shape[1])))
    if ink_keep:      # lift the levels so that only `ink_keep` of the grey remains (paper shows between the bricks); `lift` first clears the faint grey
        ink = 255 - g; before = ink.mean(); ink = np.maximum(ink - lift, 0); ink *= ink_keep * before / ink.mean(); g = 255 - np.clip(ink, 0, 255)
        print(name, 'mean grey ink', round(float(before), 1), '->', round(float((255 - g).mean()), 1))
    for i in range(3):
        w = g if i == 0 else warp_tile(g, seed=11 * i + len(name), amp=amp)
        sizes[f'{name}_{i + 1}'] = save(f'{name}_{i + 1}', grey_rgb(w), webp_q=78)
    return g.shape
print('back', wall('back', 'bg_back_v1.png', 1120, 70, 238, 1.0, 1.6))   # warp strength halved (was 3.2)
print('side', wall('side', 'bg_side_v1.png', 1200, 25, 232, 1.0, 1.75, flat_sigma=0.09, ink_keep=0.60, lift=14))   # 40% less grey than before

# chimney top and hearth: one drawing each, flattened
def single(name, src, out_w, lo, hi, gamma=1.0):
    g = levels(flatten_light(load(src), sigma_frac=0.08), lo, hi, gamma); g = resize_w(g, out_w)
    sizes[name] = save(name, grey_rgb(g), webp_q=80); return g.shape
print('top', single('top', 'bg_top.png', 1200, 60, 238))
print('hearth', single('hearth', 'bg_hearth.jpeg', 1600, 45, 238))
print({k: v for k, v in sizes.items()}, 'KB (png, webp)')
