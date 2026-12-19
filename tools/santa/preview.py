"""Preview of the cut parts: every part with its pivot (red) and next joint (blue), the puppet put back together at rest
(next to the original), and the same puppet with every joint swung, to show that no gaps open. usage: preview.py [out.png]"""
import os, sys, json, math
import cv2, numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = ROOT + '/assets/processed/santa'
M = json.load(open(OUT + '/parts_manifest_draft.json'))
PARTS = {k: cv2.imread(ROOT + '/' + v['file'], cv2.IMREAD_UNCHANGED) for k, v in M.items() if isinstance(v, dict) and 'file' in v}
J = M['_joints_in_torso_px']; PAPER = (241, 245, 246)

def over(dst, src, x, y):
    h, w = src.shape[:2]; x0, y0 = max(x, 0), max(y, 0); x1, y1 = min(x + w, dst.shape[1]), min(y + h, dst.shape[0])
    if x1 <= x0 or y1 <= y0: return
    s = src[y0 - y:y1 - y, x0 - x:x1 - x]; a = s[..., 3:4] / 255.0
    dst[y0:y1, x0:x1] = (s[..., :3] * a + dst[y0:y1, x0:x1] * (1 - a)).astype(np.uint8)

def sheet():
    order = ['head', 'torso', 'upper_arm_L', 'forearm_L', 'upper_arm_R', 'forearm_R', 'thigh_L', 'shin_L', 'thigh_R', 'shin_R']
    Z = 1.6; pad = 30
    tiles = []
    for k in order:
        im = PARTS[k]; z = cv2.resize(im, None, fx=Z, fy=Z, interpolation=cv2.INTER_CUBIC)
        c = np.full((z.shape[0] + 2 * pad, z.shape[1] + 2 * pad, 3), PAPER, np.uint8); over(c, z, pad, pad)
        px, py = M[k]['pivot']; cv2.drawMarker(c, (int(px * Z + pad), int(py * Z + pad)), (40, 40, 220), cv2.MARKER_CROSS, 26, 3)
        cv2.circle(c, (int(px * Z + pad), int(py * Z + pad)), 7, (40, 40, 220), 2)
        if 'distal' in M[k]:
            dx, dy = M[k]['distal']; cv2.circle(c, (int(dx * Z + pad), int(dy * Z + pad)), 9, (220, 120, 20), 3)
        if k == 'torso':
            for jn, (jx, jy) in J.items(): cv2.circle(c, (int(jx * Z + pad), int(jy * Z + pad)), 9, (220, 120, 20), 3); cv2.putText(c, jn, (int(jx * Z + pad) + 10, int(jy * Z + pad) - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (160, 70, 0), 1, cv2.LINE_AA)
        cv2.putText(c, k, (8, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (60, 60, 60), 1, cv2.LINE_AA)
        tiles.append(c)
    H = max(t.shape[0] for t in tiles); row1 = tiles[:6]; row2 = tiles[6:]
    def row(ts):
        h = max(t.shape[0] for t in ts); return np.hstack([cv2.copyMakeBorder(t, 0, h - t.shape[0], 0, 0, cv2.BORDER_CONSTANT, value=PAPER) for t in ts])
    r1, r2 = row(row1), row(row2); w = max(r1.shape[1], r2.shape[1])
    pad_to = lambda r: cv2.copyMakeBorder(r, 0, 0, 0, w - r.shape[1], cv2.BORDER_CONSTANT, value=PAPER)
    return np.vstack([pad_to(r1), pad_to(r2)])

def rot_about(im, deg, piv):
    """rotate an RGBA image about its pivot, on a canvas big enough to hold it; returns (image, new pivot)"""
    h, w = im.shape[:2]; R = int(math.hypot(w, h)) + 4
    canvas = np.zeros((2 * R, 2 * R, 4), np.uint8); ox, oy = int(R - piv[0]), int(R - piv[1])
    canvas[oy:oy + h, ox:ox + w] = im
    Mx = cv2.getRotationMatrix2D((R, R), -deg, 1.0)                   # +deg = clockwise on screen (y down)
    return cv2.warpAffine(canvas, Mx, (2 * R, 2 * R), flags=cv2.INTER_CUBIC), (R, R)

def draw_part(canvas, name, world_pivot, deg):
    im = PARTS[name]; r, (px, py) = rot_about(im, deg, M[name]['pivot'])
    over(canvas, r, int(round(world_pivot[0] - px)), int(round(world_pivot[1] - py)))

def rot_vec(v, deg): a = math.radians(deg); return (v[0] * math.cos(a) - v[1] * math.sin(a), v[0] * math.sin(a) + v[1] * math.cos(a))

def figure(pose, size=(760, 1040), origin=(380, 300)):
    """pose: deg offsets per part on top of the rest orientation (rest orientation = the rig). returns canvas"""
    c = np.full((size[1], size[0], 3), PAPER, np.uint8)
    base = lambda k: M[k]['axis_deg_in_rig'] - 90.0 if k not in ('torso', 'head') else 0.0
    ang = {k: base(k) + pose.get(k, 0) for k in M if isinstance(M[k], dict) and 'file' in M[k]}
    torso_piv = np.array(origin, float); tp = M['torso']['pivot']
    def child(parent, parent_piv_world, parent_local_pivot, point_local):
        v = (point_local[0] - parent_local_pivot[0], point_local[1] - parent_local_pivot[1]); r = rot_vec(v, ang[parent])
        return (parent_piv_world[0] + r[0], parent_piv_world[1] + r[1])
    W = {}
    W['torso'] = tuple(torso_piv)
    for sd in 'LR':
        W['upper_arm_' + sd] = child('torso', W['torso'], tp, J['shoulder_' + sd]); W['thigh_' + sd] = child('torso', W['torso'], tp, J['hip_' + sd])
        W['forearm_' + sd] = child('upper_arm_' + sd, W['upper_arm_' + sd], M['upper_arm_' + sd]['pivot'], M['upper_arm_' + sd]['distal'])
        W['shin_' + sd] = child('thigh_' + sd, W['thigh_' + sd], M['thigh_' + sd]['pivot'], M['thigh_' + sd]['distal'])
    W['head'] = child('torso', W['torso'], tp, J['neck'])
    for k in ['thigh_L', 'thigh_R', 'shin_L', 'shin_R', 'upper_arm_R', 'forearm_R', 'torso', 'head', 'upper_arm_L', 'forearm_L']:
        draw_part(c, k, W[k], ang[k])
    return c

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else OUT + '/preview_parts.png'
    sh = sheet()
    orig = cv2.imread(ROOT + '/assets/raw/santa_rig_front.png'); orig = cv2.resize(orig, None, fx=0.38, fy=0.38, interpolation=cv2.INTER_AREA)
    rest = figure({}, (800, 1000), (int(864 * 0.5 * 0.9 + 0), 300))
    sw = {'head': 22, 'torso': 12, 'upper_arm_L': -40, 'forearm_L': -50, 'upper_arm_R': 55, 'forearm_R': 40, 'thigh_L': 28, 'shin_L': 35, 'thigh_R': -30, 'shin_R': -30}
    swung = figure(sw, (800, 1000), (400, 300))
    row = np.hstack([cv2.copyMakeBorder(orig, 0, 1000 - orig.shape[0], 0, 0, cv2.BORDER_CONSTANT, value=(255, 255, 255)), rest[:1000], swung[:1000]])
    cv2.putText(row, 'original rig', (20, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (60, 60, 60), 2, cv2.LINE_AA)
    cv2.putText(row, 'parts put back together (rest)', (orig.shape[1] + 20, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (60, 60, 60), 2, cv2.LINE_AA)
    cv2.putText(row, 'every joint swung (no gaps?)', (orig.shape[1] + 820, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (60, 60, 60), 2, cv2.LINE_AA)
    cv2.imwrite(out.replace('.png', '_sheet.png'), sh); cv2.imwrite(out.replace('.png', '_assembly.png'), row)
    print('written', out)
