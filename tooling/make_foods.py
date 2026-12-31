#!/usr/bin/env python3
"""Generate four food toys in the 2.5D relief + planar-skin format:
  melon      冰镇西瓜   (item 16, snack/)
  berry      糖壳草莓? -> item 12 糖壳草莓 (fresh/)
  melonpan   菠萝油/酥皮包 (item 80, bistro/)
  tanghulu   糖葫芦 (new item 101, root)
"""
import math, os, random, struct, sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 512
SS = 2
R = S * SS


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = clamp(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def px(x):
    return (x + 0.5) * R


def py(y):
    return (y + 0.5) * R


# ============================================================ mesh utils
def combine(parts):
    verts, tris = [], []
    for part in parts:
        v, t = part[0], part[1]
        off = len(verts)
        verts += v
        tris += [(a + off, b + off, c + off) for a, b, c in t]
    return verts, tris


def orient(verts, tris):
    vol = 0.0
    for a, b, c in tris:
        p, q, r = verts[a], verts[b], verts[c]
        cx = q[1] * r[2] - q[2] * r[1]
        cy = q[2] * r[0] - q[0] * r[2]
        cz = q[0] * r[1] - q[1] * r[0]
        vol += p[0] * cx + p[1] * cy + p[2] * cz
    if vol < 0:
        tris = [(a, c, b) for a, b, c in tris]
        vol = -vol
    return verts, tris, vol


def write_bin(path, verts, tris):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    n, ni = len(verts), len(tris) * 3
    buf = bytearray()
    buf += struct.pack('<II', n, ni)
    for x, y, z in verts:
        for v in (x, y, z):
            buf += struct.pack('<h', max(-32767, min(32767, int(round(v * 32767)))))
    for tri in tris:
        for k in tri:
            buf += struct.pack('<H', k)
    with open(path, 'wb') as f:
        f.write(buf)
    print('  model', os.path.relpath(path, ROOT), 'verts', n, 'tris', len(tris))


def lathe_y(rings, n_theta=28):
    """rings: list of (y, radius_x, radius_z, center_x) ordered from one pole to other.
    First and last rings must have radius 0 (poles)."""
    verts, tris = [], []
    # poles
    top = rings[0]
    verts.append([top[3], top[0], 0.0])
    ring_ids = []
    for (y, rx, rz, cx) in rings[1:-1]:
        ids = []
        for j in range(n_theta):
            th = 2 * math.pi * j / n_theta
            ids.append(len(verts))
            verts.append([cx + rx * math.cos(th), y, rz * math.sin(th)])
        ring_ids.append(ids)
    bot = rings[-1]
    verts.append([bot[3], bot[0], 0.0])
    bot_i = len(verts) - 1
    # caps + quads
    if ring_ids:
        first, last = ring_ids[0], ring_ids[-1]
        for j in range(n_theta):
            j2 = (j + 1) % n_theta
            tris.append((0, first[j], first[j2]))
            tris.append((bot_i, last[j2], last[j]))
        for k in range(len(ring_ids) - 1):
            a, b = ring_ids[k], ring_ids[k + 1]
            for j in range(n_theta):
                j2 = (j + 1) % n_theta
                tris.append((a[j], b[j], a[j2]))
                tris.append((a[j2], b[j], b[j2]))
    return orient(verts, tris)


def sphere(cx, cy, cz, rx, ry, rz, nu=18, nv=28, bumps=None):
    """Closed ellipsoid with poles along +-y. bumps(theta, phi)->scale"""
    verts, tris = [], []
    verts.append([cx, cy - ry, cz])
    ring_ids = []
    for i in range(1, nu):
        ph = math.pi * i / nu  # 0 at top pole
        sy = math.cos(ph)
        sr = math.sin(ph)
        ids = []
        for j in range(nv):
            th = 2 * math.pi * j / nv
            k = bumps(th, ph) if bumps else 1.0
            ids.append(len(verts))
            verts.append([cx + rx * k * sr * math.cos(th), cy + ry * sy, cz + rz * k * sr * math.sin(th)])
        ring_ids.append(ids)
    verts.append([cx, cy + ry, cz])
    bot = len(verts) - 1
    first, last = ring_ids[0], ring_ids[-1]
    for j in range(nv):
        j2 = (j + 1) % nv
        tris.append((0, first[j], first[j2]))
        tris.append((bot, last[j2], last[j]))
    for k in range(len(ring_ids) - 1):
        a, b = ring_ids[k], ring_ids[k + 1]
        for j in range(nv):
            j2 = (j + 1) % nv
            tris.append((a[j], b[j], a[j2]))
            tris.append((a[j2], b[j], b[j2]))
    return orient(verts, tris)


def dent_front(verts, cx, cy, rx, ry, depth, rim_push=0.006, rim_z=0.014, zmin=0.02):
    out = []
    for x, y, z in verts:
        nx, ny, nz = x, y, z
        if z > zmin:
            dx = (x - cx) / rx
            dy = (y - cy) / ry
            d = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            wob = 1 + 0.10 * math.sin(ang * 5 + 1.2) + 0.06 * math.sin(ang * 3 - 0.5) + 0.04 * math.sin(ang * 7 + 0.8)
            dd = d / wob
            if dd < 1.22:
                s = smoothstep(1.22, 0.12, dd)
                nz -= depth * s + 0.05 * s * s
                rim = math.exp(-((dd - 0.95) / 0.16) ** 2)
                ln = math.hypot(dx, dy) or 1.0
                nx += (dx / ln) * rim_push * rim
                ny += (dy / ln) * rim_push * rim
                nz += rim_z * rim
        out.append([nx, ny, nz])
    return out


# ============================================================ texture utils
def mask_from_draw(draw_fn):
    mask = Image.new('L', (R, R), 0)
    draw_fn(ImageDraw.Draw(mask), 255)
    return mask


def rgba_from(rgb, mask):
    img = rgb.convert('RGBA')
    img.putalpha(mask)
    return img


def finish(img, mask, out_path, thumb=None):
    img = img.convert('RGBA')
    img.putalpha(mask)
    out = img.resize((S, S), Image.LANCZOS)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out.save(out_path)
    print('  skin', os.path.relpath(out_path, ROOT))
    if thumb:
        make_thumb(out, thumb)


def make_thumb(skin, path, angle=-12, fit=0.94):
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out = skin.resize((S, S), Image.LANCZOS)
    bbox = out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    crop = out.crop(bbox)
    if angle:
        crop = crop.rotate(angle, resample=Image.BICUBIC, expand=True)
        rb = crop.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        crop = crop.crop(rb)
    target_w = int(S * fit)
    scale = target_w / crop.width
    nw, nh = target_w, max(1, int(crop.height * scale))
    if nh > int(S * fit):
        scale = int(S * fit) / crop.height
        nh, nw = int(S * fit), max(1, int(crop.width * scale))
    crop = crop.resize((nw, nh), Image.LANCZOS)
    canvas.alpha_composite(crop, ((S - nw) // 2, (S - nh) // 2))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    canvas.save(path)
    print('  thumb', os.path.relpath(path, ROOT))


def spans_from_mask(mask, rows=128):
    out = []
    mbytes = [mask.crop((0, y, R, y + 1)).tobytes() for y in range(R)]
    for r in range(rows):
        ym = (r + 0.5) / rows - 0.5
        ypx = int(round((ym + 0.5) * R))
        spans = []
        for yy in (ypx - 1, ypx, ypx + 1):
            if not (0 <= yy < R):
                continue
            data = mbytes[yy]
            inside = False
            start = 0
            for x, v in enumerate(data):
                if v >= 128 and not inside:
                    start, inside = x, True
                elif v < 128 and inside:
                    spans.append((start, x))
                    inside = False
            if inside:
                spans.append((start, R))
        if not spans:
            out.append([])
            continue
        spans.sort()
        merged = []
        for a, b in spans:
            if merged and a <= merged[-1][1] + 1:
                merged[-1] = (merged[-1][0], max(merged[-1][1], b))
            else:
                merged.append((a, b))
        row = []
        for a, b in merged:
            u0 = max(0, int(math.floor(a / R * rows)))
            u1 = min(rows, int(math.ceil(b / R * rows)))
            if u1 > u0:
                row += [u0, u1]
        out.append(row)
    return out


# ============================================================ 糖葫芦 (item 101)
TH_BALLS = [(0.004, -0.205), (-0.004, 0.006), (0.003, 0.216)]
TH_R = 0.136


def th_mask(d, fill=255):
    # stick with pointed top
    d.polygon([(px(-0.024), py(-0.405)), (px(0.024), py(-0.405)), (px(0.0), py(-0.468))], fill=fill)
    d.rectangle([px(-0.024), py(-0.405), px(0.024), py(0.478)], fill=fill)
    d.ellipse([px(-0.024), py(0.462), px(0.024), py(0.49)], fill=fill)
    for cx, cy in TH_BALLS:
        r = TH_R * 1.02
        d.ellipse([px(cx - r), py(cy - r), px(cx + r), py(cy + r)], fill=fill)


def th_mesh(burst=False):
    parts = []
    for i, (cx, cy) in enumerate(TH_BALLS):
        parts.append(sphere(cx, cy, 0.0, TH_R, TH_R, TH_R * 0.96, nu=18, nv=26))
    rings = [(-0.475, 0.0, 0.0, 0.0), (-0.458, 0.008, 0.008, 0), (-0.44, 0.015, 0.015, 0), (-0.40, 0.0205, 0.0205, 0),
             (-0.15, 0.0225, 0.0225, 0), (0.30, 0.0225, 0.0225, 0), (0.462, 0.0225, 0.0225, 0), (0.476, 0.018, 0.018, 0), (0.484, 0.0, 0.0, 0)]
    parts.append(lathe_y(rings, n_theta=12))
    verts, tris = combine(parts)
    if burst:
        verts = dent_front(verts, 0.0, 0.006, 0.112, 0.108, 0.20, rim_push=0.006, rim_z=0.015, zmin=0.025)
    return verts, tris


def th_art(state):
    random.seed(101)
    img = Image.new('RGB', (R, R), (250, 238, 220))
    d = ImageDraw.Draw(img)
    # wooden stick
    x0, x1 = px(-0.024), px(0.024)
    for x in range(int(x0), int(x1) + 1):
        t = (x - x0) / max(1, (x1 - x0))
        shade = 0.72 + 0.28 * max(0.0, math.sin(math.pi * t)) ** 0.7
        col = (int(238 * shade), int(203 * shade), int(146 * shade))
        d.line([(x, py(-0.47)), (x, py(0.485))], fill=col)
    # wood grain
    for _ in range(16):
        gx = px(random.uniform(-0.019, 0.019))
        pts = []
        for k in range(12):
            yy = -0.44 + k * 0.078
            pts.append((gx + 3 * math.sin(k * 1.3 + gx * 0.01), py(yy)))
        d.line(pts, fill=(186, 142, 84, 90), width=2)
    # pointed tip highlight
    d.polygon([(px(-0.012), py(-0.43)), (px(-0.004), py(-0.458)), (px(-0.003), py(-0.43))], fill=(255, 236, 190))

    # balls base shading per pixel
    pix = img.load()
    deep, mid, bright, warm = (126, 11, 19), (208, 26, 34), (244, 70, 58), (255, 160, 118)
    for bi, (cx, cy) in enumerate(TH_BALLS):
        r = TH_R
        x0p = max(0, int(px(cx - r * 1.04)))
        x1p = min(R, int(px(cx + r * 1.04)) + 1)
        y0p = max(0, int(py(cy - r * 1.04)))
        y1p = min(R, int(py(cy + r * 1.04)) + 1)
        for yy in range(y0p, y1p):
            y = (yy + 0.5) / R - 0.5
            for xx in range(x0p, x1p):
                x = (xx + 0.5) / R - 0.5
                nx, ny = (x - cx) / r, (y - cy) / r
                rn2 = nx * nx + ny * ny
                if rn2 > 1.012:
                    continue
                rn = math.sqrt(min(1.0, rn2))
                rz = math.sqrt(max(0.0, 1.0 - rn2))
                # light from upper-left front
                diff = clamp(-0.42 * nx - 0.52 * ny + 0.74 * rz)
                c = mix(deep, mid, smoothstep(0.02, 0.62, diff))
                c = mix(c, bright, smoothstep(0.55, 0.98, diff))
                c = mix(c, warm, 0.42 * (1 - rz) ** 2.2)
                # inner dark core / bottom tint
                c = mix(c, (96, 8, 14), 0.32 * smoothstep(0.72, 1.0, rn) * clamp(0.6 + ny))
                # sugar speckles
                sp = math.sin(x * 880 + 3 * math.sin(y * 610)) * math.sin(y * 760 - x * 230)
                if sp > 0.82:
                    c = mix(c, (255, 196, 120), 0.30)
                pix[xx, yy] = tuple(int(clamp(v, 0, 255)) for v in c)

    # glossy highlights overlay
    over = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    od = ImageDraw.Draw(over)
    for cx, cy in TH_BALLS:
        r = TH_R * R
        cxp, cyp = px(cx), py(cy)
        # big soft window highlight upper-left
        od.ellipse([cxp - r * 0.62, cyp - r * 0.68, cxp - r * 0.22, cyp - r * 0.18], fill=(255, 235, 220, 150))
        od.ellipse([cxp - r * 0.55, cyp - r * 0.60, cxp - r * 0.34, cyp - r * 0.36], fill=(255, 250, 244, 200))
        # secondary highlight lower-right
        od.ellipse([cxp + r * 0.32, cyp + r * 0.28, cxp + r * 0.58, cyp + r * 0.52], fill=(255, 214, 190, 90))
        # rim light arc bottom
        od.arc([cxp - r * 0.96, cyp - r * 0.96, cxp + r * 0.96, cyp + r * 0.96], 20, 155, fill=(255, 150, 110, 90), width=int(r * 0.06))
    # contact shadows between balls (narrow seam at the center)
    for yy_c in (-0.0995, 0.111):
        od.ellipse([px(-0.062), py(yy_c - 0.010), px(0.062), py(yy_c + 0.010)], fill=(78, 6, 10, 105))
    over = over.filter(ImageFilter.GaussianBlur(2.0 * SS))
    img = Image.alpha_composite(img.convert('RGBA'), over)
    return img.convert('RGB')


def th_burst_art(base):
    img = base.copy()
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = TH_BALLS[1]
    rx, ry = 0.108, 0.105

    def blob(scale, wob=1.0, steps=120):
        pts = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            w = 1 + wob * (0.10 * math.sin(a * 5 + 1.1) + 0.06 * math.sin(a * 3 - 0.4) + 0.04 * math.sin(a * 8 + 0.7))
            pts.append((px(cx + rx * scale * w * math.cos(a)), py(cy + ry * scale * w * math.sin(a))))
        return pts

    d.polygon(blob(1.08), fill=(120, 12, 18, 255))
    d.polygon(blob(1.0), fill=(214, 54, 38, 255))
    # inner flesh per pixel
    fmask = Image.new('L', (R, R), 0)
    ImageDraw.Draw(fmask).polygon(blob(0.94), fill=255)
    fm = fmask.load()
    px_img = img.load()
    bright, midc, deepc = (255, 188, 104), (244, 110, 54), (202, 40, 34)
    x0p, x1p = max(0, int(px(cx - rx * 1.2))), min(R, int(px(cx + rx * 1.2)) + 1)
    y0p, y1p = max(0, int(py(cy - ry * 1.2))), min(R, int(py(cy + ry * 1.2)) + 1)
    for yy in range(y0p, y1p):
        y = (yy + 0.5) / R - 0.5
        for xx in range(x0p, x1p):
            if fm[xx, yy] < 128:
                continue
            x = (xx + 0.5) / R - 0.5
            dx, dy = (x - cx) / rx, (y - cy) / ry
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            c = mix(bright, midc, smoothstep(0.05, 0.65, dist))
            c = mix(c, deepc, smoothstep(0.68, 1.0, dist))
            fib = 0.5 + 0.5 * math.sin(ang * 24 + 2 * math.sin(dist * 9))
            c = mix(c, (255, 224, 160), 0.18 * fib * (1 - dist * 0.7))
            shadow = smoothstep(0.7, 1.0, dist) * (0.55 - 0.45 * math.sin(ang))
            c = mix(c, (150, 24, 24), 0.30 * clamp(shadow))
            px_img[xx, yy] = tuple(int(clamp(v, 0, 255)) for v in c)
    img = Image.alpha_composite(img.convert('RGBA'), lay)
    # glossy jam highlight
    ov = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse([px(cx - 0.05), py(cy - 0.03), px(cx + 0.015), py(cy - 0.008)], fill=(255, 240, 190, 190))
    od.ellipse([px(cx - 0.01), py(cy + 0.012), px(cx + 0.045), py(cy + 0.026)], fill=(255, 228, 170, 140))
    ov = ov.filter(ImageFilter.GaussianBlur(1.4 * SS))
    # clip with flesh mask
    ov.putalpha(Image.composite(ov.getchannel('A'), Image.new('L', (R, R), 0), fmask))
    img = Image.alpha_composite(img, ov)
    return img.convert('RGB')


def make_tanghulu():
    print('tanghulu:')
    v0, t0 = th_mesh(False)
    v2, t2 = th_mesh(True)
    write_bin(os.path.join(ROOT, 'assets/models/tanghulu0.bin'), v0, t0)
    write_bin(os.path.join(ROOT, 'assets/models/tanghulu2.bin'), v2, t2)
    mask = mask_from_draw(th_mask)
    art0 = th_art(0)
    art2 = th_burst_art(art0)
    skin0 = rgba_from(art0, mask)
    finish(skin0, mask, os.path.join(ROOT, 'assets/skins/tanghulu0.png'), os.path.join(ROOT, 'assets/skins/tanghulu_thumb.png'))
    finish(rgba_from(art2, mask), mask, os.path.join(ROOT, 'assets/skins/tanghulu2.png'))
    spans = spans_from_mask(mask)
    return spans


# ============================================================ mold for tanghulu
def make_tanghulu_mold():
    random.seed(101)
    pitch, pscale = 0.117, 0.342
    anchors = [(0.0, -0.20), (0.0, 0.0), (0.0, 0.20), (-0.06, -0.10), (0.06, 0.10)]
    stamps, ins = [], []
    for row in range(-8, 9):
        for col in range(-4, 5):
            nx = pitch * (col + (0.5 if row & 1 else 0.0))
            ny = pitch * (row * 0.866)
            x, y = nx * pscale, ny * pscale
            # inside one of the balls (shrunk)
            inside = False
            for cx, cy in TH_BALLS:
                if (x - cx) ** 2 + (y - cy) ** 2 <= (TH_R * 0.80) ** 2:
                    inside = True
                    break
            if not inside:
                continue
            cy_near = min(TH_BALLS, key=lambda c: (x - c[0]) ** 2 + (y - c[1]) ** 2)
            dloc = math.hypot((x - cy_near[0]) / TH_R, (y - cy_near[1]) / TH_R)
            h = 5 if dloc < 0.35 else 4 if dloc < 0.68 else 3
            sec = min(range(len(anchors)), key=lambda i: (x - anchors[i][0]) ** 2 + (y - anchors[i][1]) ** 2)
            ij = (row + 13) * 25 + (col + 12)
            stamps.append(ij + 675 * (sec * 6 + h - 2))
            depth = clamp(0.11 + 0.23 * (1 - dloc) + random.uniform(-0.02, 0.02), 0.08, 0.36)
            seam = random.uniform(0.46, 0.86)
            ins.append((int(depth * 1024) << 8) | int(seam * 255))
    return stamps, ins


# ============================================================ 糖壳草莓 (item 12, fresh/)
BERRY_PROFILE = [(-0.335, 0.0), (-0.318, 0.10), (-0.292, 0.185), (-0.25, 0.255), (-0.18, 0.303), (-0.07, 0.319),
                 (0.055, 0.305), (0.17, 0.262), (0.27, 0.19), (0.345, 0.10), (0.39, 0.0)]
LEAF_BASE = (0.0, -0.228)
# (angle deg, length, half-width, bend, base z, tip z, tone, serration phase)
LEAVES = [
    (-150, 0.215, 0.082, -0.020, 0.222, 0.035, 0.80, 0.0),
    (-98, 0.240, 0.094, 0.008, 0.238, 0.040, 0.94, 1.2),
    (-40, 0.215, 0.084, 0.020, 0.222, 0.035, 0.80, 2.1),
    (-172, 0.170, 0.064, -0.016, 0.246, 0.045, 0.90, 0.6),
    (-130, 0.200, 0.078, -0.024, 0.252, 0.040, 1.00, 1.7),
    (-64, 0.200, 0.078, 0.024, 0.252, 0.040, 1.00, 2.6),
    (-6, 0.170, 0.064, 0.016, 0.246, 0.045, 0.90, 3.3),
]


def catmull(points, steps=8):
    out = []
    n = len(points)
    for i in range(n - 1):
        p0 = points[max(0, i - 1)]
        p1 = points[i]
        p2 = points[i + 1]
        p3 = points[min(n - 1, i + 2)]
        for k in range(steps):
            t = k / steps
            t2, t3 = t * t, t * t * t
            res = []
            for c in range(2):
                v = 0.5 * ((2 * p1[c]) + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3)
                res.append(v)
            out.append((res[0], max(0.0, res[1])))
    out.append(points[-1])
    return out


BERRY_DENSE = catmull(BERRY_PROFILE, 10)


def body_r(y):
    pts = BERRY_DENSE
    if y <= pts[0][0] or y >= pts[-1][0]:
        return 0.0
    lo, hi = 0, len(pts) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if pts[mid][0] <= y:
            lo = mid
        else:
            hi = mid
    y0, r0 = pts[lo]
    y1, r1 = pts[hi]
    t = (y - y0) / max(1e-9, y1 - y0)
    return r0 + (r1 - r0) * t


def petal_env(s, W, phase=0.0):
    if s <= 0.0 or s >= 1.0:
        return 0.0
    base = (math.sin(math.pi * (s ** 0.72)) ** 0.80) * (1.0 - 0.14 * s)
    serr = 1.0 + 0.032 * math.sin(s * 24.0 + phase) + 0.012 * math.sin(s * 49.0 + phase * 2.0)
    return W * base * serr


def leaf_geom(ang_deg, L, W, bend, s, side=0.0, phase=0.0):
    a = math.radians(ang_deg)
    dx, dy = math.cos(a), math.sin(a)
    px_, py_ = -dy, dx
    bx, by = LEAF_BASE
    off = bend * s * s
    w = petal_env(s, W, phase) * side
    return (bx + dx * L * s + px_ * (off + w), by + dy * L * s + py_ * (off + w))


def leaf_polygon(ang_deg, L, W, bend, phase):
    pts = []
    for k in range(1, 34):
        s0 = k / 34.0
        pts.append(leaf_geom(ang_deg, L, W, bend, s0, -1.0, phase))
    for k in range(33, 0, -1):
        s0 = k / 34.0
        pts.append(leaf_geom(ang_deg, L, W, bend, s0, 1.0, phase))
    return pts


def berry_mask(d, fill=255):
    body_pts = [(-body_r(y), y) for (y, r) in BERRY_DENSE] + [(body_r(y), y) for (y, r) in reversed(BERRY_DENSE)]
    d.polygon([(px(x), py(y)) for x, y in body_pts], fill=fill)
    for (ang, L, W, bend, _z0, _z1, _tone, phase) in LEAVES:
        d.polygon([(px(x), py(y)) for x, y in leaf_polygon(ang, L, W, bend, phase)], fill=fill)


def petal_mesh(ang_deg, L, W, bend, thick, z0, z1, phase=0.0, nu=10, nv=10):
    verts, tris = [], []
    a = math.radians(ang_deg)
    dx, dy = math.cos(a), math.sin(a)
    px_, py_ = -dy, dx
    bx, by = LEAF_BASE
    verts.append([bx, by, z0])
    rings = []
    for i in range(1, nu):
        s0 = i / nu
        w = petal_env(s0, W, phase)
        off = bend * s0 * s0
        h = thick * math.sin(math.pi * s0) ** 0.7
        basez = z0 + (z1 - z0) * s0
        ids = []
        for j in range(nv):
            ph = 2 * math.pi * j / nv
            lat = off + w * math.cos(ph)
            ids.append(len(verts))
            verts.append([bx + dx * L * s0 + px_ * lat, by + dy * L * s0 + py_ * lat, basez + h * math.sin(ph)])
        rings.append(ids)
    verts.append([bx + dx * L + px_ * bend, by + dy * L + py_ * bend, z1])
    tip = len(verts) - 1
    first, last = rings[0], rings[-1]
    for j in range(nv):
        j2 = (j + 1) % nv
        tris.append((0, first[j], first[j2]))
        tris.append((tip, last[j2], last[j]))
    for k in range(len(rings) - 1):
        ra, rb = rings[k], rings[k + 1]
        for j in range(nv):
            j2 = (j + 1) % nv
            tris.append((ra[j], rb[j], ra[j2]))
            tris.append((ra[j2], rb[j], rb[j2]))
    return orient(verts, tris)


def berry_mesh(burst=False):
    rings = [(y, r, r * 0.86, 0.0) for (y, r) in BERRY_DENSE if r > 1e-5]
    parts = [lathe_y(rings, n_theta=36)]
    for (ang, L, W, bend, z0, z1, _tone, phase) in LEAVES:
        parts.append(petal_mesh(ang, L, W, bend, 0.030, z0, z1, phase, nu=10, nv=10))
    verts, tris = combine(parts)
    if burst:
        verts = dent_front(verts, 0.0, 0.045, 0.165, 0.145, 0.20, rim_push=0.006, rim_z=0.014, zmin=0.035)
    return verts, tris


def berry_art(state):
    random.seed(12)
    art = Image.new('RGB', (R, R), (250, 240, 226)).convert('RGBA')
    pix = art.load()
    # ---- body
    deep, mid, bright, light = (160, 12, 36), (216, 28, 50), (240, 62, 80), (255, 128, 130)
    y0, y1 = BERRY_DENSE[0][0], BERRY_DENSE[-1][0]
    for yy in range(max(0, int(py(y0))), min(R, int(py(y1)) + 1)):
        y = (yy + 0.5) / R - 0.5
        r = body_r(y)
        if r <= 0.002:
            continue
        for xx in range(max(0, int(px(-r))), min(R, int(px(r)) + 1)):
            x = (xx + 0.5) / R - 0.5
            nx = x / r
            if abs(nx) >= 1.0:
                continue
            side = math.sqrt(max(0.0, 1.0 - nx * nx))
            ny = ((y - y0) / (y1 - y0)) * 2 - 1
            dome = 0.45 + 0.55 * math.sqrt(max(0.0, 1 - 0.6 * ny * ny))
            lightv = (0.22 + 0.78 * side) * (1.06 - 0.20 * nx) * dome
            # soft vertical flesh streaks
            streak = 0.5 + 0.5 * math.sin(x * 60 + 2.2 * math.sin(y * 24))
            t = clamp(lightv * (0.93 + 0.09 * streak))
            if t < 0.34:
                c = mix(deep, mid, t / 0.34)
            elif t < 0.68:
                c = mix(mid, bright, (t - 0.34) / 0.34)
            else:
                c = mix(bright, light, (t - 0.68) / 0.32)
            # slightly darker bottom tip
            c = mix(c, deep, 0.30 * smoothstep(0.55, 1.0, (y - 0.1) / 0.3))
            pix[xx, yy] = (int(c[0]), int(c[1]), int(c[2]), 255)

    # ---- seeds
    over = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    od = ImageDraw.Draw(over)
    row = 0
    y = -0.085
    while y < 0.33:
        r = body_r(y)
        if r > 0.06:
            xstart = -0.72 * r * (1 if row % 2 == 0 else 1)
            n = max(2, int(2 * 0.78 * r / 0.075))
            for i in range(n + 1):
                xx = -0.76 * r + (1.52 * r) * (i / max(1, n)) + (0.028 if row % 2 else 0.0)
                if abs(xx) > body_r(y) * 0.82:
                    continue
                if random.random() < 0.12:
                    continue
                yy = y + random.uniform(-0.008, 0.008)
                rx0, ry0 = 0.0135, 0.019
                # pit shadow + light rim
                od.ellipse([px(xx - rx0), py(yy - ry0), px(xx + rx0), py(yy + ry0)], fill=(150, 8, 30, 150))
                od.ellipse([px(xx - rx0 * 0.72), py(yy - ry0 * 0.72), px(xx + rx0 * 0.72), py(yy + ry0 * 0.72)], fill=(186, 24, 42, 170))
                # seed
                od.ellipse([px(xx - 0.0052), py(yy - 0.0082), px(xx + 0.0052), py(yy + 0.0082)], fill=(240, 212, 128, 240))
                od.ellipse([px(xx - 0.0026), py(yy - 0.0046), px(xx + 0.0008), py(yy - 0.0008)], fill=(255, 248, 214, 220))
        y += 0.057
        row += 1
    over = over.filter(ImageFilter.GaussianBlur(0.45 * SS))
    art = Image.alpha_composite(art, over)

    # ---- glass sugar shell crackle & sheen
    glass = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glass)
    # sheen band top-left
    gd.ellipse([px(-0.22), py(-0.22), px(-0.02), py(-0.06)], fill=(255, 225, 225, 55))
    glass = glass.filter(ImageFilter.GaussianBlur(6 * SS))
    gd = ImageDraw.Draw(glass)
    # crackle lines
    for _ in range(12):
        ax = random.uniform(-0.24, 0.24)
        ay = random.uniform(-0.22, 0.26)
        if abs(ax) > body_r(ay) * 0.8:
            continue
        dirx, diry = random.uniform(-1, 1), random.uniform(-1, 1)
        ln = math.hypot(dirx, diry) or 1
        dirx, diry = dirx / ln, diry / ln
        pts = []
        for k in range(6):
            s0 = k / 5.0
            px0 = ax + dirx * 0.14 * s0 + 0.018 * math.sin(s0 * 6 + random.random())
            py0 = ay + diry * 0.14 * s0 + 0.015 * random.uniform(-1, 1)
            if abs(px0) > body_r(py0):
                break
            pts.append((px(px0), py(py0)))
        if len(pts) > 1:
            gd.line(pts, fill=(255, 236, 238, random.randint(80, 150)), width=random.choice([2, 2, 3]))
    # window glints
    gd.ellipse([px(-0.17), py(-0.135), px(-0.075), py(-0.09)], fill=(255, 244, 244, 165))
    gd.ellipse([px(-0.15), py(-0.125), px(-0.105), py(-0.104)], fill=(255, 255, 255, 200))
    gd.ellipse([px(0.09), py(0.02), px(0.125), py(0.06)], fill=(255, 230, 232, 100))
    for _ in range(16):
        gx = random.uniform(-0.24, 0.24)
        gy = random.uniform(-0.22, 0.28)
        if abs(gx) < body_r(gy) * 0.9:
            r0 = random.uniform(0.003, 0.008)
            gd.ellipse([px(gx - r0), py(gy - r0), px(gx + r0), py(gy + r0)], fill=(255, 250, 250, random.randint(80, 170)))
    glass = glass.filter(ImageFilter.GaussianBlur(0.7 * SS))
    art = Image.alpha_composite(art, glass)

    # ---- realistic calyx leaves (shadows, veins, shading, gloss)
    bx, by = LEAF_BASE
    for li, (ang, L, W, bend, _z0, _z1, tone, phase) in enumerate(LEAVES):
        a = math.radians(ang)
        dx, dy = math.cos(a), math.sin(a)
        px_, py_ = -dy, dx
        poly = leaf_polygon(ang, L, W, bend, phase)
        # soft cast shadow on the berry / lower leaves
        shp = Image.new('L', (R, R), 0)
        ImageDraw.Draw(shp).polygon([(px(x + 0.007), py(y + 0.011)) for x, y in poly], fill=255)
        shp = shp.filter(ImageFilter.GaussianBlur(3.2 * SS))
        shadow = Image.new('RGBA', (R, R), (28, 34, 20, 0))
        shadow.putalpha(Image.eval(shp, lambda v: int(v * 0.34)))
        art = Image.alpha_composite(art, shadow)
        # leaf mask
        lm = Image.new('L', (R, R), 0)
        ImageDraw.Draw(lm).polygon([(px(x), py(y)) for x, y in poly], fill=255)
        lmask = lm.load()
        lart = Image.new('RGB', (R, R), (60, 120, 46))
        lp = lart.load()
        xs = [x for x, y in poly]
        ys = [y for x, y in poly]
        x0p = max(0, int(px(min(xs)) - 2))
        x1p = min(R, int(px(max(xs)) + 3))
        y0p = max(0, int(py(min(ys)) - 2))
        y1p = min(R, int(py(max(ys)) + 3))
        # light across the leaf: world light from upper-left
        wl = 0.60 * dy - 0.52 * dx
        for yy in range(y0p, y1p):
            y = (yy + 0.5) / R - 0.5
            for xx in range(x0p, x1p):
                if lmask[xx, yy] < 128:
                    continue
                x = (xx + 0.5) / R - 0.5
                s0 = clamp(((x - bx) * dx + (y - by) * dy) / L)
                lat = (-(x - bx) * dy + (y - by) * dx) - bend * s0 * s0
                env = petal_env(s0, W, phase)
                if env < 1e-5:
                    continue
                wn = clamp(lat / env, -1.4, 1.4)
                aw = abs(wn)
                n = fbm(x * 21.0 + li * 1.7, y * 21.0 + 2.3, 200 + li * 7, 2)
                n2 = fbm(x * 58.0 + 3.0, y * 58.0 + 5.0, 233 + li * 5, 2)
                # base leaf gradient: darker at base, fresher green toward the tip
                c = mix((42, 104, 44), (98, 168, 64), clamp(0.20 + 0.80 * s0 * (0.85 + 0.3 * tone)))
                # broad curved light/shadow across the blade
                side = wl * wn
                c = mix(c, (28, 72, 34), 0.45 * smoothstep(0.55, 1.05, aw))
                c = mix(c, (32, 80, 36), 0.38 * (1 - smoothstep(0.0, 0.18, s0)))
                if side > 0.02:
                    c = mix(c, (184, 222, 118), 0.50 * clamp(side * 1.55) * (1 - 0.50 * aw))
                else:
                    c = mix(c, (32, 82, 38), 0.30 * clamp(-side * 1.3) * (1 - 0.35 * aw))
                # subtle living mottling and fine parallel veins
                c = mix(c, (128, 182, 80), 0.20 * (1 - aw) * n)
                stri = 0.5 + 0.5 * math.sin(s0 * 120.0 + wn * 4.5 + li)
                c = mix(c, (150, 198, 96), 0.07 * stri * (1 - aw * 0.5))
                c = mix(c, (70, 132, 54), 0.06 * (n2 - 0.5) * 2 * (1 - aw))
                # lateral veins branching from the midrib toward the tip
                vph = s0 * 12.0 - aw * 3.1 - li * 0.55 + 0.25 * math.sin(s0 * 9 + li)
                if 0.10 < aw < 0.90 and s0 < 0.92:
                    vv = abs(((vph + 0.5) % 1.0) - 0.5)
                    vein_w = 0.045 + 0.035 * (1.0 - aw)
                    if vv < vein_w:
                        c = mix(c, (170, 216, 112), 0.46 * (1.0 - vv / vein_w))
                    elif vv < vein_w + 0.035:
                        c = mix(c, (44, 104, 44), 0.16)
                # midrib (paler, slightly raised)
                mw = 0.0048 * (1.0 - 0.55 * s0) + 0.0016
                dmid = abs(lat)
                if dmid < mw:
                    c = mix(c, (204, 236, 142), 0.86 * (1 - dmid / mw * 0.32))
                elif dmid < mw * 2.1:
                    c = mix(c, (54, 116, 48), 0.42 * (1 - (dmid - mw) / (mw * 1.1)))
                # edge highlight and thin dark contour
                if aw > 0.88:
                    c = mix(c, (198, 228, 144), 0.50 * smoothstep(0.88, 1.02, aw))
                if aw > 0.975:
                    c = mix(c, (26, 66, 32), 0.55)
                # glossy sheen streak on the lit side
                hl = math.exp(-(((s0 - 0.46) / 0.30) ** 2)) * math.exp(-(((wn + 0.34) / 0.24) ** 2))
                c = mix(c, (236, 248, 210), 0.34 * hl * clamp(0.35 + 0.75 * wl))
                # translucent yellow-green near the tip
                c = mix(c, (168, 210, 108), 0.22 * smoothstep(0.70, 1.0, s0) * (1 - 0.4 * aw))
                lp[xx, yy] = (int(clamp(c[0], 0, 255)), int(clamp(c[1], 0, 255)), int(clamp(c[2], 0, 255)))
        lrgba = lart.convert('RGBA')
        lrgba.putalpha(lm)
        art = Image.alpha_composite(art, lrgba)
    # calyx centre cap
    cap = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cap)
    cx0, cy0 = LEAF_BASE
    cd.ellipse([px(cx0 - 0.030), py(cy0 - 0.020), px(cx0 + 0.030), py(cy0 + 0.024)], fill=(64, 126, 52, 225))
    cd.ellipse([px(cx0 - 0.022), py(cy0 - 0.017), px(cx0 + 0.010), py(cy0 + 0.005)], fill=(132, 186, 90, 200))
    cd.ellipse([px(cx0 - 0.012), py(cy0 - 0.006), px(cx0 + 0.012), py(cy0 + 0.012)], fill=(72, 108, 48, 220))
    cap = cap.filter(ImageFilter.GaussianBlur(0.8 * SS))
    art = Image.alpha_composite(art, cap)
    return art.convert('RGB')


def berry_burst_art(base):
    img = base.convert('RGBA')
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = 0.0, 0.05
    rx, ry = 0.165, 0.145

    def blob(scale, wob=1.0, steps=140):
        pts = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            w = 1 + wob * (0.10 * math.sin(a * 5 + 1.2) + 0.06 * math.sin(a * 3 - 0.5) + 0.045 * math.sin(a * 8 + 0.8))
            pts.append((px(cx + rx * scale * w * math.cos(a)), py(cy + ry * scale * w * math.sin(a))))
        return pts

    # translucent glass rim
    d.polygon(blob(1.16), fill=(255, 236, 240, 185))
    d.polygon(blob(1.07), fill=(170, 20, 44, 255))
    d.polygon(blob(1.0), fill=(226, 48, 70, 255))
    fmask = Image.new('L', (R, R), 0)
    ImageDraw.Draw(fmask).polygon(blob(0.94), fill=255)
    fm = fmask.load()
    px_img = img.load()
    c_bright, c_mid, c_deep = (255, 150, 152), (236, 62, 82), (184, 20, 46)
    for yy in range(max(0, int(py(cy - ry * 1.2))), min(R, int(py(cy + ry * 1.2)) + 1)):
        y = (yy + 0.5) / R - 0.5
        for xx in range(max(0, int(px(cx - rx * 1.2))), min(R, int(px(cx + rx * 1.2)) + 1)):
            if fm[xx, yy] < 128:
                continue
            x = (xx + 0.5) / R - 0.5
            dx, dy = (x - cx) / rx, (y - cy) / ry
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            c = mix(c_bright, c_mid, smoothstep(0.05, 0.55, dist))
            c = mix(c, c_deep, smoothstep(0.62, 1.0, dist))
            # pale core veins
            vein = 0.5 + 0.5 * math.sin(ang * 5 + 0.6 + dist * 4)
            c = mix(c, (255, 224, 210), 0.22 * vein * (1 - smoothstep(0.1, 0.85, dist)))
            shadow = smoothstep(0.72, 1.0, dist) * (0.55 - 0.45 * math.sin(ang))
            c = mix(c, (120, 10, 30), 0.32 * clamp(shadow))
            px_img[xx, yy] = (int(c[0]), int(c[1]), int(c[2]), 255)
    img = Image.alpha_composite(img, lay)
    # glossy jam highlights + small seeds
    ov = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse([px(cx - 0.075), py(cy - 0.045), px(cx - 0.005), py(cy - 0.018)], fill=(255, 246, 230, 185))
    od.ellipse([px(cx + 0.01), py(cy + 0.025), px(cx + 0.07), py(cy + 0.042)], fill=(255, 236, 220, 130))
    for sx, sy in [(-0.06, 0.06), (0.05, -0.02), (0.02, 0.085), (-0.03, -0.07)]:
        od.ellipse([px(cx + sx - 0.006), py(cy + sy - 0.009), px(cx + sx + 0.006), py(cy + sy + 0.009)], fill=(240, 212, 128, 220))
    ov = ov.filter(ImageFilter.GaussianBlur(1.3 * SS))
    ov.putalpha(Image.composite(ov.getchannel('A'), Image.new('L', (R, R), 0), fmask))
    img = Image.alpha_composite(img, ov)
    return img.convert('RGB')


def make_berry():
    print('berry:')
    v0, t0 = berry_mesh(False)
    v2, t2 = berry_mesh(True)
    write_bin(os.path.join(ROOT, 'fresh/assets/models/berry0.bin'), v0, t0)
    write_bin(os.path.join(ROOT, 'fresh/assets/models/berry2.bin'), v2, t2)
    mask = mask_from_draw(berry_mask)
    art0 = berry_art(0)
    art2 = berry_burst_art(art0)
    skin0 = rgba_from(art0, mask)
    # glass shell rim
    skin0 = glass_rim(skin0, mask, 10, (226, 246, 255), 118)
    finish(skin0, mask, os.path.join(ROOT, 'fresh/assets/skins/berry0.png'), os.path.join(ROOT, 'assets/skins/berry_thumb.png'))
    skin2 = rgba_from(art2, mask)
    skin2 = glass_rim(skin2, mask, 10, (226, 246, 255), 118)
    finish(skin2, mask, os.path.join(ROOT, 'fresh/assets/skins/berry2.png'))
    return spans_from_mask(mask)


def glass_rim(img, mask, width_px, color, alpha):
    """Add a translucent outer-glass rim inside the silhouette."""
    er = mask.filter(ImageFilter.MinFilter(width_px * 2 + 1))
    ring = Image.eval(er, lambda v: 255 - v)
    ring = Image.eval(ring, lambda v: 255 if v > 40 else 0)
    ring = ring.filter(ImageFilter.GaussianBlur(1.2 * SS))
    ring = Image.eval(ring, lambda v: int(v * alpha / 255))
    overlay = Image.new('RGBA', (R, R), color + (0,))
    overlay.putalpha(ring)
    out = Image.alpha_composite(img.convert('RGBA'), overlay)
    out.putalpha(mask)
    return out


# ============================================================ 冰镇西瓜 (item 16, snack/)
WM_A = (0.0, -0.32)
WM_R = 0.64
WM_A0 = math.radians(52)
WM_A1 = math.radians(128)


def wm_inside(x, y, margin=0.0):
    dx, dy = x - WM_A[0], y - WM_A[1]
    r = math.hypot(dx, dy)
    a = math.atan2(dy, dx)
    return r <= WM_R - margin and WM_A0 <= a <= WM_A1


def wm_mask(d, fill=255):
    pts = [(WM_A[0], WM_A[1])]
    for i in range(61):
        a = WM_A0 + (WM_A1 - WM_A0) * i / 60.0
        pts.append((WM_A[0] + WM_R * math.cos(a), WM_A[1] + WM_R * math.sin(a)))
    d.polygon([(px(x), py(y)) for x, y in pts], fill=fill)


def wm_mesh(burst=False):
    NR, NA = 16, 30
    verts, tris = [], []
    F, B = [], []
    for i in range(1, NR + 1):
        r = WM_R * (i / NR) ** 0.92
        thick = (1 - (r / WM_R) ** 2) ** 0.42
        zf = 0.012 + 0.092 * thick
        zb = -0.012 - 0.078 * thick
        fr, br = [], []
        for j in range(NA + 1):
            a = WM_A0 + (WM_A1 - WM_A0) * j / NA
            x, y = WM_A[0] + r * math.cos(a), WM_A[1] + r * math.sin(a)
            fr.append(len(verts))
            verts.append([x, y, zf])
            br.append(len(verts))
            verts.append([x, y, zb])
        F.append(fr)
        B.append(br)
    apexF = len(verts)
    verts.append([WM_A[0], WM_A[1], 0.012 + 0.092])
    apexB = len(verts)
    verts.append([WM_A[0], WM_A[1], -0.012 - 0.078])
    # front & back surfaces
    for j in range(NA):
        tris.append((apexF, F[0][j], F[0][j + 1]))
        tris.append((apexB, B[0][j + 1], B[0][j]))
    for i in range(NR - 1):
        for j in range(NA):
            tris.append((F[i][j], F[i + 1][j], F[i][j + 1]))
            tris.append((F[i][j + 1], F[i + 1][j], F[i + 1][j + 1]))
            tris.append((B[i][j], B[i][j + 1], B[i + 1][j]))
            tris.append((B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]))
    # outer arc wall
    for j in range(NA):
        tris.append((F[NR - 1][j], B[NR - 1][j], F[NR - 1][j + 1]))
        tris.append((F[NR - 1][j + 1], B[NR - 1][j], B[NR - 1][j + 1]))
    # radial side walls j=0 and j=NA
    for j in (0, NA):
        tris.append((apexF, apexB, F[0][j]))
        tris.append((F[0][j], apexB, B[0][j]))
        for i in range(NR - 1):
            tris.append((F[i][j], B[i][j], F[i + 1][j]))
            tris.append((F[i + 1][j], B[i][j], B[i + 1][j]))
    verts, tris, vol = orient(verts, tris)
    if burst:
        verts = dent_front(verts, 0.0, 0.085, 0.175, 0.135, 0.095, rim_push=0.007, rim_z=0.012, zmin=0.015)
    return verts, tris


def noise_field(seed, freq, octaves=2, n=96):
    g = []
    for j in range(n):
        y = (j + 0.5) / n - 0.5
        row = []
        for i in range(n):
            x = (i + 0.5) / n - 0.5
            row.append(fbm(x * freq, y * freq, seed, octaves))
        g.append(row)
    return g


def sample_field(g, x, y):
    n = len(g)
    fx = (x + 0.5) * n - 0.5
    fy = (y + 0.5) * n - 0.5
    ix = math.floor(fx)
    iy = math.floor(fy)
    tx = fx - ix
    ty = fy - iy

    def at(i, j):
        if i < 0:
            i = 0
        elif i >= n:
            i = n - 1
        if j < 0:
            j = 0
        elif j >= n:
            j = n - 1
        return g[j][i]

    return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty


def wm_art(state):
    random.seed(16)
    mistF = noise_field(71, 5.5, 2, 96)
    rindF = noise_field(73, 6.5, 2, 96)
    frostF = noise_field(77, 8.0, 2, 96)
    edgeF = noise_field(79, 11.0, 2, 96)
    art = Image.new('RGB', (R, R), (250, 240, 226))
    pix = art.load()
    deep, mid, bright, pale = (196, 16, 50), (236, 32, 64), (252, 76, 102), (255, 158, 172)
    icy_frost = (222, 242, 255)
    icy_sheen = (238, 250, 255)
    whiteband = (236, 247, 236)
    green_in, green_out = (108, 196, 112), (48, 136, 78)
    for yy in range(R):
        y = (yy + 0.5) / R - 0.5
        if y < WM_A[1] - 0.01 or y > WM_A[1] + WM_R + 0.01:
            continue
        for xx in range(R):
            x = (xx + 0.5) / R - 0.5
            dx, dy = x - WM_A[0], y - WM_A[1]
            r = math.hypot(dx, dy)
            a = math.atan2(dy, dx)
            if r > WM_R or a < WM_A0 or a > WM_A1:
                continue
            rn = r / WM_R
            fnoise = sample_field(mistF, x, y)
            if rn < 0.80:
                gx, gy = (x + 0.055) / 0.36, (y - 0.03) / 0.34
                glow = math.exp(-(gx * gx + gy * gy) * 1.15)
                c = mix(deep, mid, clamp(0.28 + 0.72 * glow))
                c = mix(c, bright, 0.42 * glow * glow)
                c = mix(c, pale, smoothstep(0.64, 0.80, rn) * 0.78)
                fib = 0.5 + 0.5 * math.sin(a * 85 + 2.6 * math.sin(rn * 11))
                c = mix(c, (255, 178, 188), 0.055 * fib)
                # frozen mist creeping in from the rind and cut edges
                edge_a = min(a - WM_A0, WM_A1 - a)
                edge_frost = 1 - smoothstep(0.0, 0.26, edge_a)
                rind_frost = smoothstep(0.55, 0.80, rn) * (0.30 + 0.70 * sample_field(rindF, x, y))
                edge_f = edge_frost * (0.35 + 0.65 * sample_field(edgeF, x, y))
                frost = clamp(0.62 * edge_f + 0.55 * rind_frost + 0.18 * smoothstep(0.42, 0.72, fnoise))
                c = mix(c, icy_frost, frost * 0.72)
                # cool crystalline sheen where the ice glaze catches light
                sheen = clamp(-0.55 * (x + 0.03) / 0.4 - 0.5 * (y - 0.02) / 0.36) * (1 - rn * 0.75)
                c = mix(c, icy_sheen, 0.16 * clamp(sheen) * (0.5 + 0.5 * sample_field(frostF, x, y)))
                # fine frozen grain
                fg = math.sin(x * 360 + 1.7 * math.sin(y * 290)) * math.sin(y * 310 - x * 140)
                if fg > 0.70:
                    c = mix(c, (240, 250, 255), 0.22)
            elif rn < 0.855:
                t = (rn - 0.80) / 0.055
                c = mix((255, 206, 212), whiteband, smoothstep(0.0, 0.42, t))
                c = mix(c, (220, 242, 236), smoothstep(0.70, 1.0, t))
                c = mix(c, icy_frost, 0.42 * (0.5 + 0.5 * sample_field(frostF, x, y)))
            else:
                t = (rn - 0.855) / 0.145
                c = mix(green_in, green_out, smoothstep(0.0, 1.0, t))
                stripe = 0.5 + 0.5 * math.sin(a * 26 + 2.2 * math.sin(a * 9 + rn * 8) + rn * 5)
                if stripe > 0.45:
                    c = mix(c, (32, 104, 62), 0.68 * smoothstep(0.45, 0.72, stripe))
                sheen = math.exp(-((rn - 0.905) / 0.035) ** 2) * max(0.0, math.cos(a - 1.25))
                c = mix(c, (196, 240, 200), 0.35 * sheen)
                c = mix(c, (34, 102, 62), smoothstep(0.93, 1.0, rn) * 0.50)
                # frost dusting on the frozen rind
                fg_r = clamp(0.22 + 0.42 * sample_field(rindF, x + 0.04, y - 0.03) + 0.38 * smoothstep(0.88, 1.0, rn))
                c = mix(c, (212, 238, 250), 0.48 * fg_r)
            pix[xx, yy] = tuple(int(clamp(v, 0, 255)) for v in c)

    # ---- seeds (curved row parallel to rind)
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    seeds = []
    for k in range(11):
        t = k / 10.0
        ang = WM_A0 + (WM_A1 - WM_A0) * (0.16 + 0.68 * t)
        rn = 0.565 + 0.065 * math.sin(t * math.pi) + 0.03 * math.sin(t * 9)
        seeds.append((ang, rn, 0.021 + 0.003 * math.sin(k * 2.1)))
    for ang, rn, size in seeds:
        sx = WM_A[0] + WM_R * rn * math.cos(ang)
        sy = WM_A[1] + WM_R * rn * math.sin(ang)
        pts = []
        radx, rady = -math.cos(ang), -math.sin(ang)
        px_, py_ = -rady, radx
        for k in range(14):
            th = 2 * math.pi * k / 14
            rr = size * (1.0 + 0.35 * math.cos(th))
            lx, ly = rr * math.cos(th), rr * 0.58 * math.sin(th)
            pts.append((px(sx + radx * lx + px_ * ly), py(sy + rady * lx + py_ * ly)))
        d.polygon(pts, fill=(40, 26, 24, 255))
        d.ellipse([px(sx - size * 0.25 - 0.004), py(sy - size * 0.25 - 0.006), px(sx - size * 0.25 + 0.004), py(sy - size * 0.25 + 0.002)], fill=(122, 96, 88, 200))
        d.ellipse([px(sx - size * 0.1), py(sy - size * 0.38), px(sx + size * 0.06), py(sy - size * 0.24)], fill=(232, 246, 255, 170))

    # ---- sparkling ice crystals / snowflakes / frozen beads
    crystal = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    cd = ImageDraw.Draw(crystal)
    # tiny sparkle dots and diamonds
    for _ in range(320):
        ang = random.uniform(WM_A0 + 0.05, WM_A1 - 0.05)
        rn = random.uniform(0.04, 0.80) ** 0.85 * 0.80
        if rn > 0.79:
            continue
        cx = WM_A[0] + WM_R * rn * math.cos(ang)
        cy = WM_A[1] + WM_R * rn * math.sin(ang)
        r0 = random.uniform(0.0018, 0.0058)
        alpha = random.randint(120, 240)
        tone = random.choice([(255, 252, 255), (230, 246, 255), (244, 252, 255)])
        if random.random() < 0.55:
            cd.ellipse([px(cx - r0), py(cy - r0), px(cx + r0), py(cy + r0)], fill=tone + (alpha,))
        elif random.random() < 0.5:
            cd.polygon([(px(cx), py(cy - r0 * 1.4)), (px(cx + r0), py(cy)), (px(cx), py(cy + r0 * 1.4)), (px(cx - r0), py(cy))], fill=tone + (alpha,))
        else:
            # 4-point sparkle
            a1, b1 = r0 * 1.9, r0 * 0.45
            cd.polygon([(px(cx), py(cy - a1)), (px(cx + b1), py(cy)), (px(cx), py(cy + a1)), (px(cx - b1), py(cy))], fill=tone + (alpha,))
            cd.polygon([(px(cx - a1), py(cy)), (px(cx), py(cy - b1)), (px(cx + a1), py(cy)), (px(cx), py(cy + b1))], fill=tone + (alpha,))
    # small six-arm snowflakes
    for _ in range(18):
        ang = random.uniform(WM_A0 + 0.12, WM_A1 - 0.12)
        rn = random.uniform(0.12, 0.74)
        cx = WM_A[0] + WM_R * rn * math.cos(ang)
        cy = WM_A[1] + WM_R * rn * math.sin(ang)
        size = random.uniform(0.010, 0.020)
        alpha = random.randint(130, 210)
        rot = random.uniform(0, math.pi / 3)
        for arm in range(6):
            aa = rot + arm * math.pi / 3
            ex, ey = cx + size * math.cos(aa), cy + size * math.sin(aa)
            cd.line([(px(cx), py(cy)), (px(ex), py(ey))], fill=(240, 250, 255, alpha), width=1)
            for frac, blen in ((0.55, 0.38), (0.8, 0.26)):
                bx_ = cx + size * frac * math.cos(aa)
                by_ = cy + size * frac * math.sin(aa)
                for side in (-1, 1):
                    ba = aa + side * 0.9
                    cd.line([(px(bx_), py(by_)), (px(bx_ + size * blen * math.cos(ba)), py(by_ + size * blen * math.sin(ba)))], fill=(240, 250, 255, alpha), width=1)
    crystal = crystal.filter(ImageFilter.GaussianBlur(0.25 * SS))
    # frozen water beads
    beads = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    bd = ImageDraw.Draw(beads)
    for _ in range(20):
        ang = random.uniform(WM_A0 + 0.1, WM_A1 - 0.1)
        rn = random.uniform(0.12, 0.76)
        cx = WM_A[0] + WM_R * rn * math.cos(ang)
        cy = WM_A[1] + WM_R * rn * math.sin(ang)
        rr = random.uniform(0.0055, 0.011)
        bd.ellipse([px(cx - rr), py(cy - rr * 0.85), px(cx + rr), py(cy + rr * 0.85)], fill=(206, 236, 255, 150))
        bd.ellipse([px(cx - rr * 0.55), py(cy - rr * 0.55), px(cx - rr * 0.05), py(cy - rr * 0.08)], fill=(255, 255, 255, 210))
        bd.arc([px(cx - rr), py(cy - rr * 0.85), px(cx + rr), py(cy + rr * 0.85)], 20, 150, fill=(150, 198, 232, 150), width=2)

    # ---- icy glaze sheen streaks
    gloss = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.ellipse([px(-0.22), py(-0.11), px(0.02), py(-0.01)], fill=(255, 250, 252, 70))
    gd.ellipse([px(0.05), py(0.09), px(0.22), py(0.16)], fill=(232, 246, 255, 62))
    gd.ellipse([px(-0.12), py(0.02), px(0.06), py(0.06)], fill=(255, 255, 255, 46))
    gloss = gloss.filter(ImageFilter.GaussianBlur(4 * SS))
    art = Image.alpha_composite(art.convert('RGBA'), gloss)
    art = Image.alpha_composite(art, lay.filter(ImageFilter.GaussianBlur(0.35 * SS)))
    art = Image.alpha_composite(art, beads.filter(ImageFilter.GaussianBlur(0.5 * SS)))
    art = Image.alpha_composite(art, crystal)
    return art.convert('RGB')


def wm_burst_art(base):
    img = base.convert('RGBA')
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = 0.0, 0.085
    rx, ry = 0.175, 0.125

    def blob(scale, wob=1.0, steps=140):
        pts = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            w = 1 + wob * (0.10 * math.sin(a * 5 + 1.0) + 0.06 * math.sin(a * 3 - 0.4) + 0.04 * math.sin(a * 8 + 0.7))
            pts.append((px(cx + rx * scale * w * math.cos(a)), py(cy + ry * scale * w * math.sin(a))))
        return pts

    # frozen sugar rim + torn frozen flesh
    d.polygon(blob(1.17), fill=(226, 244, 255, 215))
    d.polygon(blob(1.09), fill=(238, 250, 255, 240))
    d.polygon(blob(1.04), fill=(188, 24, 52, 255))
    d.polygon(blob(0.99), fill=(238, 56, 80, 255))
    fmask = Image.new('L', (R, R), 0)
    ImageDraw.Draw(fmask).polygon(blob(0.93), fill=255)
    fm = fmask.load()
    px_img = img.load()
    c_bright, c_mid, c_deep = (255, 148, 162), (244, 56, 84), (200, 26, 58)
    for yy in range(max(0, int(py(cy - ry * 1.2))), min(R, int(py(cy + ry * 1.2)) + 1)):
        y = (yy + 0.5) / R - 0.5
        for xx in range(max(0, int(px(cx - rx * 1.2))), min(R, int(px(cx + rx * 1.2)) + 1)):
            if fm[xx, yy] < 128:
                continue
            x = (xx + 0.5) / R - 0.5
            dx, dy = (x - cx) / rx, (y - cy) / ry
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            c = mix(c_bright, c_mid, smoothstep(0.05, 0.6, dist))
            c = mix(c, c_deep, smoothstep(0.68, 1.0, dist))
            fiber = 0.5 + 0.5 * math.sin(ang * 30 + 2.2 * math.sin(dist * 8))
            c = mix(c, (255, 205, 215), 0.16 * fiber * (1 - dist * 0.6))
            # icy rime creeping inside the opening
            c = mix(c, (222, 242, 255), 0.35 * smoothstep(0.62, 1.0, dist) * (0.55 + 0.45 * math.sin(ang * 6 + 0.7)))
            shadow = smoothstep(0.72, 1.0, dist) * (0.55 - 0.45 * math.sin(ang))
            c = mix(c, (140, 14, 38), 0.28 * clamp(shadow))
            px_img[xx, yy] = (int(c[0]), int(c[1]), int(c[2]), 255)
    img = Image.alpha_composite(img, lay)
    ov = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse([px(cx - 0.07), py(cy - 0.035), px(cx + 0.0), py(cy - 0.012)], fill=(255, 248, 252, 190))
    od.ellipse([px(cx + 0.02), py(cy + 0.02), px(cx + 0.075), py(cy + 0.034)], fill=(240, 248, 255, 130))
    od.ellipse([px(cx - 0.045), py(cy + 0.03), px(cx - 0.02), py(cy + 0.05)], fill=(40, 26, 24, 230))
    for k in range(20):
        gx = cx + random.uniform(-0.120, 0.120)
        gy = cy + random.uniform(-0.088, 0.088)
        r0 = random.uniform(0.0028, 0.0062)
        od.ellipse([px(gx - r0), py(gy - r0), px(gx + r0), py(gy + r0)], fill=(246, 252, 255, random.randint(130, 225)))
    ov = ov.filter(ImageFilter.GaussianBlur(1.2 * SS))
    ov.putalpha(Image.composite(ov.getchannel('A'), Image.new('L', (R, R), 0), fmask))
    img = Image.alpha_composite(img, ov)
    return img.convert('RGB')


def wm_frost_rim(skin, mask):
    """Irregular icy rime accumulating along the frozen slice edges."""
    out = glass_rim(skin, mask, 26, (222, 242, 255), 55)
    out = glass_rim(out, mask, 16, (228, 246, 255), 105)
    out = glass_rim(out, mask, 7, (250, 253, 255), 165)
    return out


def make_melon():
    print('melon:')
    v0, t0 = wm_mesh(False)
    v2, t2 = wm_mesh(True)
    write_bin(os.path.join(ROOT, 'snack/assets/models/melon0.bin'), v0, t0)
    write_bin(os.path.join(ROOT, 'snack/assets/models/melon2.bin'), v2, t2)
    mask = mask_from_draw(wm_mask)
    art0 = wm_art(0)
    art2 = wm_burst_art(art0)
    skin0 = wm_frost_rim(rgba_from(art0, mask), mask)
    finish(skin0, mask, os.path.join(ROOT, 'snack/assets/skins/melon0.png'), os.path.join(ROOT, 'assets/skins/melon_thumb.png'))
    skin2 = wm_frost_rim(rgba_from(art2, mask), mask)
    finish(skin2, mask, os.path.join(ROOT, 'snack/assets/skins/melon2.png'))
    return spans_from_mask(mask)


# ============================================================ 菠萝油/酥皮包 (item 80, bistro/)
BUN_CY = 0.004
BUN_R = 0.342
BA = 512


def bax(x):
    return (x + 0.5) * BA


def bay(y):
    return (y + 0.5) * BA


def _h3(ix, iy, seed):
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    n ^= n >> 16
    return (n & 0xFFFF) / 65535.0


def vnoise(x, y, seed=0):
    ix, iy = math.floor(x), math.floor(y)
    fx, fy = x - ix, y - iy
    u = fx * fx * (3 - 2 * fx)
    v = fy * fy * (3 - 2 * fy)
    a = _h3(ix, iy, seed)
    b = _h3(ix + 1, iy, seed)
    c = _h3(ix, iy + 1, seed)
    d = _h3(ix + 1, iy + 1, seed)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


def fbm(x, y, seed=0, octaves=2):
    total = 0.0
    amp = 0.55
    freq = 1.0
    norm = 0.0
    for o in range(octaves):
        total += amp * vnoise(x * freq, y * freq, seed + o * 37)
        norm += amp
        amp *= 0.5
        freq *= 2.03
    return total / norm


def bun_radius(theta):
    return BUN_R * (1 + 0.010 * math.sin(3 * theta + 0.4) + 0.007 * math.sin(5 * theta + 1.1) + 0.005 * math.sin(8 * theta + 2.0))


def bun_seeds():
    rnd = random.Random(816)
    seeds = [(0.004, -0.060, 0.66)]
    for k, (ang, rad) in enumerate([(0.55, 0.155), (2.05, 0.148), (3.45, 0.168), (4.95, 0.150)]):
        seeds.append((0.008 + rad * math.cos(ang), -0.028 + rad * math.sin(ang) * 0.94, 0.25 + 0.6 * rnd.random()))
    for k in range(6):
        a = k * 2 * math.pi / 6 + 0.25 + 0.12 * math.sin(k * 2.2)
        r = 0.288 + 0.024 * math.sin(k * 1.8 + 0.5)
        x, y = 0.01 + r * math.cos(a), -0.010 + r * math.sin(a) * 0.95
        if math.hypot(x, y - BUN_CY) < BUN_R * 0.99:
            seeds.append((x, y, 0.2 + 0.65 * rnd.random()))
    return seeds


BUN_SEEDS = bun_seeds()


def bun_plate(x, y):
    wx = x + 0.034 * (fbm(x * 3.4 + 1.3, y * 3.4 + 0.7, 11, 2) - 0.5) * 2
    wy = y + 0.034 * (fbm(x * 3.4 + 4.2, y * 3.4 + 8.1, 23, 2) - 0.5) * 2
    best = 1e9
    second = 1e9
    bi = 0
    for i, (sx, sy, tone) in enumerate(BUN_SEEDS):
        d = (wx - sx) ** 2 + (wy - sy) ** 2
        if d < best:
            second = best
            best = d
            bi = i
        elif d < second:
            second = d
    d1 = math.sqrt(best)
    d2 = math.sqrt(second)
    return bi, d1, d2, d2 - d1


def bun_inside(x, y, margin=0.0):
    dx, dy = x, y - BUN_CY
    r = math.hypot(dx, dy)
    return r <= bun_radius(math.atan2(dy, dx)) - margin


def bun_mask(d, fill=255):
    outline = []
    for k in range(180):
        th = 2 * math.pi * k / 180
        r = bun_radius(th)
        outline.append((r * math.cos(th), BUN_CY + r * math.sin(th)))
    d.polygon([(px(x), py(y)) for x, y in outline], fill=fill)


def bun_mesh(burst=False):
    NU, NV = 26, 48
    Hf, Hb = 0.235, 0.16
    verts = [[0.0, BUN_CY, Hf]]
    rings = []
    for i in range(1, NU):
        u = math.pi * i / NU
        su = math.sin(u)
        cu = math.cos(u)
        z = Hf * cu if cu >= 0 else Hb * cu
        ids = []
        for j in range(NV):
            th = 2 * math.pi * j / NV
            k = 1 + (0.012 * math.sin(3 * th + 0.4) + 0.007 * math.sin(5 * th + 1.1) + 0.006 * math.sin(2 * th + u * 3)) * su
            rr = BUN_R * k * su
            x = rr * math.cos(th)
            y = BUN_CY + rr * math.sin(th)
            zz = z
            if cu > 0.02:
                front = su * cu
                _, _, _, edge = bun_plate(x, y)
                groove = 1 - smoothstep(0.010, 0.034, edge)
                lump = (fbm(x * 6.5 + 2.0, y * 6.5 + 1.0, 71, 2) - 0.5) * 2
                zz = z * (1 + (0.030 * lump - 0.045 * groove) * su) + Hf * 0.004 * groove * 0
            ids.append(len(verts))
            verts.append([x, y, zz])
        rings.append(ids)
    verts.append([0.0, BUN_CY, -Hb])
    bot = len(verts) - 1
    tris = []
    first, last = rings[0], rings[-1]
    for j in range(NV):
        j2 = (j + 1) % NV
        tris.append((0, first[j], first[j2]))
        tris.append((bot, last[j2], last[j]))
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for j in range(NV):
            j2 = (j + 1) % NV
            tris.append((a[j], b[j], a[j2]))
            tris.append((a[j2], b[j], b[j2]))
    verts, tris, vol = orient(verts, tris)
    if burst:
        verts = dent_front(verts, 0.0, 0.0, 0.165, 0.15, 0.165, rim_push=0.007, rim_z=0.013, zmin=0.03)
    return verts, tris


def bun_art(state):
    rnd = random.Random(80)
    img = Image.new('RGB', (BA, BA), (243, 228, 196))
    pix = img.load()
    # per-plate base colours
    plate_tones = []
    for i, (sx, sy, tone) in enumerate(BUN_SEEDS):
        t = rnd.random()
        hot = rnd.random()
        plate_tones.append((t, hot))
    for yy in range(max(0, int(bay(BUN_CY - 0.37))), min(BA, int(bay(BUN_CY + 0.37)) + 1)):
        y = (yy + 0.5) / BA - 0.5
        for xx in range(max(0, int(bax(-0.37))), min(BA, int(bax(0.37)) + 1)):
            x = (xx + 0.5) / BA - 0.5
            dx, dy = x, y - BUN_CY
            r = math.hypot(dx, dy)
            th = math.atan2(dy, dx)
            Rr = bun_radius(th)
            if r > Rr:
                continue
            rn = r / Rr
            # ---------------- pale layered flaky dough (sides)
            layer_coord = rn * 14.0 + 0.85 * math.sin(th * 3 + 0.5) + 0.42 * math.sin(th * 7 + 1.7) + 2.1 * (fbm(x * 4.4 + 0.5, y * 4.4 + 2.0, 5, 2) - 0.5) + 0.9 * (fbm(x * 11.0 + 3.0, y * 11.0 + 1.0, 13, 2) - 0.5)
            lf = layer_coord - math.floor(layer_coord)
            ridge = 0.5 - 0.5 * math.cos(lf * 2 * math.pi)
            layerness = smoothstep(0.30, 0.72, rn)
            pale_light = (252, 240, 208)
            pale_mid = (238, 215, 164)
            pale_dark = (212, 180, 124)
            pale = mix(pale_mid, pale_light, 0.30 + 0.45 * ridge + 0.22 * (fbm(x * 12 + 1, y * 12 + 5, 9, 2) - 0.5) * 2)
            pale = mix(pale, pale_dark, 0.50 * (1 - ridge) ** 1.5 * (0.35 + 0.65 * layerness) * (0.55 + 0.45 * fbm(x * 7, y * 7, 19, 2)))
            # warm baked tint on outer flaky side
            pale = mix(pale, (226, 184, 112), 0.34 * smoothstep(0.68, 1.0, rn) * (0.45 + 0.55 * fbm(x * 5, y * 5, 17)))
            # ---------------- crust region (top dome)
            limit = 0.800 + 0.125 * clamp(-math.sin(th)) - 0.085 * clamp(math.sin(th)) + 0.060 * (fbm(x * 3.4 + 3.0, y * 3.4 + 8.0, 41, 2) - 0.5) * 2
            crust = smoothstep(limit + 0.030, limit - 0.030, rn + 0.028 * (fbm(x * 6.5, y * 6.5, 53, 2) - 0.5) * 2)
            col = pale
            if crust > 0.001:
                pid, d1, d2, edge = bun_plate(x, y)
                tone, hot = plate_tones[pid]
                cw = 0.007 + 0.021 * fbm(x * 4.6 + 2, y * 4.6 + 9, 31, 2)
                crack_core = 1 - smoothstep(cw * 0.35, cw * 1.15, edge)
                crack_halo = 1 - smoothstep(cw * 1.1, cw * 3.2, edge)
                # golden baked plate base
                g_light = (224, 154, 70)
                g_mid = (190, 114, 44)
                g_dark = (136, 68, 24)
                # baked blotches within plate
                bake = fbm(x * 8.5 + pid * 0.37, y * 8.5 + pid * 0.74, 61 + pid, 2)
                c = mix(g_light, g_mid, clamp(0.12 + 0.58 * tone + 0.48 * (bake - 0.48) * 2))
                c = mix(c, g_dark, 0.55 * smoothstep(0.56, 0.83, bake) * (0.55 + 0.45 * hot))
                # puffed plate highlight near its center
                puff = smoothstep(0.110, 0.008, d1)
                c = mix(c, (250, 198, 112), 0.34 * puff)
                # fine baked pores inside plates
                pore = (fbm(x * 36 + pid, y * 36 + pid * 2, 141 + pid, 2) - 0.5) * 0.11
                c = (c[0] * (1 + pore), c[1] * (1 + pore), c[2] * (1 + pore))
                # dark toasted rim toward cracks
                c = mix(c, (126, 60, 20), 0.50 * crack_halo * (1 - crack_core))
                # pale flaky crack core
                crack_col = mix((240, 218, 172), (252, 236, 200), fbm(x * 23, y * 23, 177, 2))
                c = mix(c, crack_col, 0.84 * crack_core)
                # very faint baked mottling instead of hard hairlines
                veil = fbm(x * 5.2 + 3.1 + pid * 0.6, y * 5.2 + 6.1, 133 + pid, 2)
                c = mix(c, (248, 214, 150), 0.16 * smoothstep(0.62, 0.82, veil) * (1 - crack_core))
                # very subtle highlight inside crack
                c = mix(c, (255, 248, 226), 0.5 * (1 - smoothstep(0.0, cw * 0.45, edge)))
                col = mix(pale, c, crust)
            # ---------------- dome lighting from upper-left
            nxr = dx / BUN_R
            nyr = dy / BUN_R
            nz = math.sqrt(max(0.0, 1 - min(1.0, nxr * nxr + nyr * nyr)))
            lightv = clamp(0.80 + 0.30 * (-0.46 * nxr - 0.48 * nyr + 0.55 * nz))
            col = (col[0] * lightv, col[1] * lightv, col[2] * lightv)
            # outer baked rim
            col = mix(col, (150, 96, 42), 0.45 * smoothstep(0.93, 1.0, rn))
            # fine crumb grain
            g = (fbm(x * 55 + 1.7, y * 55 + 3.1, 89, 2) - 0.5) * 0.10
            col = (col[0] * (1 + g), col[1] * (1 + g), col[2] * (1 + g))
            pix[xx, yy] = tuple(int(clamp(v, 0, 255)) for v in col)
    art = img.convert('RGBA')

    # ---------------- soft highlights / egg wash
    gloss = Image.new('RGBA', (BA, BA), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.ellipse([bax(-0.25), bay(-0.24), bax(-0.05), bay(-0.12)], fill=(255, 244, 214, 78))
    gd.ellipse([bax(-0.215), bay(-0.22), bax(-0.105), bay(-0.165)], fill=(255, 250, 230, 120))
    gd.ellipse([bax(0.07), bay(-0.06), bax(0.18), bay(0.03)], fill=(255, 236, 192, 38))
    gd.ellipse([bax(-0.09), bay(0.07), bax(0.03), bay(0.14)], fill=(255, 236, 190, 34))
    gloss = gloss.filter(ImageFilter.GaussianBlur(4.5 * SS))
    art = Image.alpha_composite(art, gloss)

    # ---------------- black sesame cluster on top
    shadow = Image.new('RGBA', (BA, BA), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    ses = Image.new('RGBA', (BA, BA), (0, 0, 0, 0))
    ed = ImageDraw.Draw(ses)
    seeds_xy = []
    for _ in range(34):
        a = rnd.uniform(0, 2 * math.pi)
        rr = math.sqrt(rnd.random())
        sx = 0.010 + 0.118 * rr * math.cos(a)
        sy = BUN_CY - 0.020 + 0.060 * rr * math.sin(a)
        seeds_xy.append((sx, sy, rnd.uniform(0.0100, 0.0142), rnd.uniform(0.0048, 0.0064), rnd.uniform(-0.9, 0.9)))
    for sx, sy, rx0, ry0, rot in seeds_xy:
        pts = []
        for k in range(10):
            th2 = 2 * math.pi * k / 10
            lx, ly = rx0 * math.cos(th2), ry0 * math.sin(th2)
            pts.append((bax(sx + lx * math.cos(rot) - ly * math.sin(rot)), bay(sy + lx * math.sin(rot) + ly * math.cos(rot))))
        sd.polygon([(x + 2.2, y + 2.6) for x, y in pts], fill=(92, 48, 16, 100))
        ed.polygon(pts, fill=(34, 25, 21, 255))
        # tiny warm highlight
        ed.ellipse([bax(sx - 0.0042), bay(sy - 0.0026), bax(sx + 0.0012), bay(sy - 0.0002)], fill=(112, 92, 78, 190))
    shadow = shadow.filter(ImageFilter.GaussianBlur(1.2 * SS))
    ses = ses.filter(ImageFilter.GaussianBlur(0.3 * SS))
    art = Image.alpha_composite(art, shadow)
    art = Image.alpha_composite(art, ses)
    return art.convert('RGB')


def bun_burst_art(base):
    img = base.convert('RGBA')
    lay = Image.new('RGBA', (BA, BA), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = 0.0, 0.0
    rx, ry = 0.16, 0.145

    def blob(scale, wob=1.0, steps=140):
        pts = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            w = 1 + wob * (0.09 * math.sin(a * 5 + 1.1) + 0.055 * math.sin(a * 3 - 0.5) + 0.035 * math.sin(a * 8 + 0.7))
            pts.append((bax(cx + rx * scale * w * math.cos(a)), bay(cy + ry * scale * w * math.sin(a))))
        return pts

    # broken pale flakes ring
    d.polygon(blob(1.17), fill=(252, 238, 204, 240))
    d.polygon(blob(1.09), fill=(158, 92, 34, 255))
    d.polygon(blob(1.0), fill=(226, 164, 74, 255))
    fmask = Image.new('L', (BA, BA), 0)
    ImageDraw.Draw(fmask).polygon(blob(0.93), fill=255)
    fm = fmask.load()
    px_img = img.load()
    c_light, c_mid, c_deep = (255, 242, 184), (255, 214, 120), (236, 170, 74)
    for yy in range(max(0, int(bay(cy - ry * 1.2))), min(BA, int(bay(cy + ry * 1.2)) + 1)):
        y = (yy + 0.5) / BA - 0.5
        for xx in range(max(0, int(bax(cx - rx * 1.2))), min(BA, int(bax(cx + rx * 1.2)) + 1)):
            if fm[xx, yy] < 128:
                continue
            x = (xx + 0.5) / BA - 0.5
            dx, dy = (x - cx) / rx, (y - cy) / ry
            dist = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            c = mix(c_light, c_mid, smoothstep(0.08, 0.72, dist))
            c = mix(c, c_deep, smoothstep(0.72, 1.0, dist))
            swirl = 0.5 + 0.5 * math.sin(ang * 2 + dist * 11 + 0.8)
            c = mix(c, (255, 248, 206), 0.24 * swirl * (1 - dist * 0.5))
            shadow = smoothstep(0.72, 1.0, dist) * (0.55 - 0.45 * math.sin(ang))
            c = mix(c, (170, 104, 36), 0.30 * clamp(shadow))
            px_img[xx, yy] = (int(c[0]), int(c[1]), int(c[2]), 255)
    img = Image.alpha_composite(img, lay)
    ov = Image.new('RGBA', (BA, BA), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    od.ellipse([bax(cx - 0.07), bay(cy - 0.042), bax(cx + 0.01), bay(cy - 0.012)], fill=(255, 252, 228, 190))
    od.ellipse([bax(cx + 0.02), bay(cy + 0.022), bax(cx + 0.065), bay(cy + 0.038)], fill=(255, 246, 210, 130))
    ov = ov.filter(ImageFilter.GaussianBlur(1.3 * SS))
    ov.putalpha(Image.composite(ov.getchannel('A'), Image.new('L', (BA, BA), 0), fmask))
    img = Image.alpha_composite(img, ov)
    return img.convert('RGB')


def make_bun():
    print('melonpan:')
    v0, t0 = bun_mesh(False)
    v2, t2 = bun_mesh(True)
    write_bin(os.path.join(ROOT, 'bistro/assets/models/melonpan0.bin'), v0, t0)
    write_bin(os.path.join(ROOT, 'bistro/assets/models/melonpan2.bin'), v2, t2)
    mask = mask_from_draw(bun_mask)
    mask512 = mask.resize((BA, BA), Image.LANCZOS)
    art0 = bun_art(0)
    art2 = bun_burst_art(art0)
    finish(rgba_from(art0, mask512), mask512, os.path.join(ROOT, 'bistro/assets/skins/melonpan0.png'), os.path.join(ROOT, 'assets/skins/melonpan_thumb.png'))
    finish(rgba_from(art2, mask512), mask512, os.path.join(ROOT, 'bistro/assets/skins/melonpan2.png'))
    return spans_from_mask(mask)


def write_js_outputs(spans_map):
    with open(os.path.join(ROOT, 'foodSpans.js'), 'w') as f:
        f.write('// Generated by tooling/make_foods.py\n// Horizontal hit spans, 128 rows.\nexport default ' + '{')
        parts = []
        for key, rows in spans_map.items():
            parts.append('"' + key + '":' + repr(rows).replace(' ', ''))
        f.write(','.join(parts) + '}\n')
    print('  spans foodSpans.js', len(spans_map), 'keys')
    stamps, ins = make_tanghulu_mold()
    with open(os.path.join(ROOT, 'tanghuluMold.js'), 'w') as f:
        f.write('// Generated by tooling/make_foods.py\nexport const mold = ' + repr(stamps).replace(' ', '') + '\n')
        f.write('export const inserts = ' + repr(ins).replace(' ', '') + '\n')
    print('  mold tanghuluMold.js stamps', len(stamps), 'particles', sum(2 + (s // 675) % 6 for s in stamps))


def main():
    which = sys.argv[1:] or ['berry', 'melon', 'melonpan', 'tanghulu']
    spans = {}
    if 'berry' in which:
        s = make_berry()
        spans['berry0'] = spans['berry2'] = s
    if 'melon' in which:
        s = make_melon()
        spans['melon0'] = spans['melon2'] = s
    if 'melonpan' in which:
        s = make_bun()
        spans['melonpan0'] = spans['melonpan2'] = s
    if 'tanghulu' in which:
        s = make_tanghulu()
        spans['tanghulu0'] = spans['tanghulu2'] = s
    if len(which) == 4:
        write_js_outputs(spans)


if __name__ == '__main__':
    main()
