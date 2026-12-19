"""Cut assets/raw/santa_rig_front.png into puppet parts.
 - background removed first (cutout.py), the raw file is never edited
 - every limb part is straightened so its axis points down (proximal joint at the top), pivot = proximal joint
 - neighbouring parts overlap by ~15% of their length (real pixels, edges feathered) so nothing gaps when they swing
 - the area hidden by the beard is inpainted on the torso so the head can tilt
usage: cut.py  (writes assets/processed/santa/parts/*.png, assets/manifest.json section, preview sheet)"""
import os, sys, json, math
import cv2, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cutout import cutout

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = ROOT + '/assets/raw/santa_rig_front.png'
OUT = ROOT + '/assets/processed/santa'
OUT_SCALE = 0.5                 # stored parts are half the size of the raw rig (~1000 px tall figure: sharp on 2x screens)
OVERLAP = 0.15
XC = 864.0                      # body centre line in the rig

rgba = cutout(RAW)

def clean_edges(rgba, erode_r=3, band=6):
    """Remove the cream/white fringe left by the original background: the alpha mask is eroded by `erode_r` raw px (1.5 px in the stored parts),
    softened by 1 px, and every colour closer than `band` raw px to the old edge is replaced by a continuation of the interior colours."""
    A = rgba[..., 3]; bgr = rgba[..., :3].astype(np.float32)
    disc = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    hard = (A > 128).astype(np.uint8)
    core = cv2.erode(hard, disc(erode_r))
    alpha = cv2.GaussianBlur(core.astype(np.float32) * 255, (0, 0), 1.0)
    trusted = cv2.erode(hard, disc(band)).astype(np.float32)
    out = bgr.copy(); filled = trusted > 0
    for sg in (3, 6, 12, 24):
        num = cv2.GaussianBlur(bgr * trusted[..., None], (0, 0), sg); den = cv2.GaussianBlur(trusted, (0, 0), sg)
        est = num / np.maximum(den[..., None], 1e-4); take = ~filled & (den > 0.05)
        out[take] = est[take]; filled |= take
    return np.dstack([np.clip(out, 0, 255), alpha]).astype(np.uint8)

rgba = clean_edges(rgba)
A = rgba[..., 3]; BGR = rgba[..., :3]
H, W = A.shape
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
hsv = cv2.cvtColor(BGR, cv2.COLOR_BGR2HSV)
sat, val = hsv[..., 1].astype(np.float32) / 255, hsv[..., 2].astype(np.float32) / 255
solid = A > 8

def mirror_pt(p): return (2 * XC - p[0], p[1])

# ---- landmarks in the rig (px). left = viewer's left. right side mirrored around the centre line
LM = dict(
    neck=(864, 640),                                    # head pivot (under the beard)
    shoulder_L=(612, 628), cuff_L=(283, 464),
    seam_top_L=(640, 520), seam_bot_L=(592, 740),       # visible shoulder seam
    hip_L=(702, 1330), knee_L=(634, 1610), ankle_L=(572, 2010),
)
for k in [k for k in LM if k.endswith('_L')]: LM[k[:-2] + '_R'] = mirror_pt(LM[k])

# ---------- region masks ----------
# head: hat, pom-pom, face and beard. Beard = low-saturation pixels hanging over the chest above the placket
head = solid & (yy < 536) & (xx > 560) & (xx < 1170)
beard = solid & (sat < 0.30) & (val > 0.55) & (yy >= 536) & (xx > 610) & (xx < 1120) & ((yy < 728) | ((yy < 752) & (np.abs(xx - XC) < 75 * (1 - (yy - 728) / 24.0))))
head |= beard
head_raw = head.copy()
n, lab, st, _ = cv2.connectedComponentsWithStats(head.astype(np.uint8), connectivity=8)
head = lab == (1 + int(np.argmax(st[1:, 4])))
head = cv2.morphologyEx(head.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)) > 0
head &= solid | (cv2.dilate(solid.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0)
head = cv2.morphologyEx(head.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))) > 0     # drops the sleeve-top fringe at the sides
n, lab, st, _ = cv2.connectedComponentsWithStats(head.astype(np.uint8), connectivity=8)
head = lab == (1 + int(np.argmax(st[1:, 4])))
head_excl = cv2.dilate(head_raw.astype(np.uint8), np.ones((11, 11), np.uint8)) > 0     # nothing else takes pixels around the head

def side_arm(sd):
    """arm region on one side: everything beyond the shoulder seam line, above the armpit, not the head"""
    top = LM['seam_top_' + sd]; bot = LM['seam_bot_' + sd]
    sgn = -1 if sd == 'L' else 1
    dx, dy = bot[0] - top[0], bot[1] - top[1]
    # signed distance to the seam line, positive on the arm side
    side = sgn * ((xx - top[0]) * dy - (yy - top[1]) * dx) / math.hypot(dx, dy)
    side = -side if sd == 'L' else -side
    return side

def limb_axis(a, b):
    d = np.array(b, float) - np.array(a, float); return d / np.linalg.norm(d)

def tcoord(p0, d, ox=None):
    return (xx - p0[0]) * d[0] + (yy - p0[1]) * d[1]

arms = {}; legs = {}
parts_src = {}           # name -> dict(mask(bool full), pivot, dir, ramp: (mask of feathered cut sides))

for sd in 'LR':
    sg = -1 if sd == 'L' else 1                       # outward direction on x
    S = np.array(LM['shoulder_' + sd], float); C = np.array(LM['cuff_' + sd], float)
    d_arm = limb_axis(S, C)                            # shoulder -> hand direction (screen px)
    # refine the axis with the sleeve pixels (principal axis of the sleeve between seam and cuff)
    t = tcoord(S, d_arm)
    lat = (xx - S[0]) * (-d_arm[1]) + (yy - S[1]) * d_arm[0]
    sleeve = solid & ~head_excl & (t > 40) & (t < 330) & (np.abs(lat) < 150)
    ys_, xs_ = np.nonzero(sleeve)
    # seam test: the arm region is on the outer side of the seam line (+ the pixels past it up to the overlap)
    top = np.array(LM['seam_top_' + sd], float); bot = np.array(LM['seam_bot_' + sd], float)
    sd_vec = bot - top; nrm = np.array([sd_vec[1], -sd_vec[0]]) / np.linalg.norm(sd_vec)
    if (nrm[0] * sg) < 0: nrm = -nrm                    # make the normal point outward (away from the body)
    dist_seam = (xx - top[0]) * nrm[0] + (yy - top[1]) * nrm[1]          # >0 on the arm side
    arm_all = solid & ~head_excl & (dist_seam > 0) & (yy < 800)
    L_total = np.linalg.norm(C - S)
    elbow_t = 0.52 * L_total                            # from the shoulder pivot towards the hand, elbow roughly mid sleeve
    t = tcoord(S, d_arm)
    # upper arm: shoulder .. elbow ; forearm: elbow .. fingertips
    parts_src['upper_arm_' + sd] = dict(mask=arm_all & (t < elbow_t + 1), pivot=S, d=d_arm, prox_cut=-OVERLAP, cut_ref=('t', 0.0))
    parts_src['forearm_' + sd] = dict(mask=arm_all & (t >= elbow_t - 1), pivot=S + d_arm * elbow_t, d=d_arm)
    arms[sd] = dict(S=S, d=d_arm, elbow_t=elbow_t, arm_all=arm_all, dist_seam=dist_seam)

# ---- jacket hem / legs
fur = solid & (sat < 0.28) & (val > 0.62) & (yy > 1150) & (yy < 1430) & (xx > 480) & (xx < 1250)
bound = np.full(W, np.nan, np.float32)
for x in range(W):
    ys = np.nonzero(fur[:, x])[0]
    if len(ys): bound[x] = ys.max() + 3
ok = ~np.isnan(bound); fx0, fx1 = np.nonzero(ok)[0].min(), np.nonzero(ok)[0].max()
bound = np.interp(np.arange(W), np.nonzero(ok)[0], bound[ok]).astype(np.float32); 
below_hem = yy > (bound[None, :].repeat(H, 0) + 18)                                   # a few px under the fur edge: no white fringe on the legs
fur_like = (sat < 0.34) & (val > 0.58)
fur_near = cv2.dilate(fur.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))) > 0
outside_fur = ((xx < fx0) | (xx > fx1)) & (yy < 1500)           # jacket skirt beside the hem, not a leg
pelvis_zone = solid & below_hem & (yy > 1250) & ~(fur_like & fur_near) & ~outside_fur & (yy < 1395)    # pants between the hem and the crotch: part of the hips (torso)
leg_zone = solid & below_hem & (yy >= 1395) & ~(fur_like & fur_near)
leg_zone = cv2.morphologyEx(leg_zone.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))) > 0   # no thin spikes
nL, labL, stL, _ = cv2.connectedComponentsWithStats(leg_zone.astype(np.uint8), connectivity=8)
leg_zone = np.isin(labL, [i for i in range(1, nL) if stL[i, 4] > 20000])

for sd in 'LR':
    hip = np.array(LM['hip_' + sd], float); knee = np.array(LM['knee_' + sd], float); ank = np.array(LM['ankle_' + sd], float)
    sgn = -1 if sd == 'L' else 1
    side = (xx < XC) if sd == 'L' else (xx >= XC)
    d_th = limb_axis(hip, knee); d_sh = limb_axis(knee, ank)
    d_mid = limb_axis(hip, ank)
    tk = (xx - knee[0]) * d_mid[0] + (yy - knee[1]) * d_mid[1]               # <0 above the knee line
    leg = leg_zone & side
    parts_src['thigh_' + sd] = dict(mask=leg & (tk < 1), pivot=hip, d=d_th)
    parts_src['shin_' + sd] = dict(mask=leg & (tk >= -1), pivot=knee, d=d_sh)

# ---- torso = whatever is left, plus the inpainted area under the beard
taken = np.zeros((H, W), bool)
for k, p in parts_src.items(): taken |= p['mask']
torso = solid & ~head_excl & ~taken
torso = cv2.morphologyEx(torso.astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
n, lab, st, _ = cv2.connectedComponentsWithStats(torso.astype(np.uint8), connectivity=8)
torso = lab == (1 + int(np.argmax(st[1:, 4])))
torso_sil = torso | (head & (yy > 520))                  # silhouette behind the beard
torso_sil = cv2.morphologyEx(torso_sil.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8)) > 0
hole = torso_sil & ~torso
img_t = BGR.copy()
small = cv2.resize(img_t, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
hm = cv2.resize((cv2.dilate(hole.astype(np.uint8), np.ones((7, 7), np.uint8)) * 255), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_NEAREST)
fill = cv2.inpaint(small, hm, 9, cv2.INPAINT_TELEA)
fill = cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC)
torso_img = np.where((hole | (cv2.dilate(hole.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0))[..., None], fill, BGR)
parts_src['torso'] = dict(mask=torso_sil, pivot=np.array([XC, 600.0]), d=np.array([0.0, 1.0]), img=torso_img)
parts_src['head'] = dict(mask=head, pivot=np.array(LM['neck'], float), d=np.array([0.0, -1.0]))

# ---------- overlaps ----------
def smooth01(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)

def band(strict, tmap, t_cut, ov, toward):
    """real pixels of a neighbour within `ov` px of the cut line, fading out towards the far end (feathered edge)"""
    s_ = (tmap - t_cut) * toward                         # 0 at the cut, grows into the neighbour
    ramp = 1 - smooth01((s_ - 0.30 * ov) / (0.70 * ov))
    return np.where(strict & (s_ >= -1) & (s_ <= ov), ramp, 0).astype(np.float32)

alpha_of = {k: (np.where(p['mask'], A, 0).astype(np.float32)) for k, p in parts_src.items()}
tip = np.clip((752 - yy) / 52.0, 0, 1); tip = np.where(yy > 700, tip, 1.0)          # beard tip fades into the (inpainted) chest below it
alpha_of['head'] *= tip.astype(np.float32)
extrude = {}
for sd in 'LR':
    ar = arms[sd]; S = ar['S']; d = ar['d']; et = ar['elbow_t']; t = tcoord(S, d)
    up, fo = parts_src['upper_arm_' + sd]['mask'], parts_src['forearm_' + sd]['mask']
    Lu = et; Lf = float(t[fo].max() - et)
    alpha_of['upper_arm_' + sd] += A * band(fo, t, et, OVERLAP * Lf, +1)          # upper arm reaches into the forearm
    alpha_of['forearm_' + sd] += A * band(up, t, et, OVERLAP * Lu, -1)            # forearm reaches back over the elbow
    extrude['upper_arm_' + sd] = OVERLAP * Lu * 1.2                               # shoulder end: sleeve continued under the torso
    hip = np.array(LM['hip_' + sd], float); knee = np.array(LM['knee_' + sd], float); ank = np.array(LM['ankle_' + sd], float)
    dm = limb_axis(hip, ank); tk = (xx - knee[0]) * dm[0] + (yy - knee[1]) * dm[1]
    th, sh = parts_src['thigh_' + sd]['mask'], parts_src['shin_' + sd]['mask']
    Lt = float(np.linalg.norm(knee - hip)); Ls = float(((xx - knee[0]) * dm[0] + (yy - knee[1]) * dm[1])[sh].max())
    alpha_of['thigh_' + sd] += A * band(sh, tk, 0.0, OVERLAP * Ls, +1)
    alpha_of['shin_' + sd] += A * band(th, tk, 0.0, OVERLAP * Lt, -1)
    extrude['thigh_' + sd] = OVERLAP * Lt * 1.6                                   # hip end: pants continued up under the jacket hem

# ---------- extraction into straightened part images ----------
os.makedirs(OUT + '/parts', exist_ok=True)

def extract(name, p):
    d = np.array(p['d'], float); P = np.array(p['pivot'], float)
    img = p.get('img', BGR); alpha = np.clip(alpha_of[name], 0, 255)
    dd = np.array([0.0, 1.0]) if name == 'head' else d          # head is stored upright (pivot at the neck), limbs with the axis pointing down
    nn = np.array([dd[1], -dd[0]])
    ys_, xs_ = np.nonzero(alpha > 4)
    u = (xs_ - P[0]) * nn[0] + (ys_ - P[1]) * nn[1]; v = (xs_ - P[0]) * dd[0] + (ys_ - P[1]) * dd[1]
    ext = extrude.get(name, 0.0); pad = 6; s = OUT_SCALE
    u0, u1, v0, v1 = u.min() - pad, u.max() + pad, v.min() - pad - ext, v.max() + pad
    w_, h_ = int(math.ceil((u1 - u0) * s)), int(math.ceil((v1 - v0) * s))
    M = np.array([[nn[0] * s, nn[1] * s, (-P[0] * nn[0] - P[1] * nn[1] - u0) * s],
                  [dd[0] * s, dd[1] * s, (-P[0] * dd[0] - P[1] * dd[1] - v0) * s]])
    # premultiplied warp keeps clean edges (no halo from the neighbouring parts)
    pm = (img.astype(np.float32) * (alpha[..., None] / 255.0))
    pm = cv2.warpAffine(pm, M, (w_, h_), flags=cv2.INTER_AREA)
    a = cv2.warpAffine(alpha, M, (w_, h_), flags=cv2.INTER_AREA)
    rgb = np.where(a[..., None] > 1, pm / np.maximum(a[..., None] / 255.0, 1e-3), 0)
    if ext:                                                           # extend the hidden proximal end: a smooth continuation of the limb
        E = int(ext * s); zone = np.zeros((h_, w_), np.uint8)
        for c in range(w_):
            col = np.nonzero(a[:, c] > 128)[0]
            if len(col) == 0: continue
            r = col[0]
            for k in range(1, E + 1):
                rr = r - k
                if rr < 0: break
                zone[rr, c] = 255; a[rr, c] = max(a[rr, c], a[r, c] * (1 - smooth01(k / E)))
        # colour of the hidden end: normalised blur of the limb's own interior pixels (no fringe, no black bleed), wider and wider until filled
        valid = ((a > 200) & (zone == 0)).astype(np.uint8); valid = cv2.erode(valid, np.ones((5, 5), np.uint8)).astype(np.float32)
        out_rgb = rgb.copy(); filled = np.zeros((h_, w_), bool)
        for sg in (4, 8, 16, 32, 64):
            num = cv2.GaussianBlur(rgb.astype(np.float32) * valid[..., None], (0, 0), sg); den = cv2.GaussianBlur(valid, (0, 0), sg)
            est = num / np.maximum(den[..., None], 1e-4); take = (zone > 0) & ~filled & (den > 0.06)
            out_rgb[take] = est[take]; filled |= take
        rgb = out_rgb
    out = np.dstack([np.clip(rgb, 0, 255), a]).astype(np.uint8)
    pivot = (-u0 * s, -v0 * s)
    return out, dict(pivot=[round(pivot[0], 1), round(pivot[1], 1)], size=[w_, h_], axis_deg_in_rig=round(math.degrees(math.atan2(d[1], d[0])), 2),
                     u0=u0, v0=v0, v1=v1, nn=nn, dd=dd, P=P)

manifest = {}
for name, p in parts_src.items():
    out, meta = extract(name, p)
    cv2.imwrite(f'{OUT}/parts/{name}.png', out)
    manifest[name] = dict(file=f'assets/processed/santa/parts/{name}.png', pivot=meta['pivot'], size=meta['size'], axis_deg_in_rig=meta['axis_deg_in_rig'])
    parts_src[name]['meta'] = meta
# joints of the children, in the torso's image pixels (relative to the torso pivot)
tm = parts_src['torso']['meta']
def in_torso(pt): return [round(float((pt[0] - XC) * OUT_SCALE + manifest['torso']['pivot'][0]), 1), round(float((pt[1] - 600.0) * OUT_SCALE + manifest['torso']['pivot'][1]), 1)]
joints = {'neck': in_torso(LM['neck']), 'shoulder_L': in_torso(parts_src['upper_arm_L']['pivot']), 'shoulder_R': in_torso(parts_src['upper_arm_R']['pivot']),
          'hip_L': in_torso(LM['hip_L']), 'hip_R': in_torso(LM['hip_R'])}
manifest['_joints_in_torso_px'] = joints
manifest['_notes'] = dict(out_scale=OUT_SCALE, overlap=OVERLAP, convention='part images are stored with the limb axis pointing DOWN from the pivot (head: upright from the neck); axis_deg_in_rig is the direction proximal->distal in the original rig (screen angle, y down)')
# distal joints in each limb's own image (where the child pivot sits)
def dist_pt(name, child):
    m = parts_src[name]['meta']; c = np.array(parts_src[child]['pivot'], float)
    u = (c - m['P']) @ m['nn']; v = (c - m['P']) @ m['dd']; return [round(float((u - m['u0']) * OUT_SCALE), 1), round(float((v - m['v0']) * OUT_SCALE), 1)]
for sd in 'LR':
    manifest['upper_arm_' + sd]['distal'] = dist_pt('upper_arm_' + sd, 'forearm_' + sd)
    manifest['thigh_' + sd]['distal'] = dist_pt('thigh_' + sd, 'shin_' + sd)
json.dump(manifest, open(OUT + '/parts_manifest_draft.json', 'w'), indent=1)
# assets/manifest.json: asset list with fallback flags (merged, other entries are kept)
mp = ROOT + '/assets/manifest.json'
mf = json.load(open(mp)) if os.path.exists(mp) else {}
mf['santa_puppet'] = dict(source='assets/raw/santa_rig_front.png', fallback='code-drawn Santa (drawSanta in src/site/game/index.html)', parts=manifest)
json.dump(mf, open(mp, 'w'), indent=1)
print({k: v['size'] for k, v in manifest.items() if 'size' in v})

if '--own' in sys.argv:
    cols = {'head': (255,0,255), 'torso': (60,60,60)}
    dbg = np.full((H, W, 3), 236, np.uint8)
    pal = [(0,0,255),(255,100,0),(0,160,0),(0,200,200),(160,0,160),(0,100,255),(200,200,0),(120,120,255),(255,0,120),(90,60,30)]
    for i, (k, p) in enumerate(parts_src.items()):
        c = cols.get(k, pal[i % len(pal)]); dbg[p['mask']] = (np.array(c) * 0.5 + BGR[p['mask']] * 0.5).astype(np.uint8)
    cv2.imwrite('/private/tmp/claude-501/s/202680324174/scratchpad/font/own.png', cv2.resize(dbg, None, fx=0.45, fy=0.45, interpolation=cv2.INTER_AREA))
