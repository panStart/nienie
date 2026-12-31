#!/usr/bin/env python3
"""Procedurally generate the 烤红薯 (roasted sweet potato) toy assets.

Outputs (compatible with the existing moldSurface/fracture/drape pipeline):
  assets/models/sweetpotato0.bin   完好态浮雕闭环网格
  assets/models/sweetpotato2.bin   爆开态网格（同一拓扑，中心下陷）
  assets/skins/sweetpotato0.png    完好皮肤（顶视平面投影）
  assets/skins/sweetpotato2.png    爆开皮肤（中心露出金黄色蜜薯肉）
  assets/skins/sweetpotato_thumb.png 底部导航缩略图
  sweetpotatoSpans.js              128 行命中轮廓
"""
import math, os, random, struct
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LX, RY, EXP, ZS = 0.44, 0.205, 0.72, 0.78


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0))
    return t * t * (3 - 2 * t)


def radius(x):
    u = x / LX
    a = max(0.0, 1.0 - u * u)
    return RY * (a ** EXP) * (1.0 + 0.022 * math.sin(u * 9.5 + 0.6) + 0.012 * math.sin(u * 21.0 + 2.1))


def spine(x):
    u = x / LX
    return -0.022 * (1.0 - u * u) - 0.016 * u


def inside(x, y, margin=0.0):
    if abs(x) > LX:
        return False
    return abs(y - spine(x)) <= radius(x) - margin


# ---------------------------------------------------------------- mesh
def build_mesh():
    NU, NV = 64, 32
    verts = []
    rings = []
    for i in range(1, NU):
        x = LX * (-math.cos(math.pi * i / NU))
        R = radius(x)
        yc = spine(x)
        ring = []
        for j in range(NV):
            th = 2 * math.pi * j / NV
            cy, sz = math.cos(th), math.sin(th)
            y = yc + R * cy
            front = sz >= 0
            bump = 1.0
            if front:
                bump = 1.0 + 0.05 * math.sin(x * 26.0 + th * 2.2 + 0.7) + 0.03 * math.sin(x * 55.0 - th * 3.1 + 1.4)
            z = R * ZS * sz * (bump if front else 0.82)
            ring.append(len(verts))
            verts.append([x, y, z])
        rings.append(ring)
    left_pole = len(verts)
    verts.append([-LX, spine(-LX), 0.0])
    right_pole = len(verts)
    verts.append([LX, spine(LX), 0.0])
    tris = []
    for i in range(len(rings) - 1):
        a_ring, b_ring = rings[i], rings[i + 1]
        for j in range(NV):
            j2 = (j + 1) % NV
            a, b, c, d = a_ring[j], a_ring[j2], b_ring[j], b_ring[j2]
            tris.append((a, c, b))
            tris.append((b, c, d))
    for j in range(NV):
        j2 = (j + 1) % NV
        tris.append((left_pole, rings[0][j], rings[0][j2]))
        tris.append((right_pole, rings[-1][j2], rings[-1][j]))
    # Ensure outward winding via signed volume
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


def burst_verts(v0):
    out = []
    for x, y, z in v0:
        nx, ny, nz = x, y, z
        if z > 0.015:
            dx = (x - 0.012) / 0.195
            dy = (y + 0.004) / 0.094
            d = math.hypot(dx, dy)
            ang = math.atan2(dy, dx)
            wob = 1.0 + 0.10 * math.sin(ang * 5 + 1.2) + 0.06 * math.sin(ang * 3 - 0.5) + 0.04 * math.sin(ang * 7 + 0.8)
            dd = d / wob
            if dd < 1.22:
                s = smoothstep(1.22, 0.12, dd)
                nz -= 0.205 * s + 0.055 * s * s
                rim = math.exp(-((dd - 0.95) / 0.16) ** 2)
                ln = math.hypot(dx, dy) or 1.0
                nx += (dx / ln) * 0.007 * rim
                ny += (dy / ln) * 0.007 * rim
                nz += 0.020 * rim
                # organic vertical cracks around the opening
                crack = max(0.0, math.sin(ang * 9 + 0.4)) ** 6
                nz -= 0.014 * crack * smoothstep(1.55, 0.95, dd) * smoothstep(0.6, 1.0, dd)
        out.append([nx, ny, nz])
    return out


def write_bin(path, verts, tris):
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
    print('model', os.path.relpath(path, ROOT), 'verts', n, 'tris', len(tris), 'bytes', len(buf))


# ---------------------------------------------------------------- spans
def build_spans():
    rows = []
    for r in range(128):
        y = (r + 0.5) / 128.0 - 0.5
        spans = []
        inside_prev = False
        start = 0.0
        x = -0.5
        step = 0.0005
        while x <= 0.50001:
            hit = inside(x, y)
            if hit and not inside_prev:
                start, inside_prev = x, True
            elif not hit and inside_prev:
                u0 = max(0, int(math.floor((start + 0.5) * 128)))
                u1 = min(128, int(math.ceil((x + 0.5) * 128)))
                if u1 > u0:
                    spans += [u0, u1]
                inside_prev = False
            x += step
        if inside_prev:
            u0 = max(0, int(math.floor((start + 0.5) * 128)))
            spans += [u0, 128]
        rows.append(spans)
    return rows


# ---------------------------------------------------------------- drawing
S = 512
SS = 2
R = S * SS


def px(x):
    return (x + 0.5) * R


def py(y):
    return (y + 0.5) * R


def silhouette_points(step=0.0025, scale_x=1.0, scale_y=1.0):
    pts = []
    x = -LX
    while x <= LX + 1e-9:
        pts.append((px(x), py(spine(x) - radius(x))))
        x += step
    x = LX
    while x >= -LX - 1e-9:
        pts.append((px(x), py(spine(x) + radius(x))))
        x -= step
    return pts


def mix(a, b, t):
    t = clamp(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def base_pixels():
    img = Image.new('RGB', (R, R), (96, 38, 46))
    pix = img.load()
    x0 = max(0, int(px(-LX)))
    x1 = min(R, int(px(LX)) + 1)
    y0 = max(0, int(py(-0.32)))
    y1 = min(R, int(py(0.32)) + 1)
    dark = (98, 38, 46)
    mid = (138, 56, 62)
    main = (176, 82, 84)
    light = (208, 122, 100)
    warm = (232, 164, 130)
    rust = (162, 88, 64)
    for yy in range(y0, y1):
        y = (yy + 0.5) / R - 0.5
        for xx in range(x0, x1):
            x = (xx + 0.5) / R - 0.5
            if not inside(x, y, -0.004):
                continue
            u = x / LX
            Rr = max(radius(x), 1e-4)
            v = clamp((y - spine(x)) / Rr, -1.0, 1.0)
            side = math.sqrt(max(0.0, 1.0 - v * v))
            # baked cylindrical volume: bright upper-left band, deeper edges/ends
            lightv = (0.14 + 0.86 * side) * (1.09 - 0.36 * max(0.0, v) + 0.06 * min(0.0, v)) * (1.0 - 0.38 * abs(u) ** 2.4)
            # soft specular band along the upper side
            spec = math.exp(-((v + 0.34) / 0.24) ** 2) * (0.55 + 0.45 * math.cos(u * 1.9))
            lightv += 0.22 * spec
            n = (
                0.5
                + 0.29 * math.sin(x * 15.3 + 1.7 * math.sin(y * 11.1 + 0.6))
                + 0.19 * math.sin(y * 23.0 - x * 7.0 + 2.4)
                + 0.12 * math.sin(x * 37.0 + y * 29.0 + 0.9)
                + 0.07 * math.sin(x * 91.0 - y * 73.0 + 1.8)
            )
            t = clamp(lightv * (0.84 + 0.28 * n))
            if t < 0.34:
                c = mix(dark, mid, t / 0.34)
            elif t < 0.60:
                c = mix(mid, main, (t - 0.34) / 0.26)
            elif t < 0.82:
                c = mix(main, light, (t - 0.60) / 0.22)
            else:
                c = mix(light, warm, (t - 0.82) / 0.18)
            # patchy maroon / rust mottling like roasted skin
            patch = (math.sin(x * 19.0 + 0.6) + math.sin(y * 15.0 - 1.1) + math.sin((x - y) * 10.0 + 0.3)) / 3.0
            if patch > 0.16:
                c = mix(c, dark, (patch - 0.16) * 0.62)
            elif patch < -0.20:
                c = mix(c, rust, (-patch - 0.20) * 0.50)
            # fine baked grain / pores (non-directional, no stripe ridges)
            grain = 0.5 + 0.5 * math.sin(x * 360.0 + 1.9 * math.sin(y * 270.0)) * math.sin(y * 330.0 - 1.4 * math.sin(x * 230.0))
            lum = 0.95 + 0.06 * (grain - 0.5) + 0.04 * (n - 0.5)
            pix[xx, yy] = (
                max(0, min(255, int(c[0] * lum))),
                max(0, min(255, int(c[1] * lum))),
                max(0, min(255, int(c[2] * lum))),
            )
    return img


def base_layer():
    base = base_pixels().convert('RGBA')
    mask = Image.new('L', (R, R), 0)
    ImageDraw.Draw(mask).polygon(silhouette_points(), fill=255)
    base.putalpha(mask)
    return base, mask


def detail_layer():
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    # soft broad top-left sheen
    sheen = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheen)
    sd.ellipse([px(-0.27), py(-0.145), px(0.02), py(-0.035)], fill=(255, 222, 196, 52))
    sheen = sheen.filter(ImageFilter.GaussianBlur(15 * SS))
    lay = Image.alpha_composite(lay, sheen)
    sd = ImageDraw.Draw(lay)
    sd.ellipse([px(-0.25), py(-0.125), px(-0.07), py(-0.075)], fill=(255, 240, 224, 70))
    # warm bounce near bottom
    bounce = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bounce)
    bd.ellipse([px(-0.14), py(0.075), px(0.24), py(0.15)], fill=(255, 170, 140, 34))
    bounce = bounce.filter(ImageFilter.GaussianBlur(14 * SS))
    lay = Image.alpha_composite(lay, bounce)
    # baked dark smudges
    smudge = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    sm = ImageDraw.Draw(smudge)
    random.seed(41)
    for _ in range(16):
        x = random.uniform(-0.37, 0.37)
        r = random.uniform(0.02, 0.05)
        y = spine(x) + random.uniform(-0.55, 0.55) * radius(x)
        sm.ellipse([px(x - r), py(y - r * 0.55), px(x + r), py(y + r * 0.55)], fill=(88, 34, 40, 46))
    smudge = smudge.filter(ImageFilter.GaussianBlur(5 * SS))
    lay = Image.alpha_composite(lay, smudge)
    d = ImageDraw.Draw(lay)
    # organic speckles / earth spots (irregular polygons instead of dots)
    random.seed(7)

    def blob_spot(cx, cy, r, col):
        pts = []
        for k in range(6):
            a = 2 * math.pi * k / 6 + random.uniform(-0.4, 0.4)
            rr = r * random.uniform(0.62, 1.2)
            pts.append((px(cx + math.cos(a) * rr * random.uniform(1.2, 1.9)), py(cy + math.sin(a) * rr * random.uniform(0.6, 1.0))))
        d.polygon(pts, fill=col)

    for _ in range(86):
        x = random.uniform(-LX * 0.93, LX * 0.93)
        Rr = radius(x)
        if Rr < 0.03:
            continue
        y = spine(x) + random.uniform(-0.86, 0.86) * Rr
        r = random.uniform(0.0025, 0.008) if random.random() < 0.85 else random.uniform(0.011, 0.018)
        a = int(random.uniform(40, 122))
        col = random.choice([(84, 38, 36, a), (100, 48, 40, a), (70, 32, 34, a), (120, 64, 46, a)])
        blob_spot(x, y, r, col)
    # light freckles
    for _ in range(38):
        x = random.uniform(-LX * 0.9, LX * 0.9)
        Rr = radius(x)
        if Rr < 0.03:
            continue
        y = spine(x) + random.uniform(-0.8, 0.8) * Rr
        r = random.uniform(0.002, 0.005)
        d.ellipse([px(x - r * 1.4), py(y - r * 0.9), px(x + r * 1.4), py(y + r * 0.9)], fill=(248, 205, 170, random.randint(34, 78)))
    # subtle skin wrinkle fibers
    random.seed(23)
    for i in range(22):
        x0 = random.uniform(-0.36, 0.28)
        Rr = radius(x0)
        if Rr < 0.04:
            continue
        y0 = spine(x0) + random.uniform(-0.76, 0.76) * Rr
        ln = random.uniform(0.05, 0.16)
        pts = []
        for k in range(10):
            tt = k / 9.0
            xx = x0 + ln * tt
            if abs(xx) >= LX:
                break
            yy = y0 + 0.010 * math.sin(tt * 5 + i * 1.7) + (spine(xx) - spine(x0)) * 0.9
            pts.append((px(xx), py(yy)))
        if len(pts) > 1:
            col = (90, 38, 38, random.randint(26, 58)) if i % 3 else (255, 214, 188, random.randint(22, 44))
            d.line(pts, fill=col, width=random.choice([1, 1, 2]))
    # tiny baked sheen glints
    for x, y, rx_, ry_, a in [(-0.16, -0.095, 0.045, 0.011, 110), (-0.24, -0.075, 0.03, 0.008, 80), (0.12, -0.10, 0.02, 0.006, 70)]:
        d.ellipse([px(x - rx_), py(y - ry_), px(x + rx_), py(y + ry_)], fill=(255, 236, 214, a))
    return lay.filter(ImageFilter.GaussianBlur(0.35 * SS))


def draw_burst(skin0, mask):
    """Paint the split-open state on top of the intact skin."""
    img = skin0.copy()
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    cx, cy = 0.012, -0.004
    rx, ry = 0.190, 0.092

    def blob(scale, wob_scale=1.0, steps=140, dx=0.0, dy=0.0):
        pts = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            w = 1.0 + wob_scale * (
                0.105 * math.sin(a * 5 + 1.2)
                + 0.065 * math.sin(a * 3 - 0.5)
                + 0.045 * math.sin(a * 8 + 0.8)
                + 0.028 * math.sin(a * 13 + 2.0)
            )
            x = cx + dx + rx * scale * w * math.cos(a)
            y = cy + dy + ry * scale * w * math.sin(a)
            pts.append((px(x), py(y)))
        return pts

    # warm heat glow around the opening
    glow = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.polygon(blob(1.38, 0.8), fill=(255, 196, 96, 62))
    glow = glow.filter(ImageFilter.GaussianBlur(10 * SS))
    img = Image.alpha_composite(img, glow)
    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)

    # dark maroon peeled skin rim
    d.polygon(blob(1.16, 1.0, dx=0.002, dy=0.004), fill=(92, 36, 38, 255))
    d.polygon(blob(1.09, 1.0, dx=0.001, dy=0.002), fill=(154, 68, 66, 255))
    d.polygon(blob(1.03, 1.0), fill=(232, 150, 120, 255))
    img = Image.alpha_composite(img, lay)

    # flesh interior painted with radial gradient + fibers
    flesh_mask = Image.new('L', (R, R), 0)
    ImageDraw.Draw(flesh_mask).polygon(blob(0.985, 1.0), fill=255)
    fm = flesh_mask.load()
    flesh = Image.new('RGB', (R, R), (255, 180, 60))
    fp = flesh.load()
    x0 = max(0, int(px(cx - rx * 1.35)))
    x1 = min(R, int(px(cx + rx * 1.35)) + 1)
    y0 = max(0, int(py(cy - ry * 1.35)))
    y1 = min(R, int(py(cy + ry * 1.35)) + 1)
    c_bright = (255, 224, 126)
    c_mid = (255, 178, 62)
    c_deep = (236, 133, 26)
    c_rim = (204, 104, 22)
    for yy in range(y0, y1):
        y = (yy + 0.5) / R - 0.5
        for xx in range(x0, x1):
            if fm[xx, yy] < 128:
                continue
            x = (xx + 0.5) / R - 0.5
            dxn, dyn = (x - cx) / rx, (y - cy) / ry
            dist = math.hypot(dxn, dyn)
            ang = math.atan2(dyn, dxn)
            col = mix(c_bright, c_mid, smoothstep(0.05, 0.55, dist))
            col = mix(col, c_deep, smoothstep(0.5, 0.9, dist))
            col = mix(col, c_rim, smoothstep(0.82, 1.02, dist))
            # radial sweet-potato fibers
            fiber = 0.5 + 0.5 * math.sin(ang * 26.0 + 2.2 * math.sin(dist * 9.0 + ang * 3.0))
            fiber2 = 0.5 + 0.5 * math.sin(ang * 47.0 - dist * 14.0 + 1.0)
            col = mix(col, (255, 238, 170), 0.16 * fiber * (0.4 + 0.6 * (1 - dist)))
            col = mix(col, (214, 118, 26), 0.12 * fiber2 * smoothstep(0.2, 0.95, dist))
            # soft center glow
            col = mix(col, (255, 240, 170), 0.22 * (1 - smoothstep(0.0, 0.42, dist)))
            # inner rim shadow cast from the upper-left peeled edge
            shadow = smoothstep(0.72, 1.0, dist) * (0.55 - 0.45 * math.sin(ang))
            col = mix(col, (188, 88, 20), 0.32 * clamp(shadow))
            # tiny roasted caramel specks
            sp = math.sin(x * 330.0 + math.sin(y * 210.0) * 2.0) * math.sin(y * 310.0 - x * 120.0)
            if sp > 0.86:
                col = mix(col, (198, 98, 22), 0.35)
            fp[xx, yy] = tuple(max(0, min(255, int(v))) for v in col)
    flesh = flesh.convert('RGBA')
    flesh.putalpha(flesh_mask)
    img = Image.alpha_composite(img, flesh)

    # glossy honey highlights + steam-like tiny glints on flesh
    over = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    od = ImageDraw.Draw(over)
    random.seed(19)
    for i in range(5):
        ang = random.uniform(0, 2 * math.pi)
        r = random.uniform(0.15, 0.62)
        x = cx + rx * r * math.cos(ang)
        y = cy + ry * r * math.sin(ang)
        wr = random.uniform(0.012, 0.032)
        hr = random.uniform(0.005, 0.011)
        od.ellipse([px(x - wr), py(y - hr), px(x + wr), py(y + hr)], fill=(255, 246, 208, random.randint(110, 180)))
    # bright moist streak across the center
    od.ellipse([px(cx - 0.075), py(cy - 0.036), px(cx + 0.02), py(cy - 0.012)], fill=(255, 248, 214, 170))
    od.ellipse([px(cx - 0.02), py(cy - 0.022), px(cx + 0.075), py(cy - 0.008)], fill=(255, 248, 214, 120))
    over = over.filter(ImageFilter.GaussianBlur(1.4 * SS))
    # clip overlay with flesh mask
    ov_alpha = over.getchannel('A')
    clipped = Image.composite(ov_alpha, Image.new('L', (R, R), 0), flesh_mask)
    over.putalpha(clipped)
    img = Image.alpha_composite(img, over)

    # skin flaps / cracks reaching out from the rim
    flaps = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    fd = ImageDraw.Draw(flaps)
    for ang, ln, wd in [(0.25, 1.5, 0.16), (1.15, 1.42, 0.12), (2.45, 1.55, 0.14), (3.55, 1.45, 0.12), (4.7, 1.5, 0.15), (5.75, 1.4, 0.13)]:
        ax, ay = math.cos(ang), math.sin(ang) * (ry / rx)
        nx, ny = -ay, ax
        # flap pointing inward from rim
        r_in = 0.72 * ln
        r_out = ln
        wide = wd * 0.5
        pts = [
            (cx + rx * r_out * ax, cy + ry * r_out * ay),
            (cx + rx * (r_out - 0.12) * ax + rx * wide * nx, cy + ry * (r_out - 0.12) * ay + ry * wide * ny),
            (cx + rx * r_in * ax, cy + ry * r_in * ay),
            (cx + rx * (r_out - 0.12) * ax - rx * wide * nx, cy + ry * (r_out - 0.12) * ay - ry * wide * ny),
        ]
        pts = [(px(x), py(y)) for x, y in pts]
        fd.polygon(pts, fill=(196, 96, 88, 235))
        edge = [pts[1], pts[2], pts[3]]
        fd.line(edge, fill=(238, 164, 136, 200), width=3)
    flaps = flaps.filter(ImageFilter.GaussianBlur(0.6 * SS))
    # clip flaps to original silhouette
    fa = Image.composite(flaps.getchannel('A'), Image.new('L', (R, R), 0), mask)
    flaps.putalpha(fa)
    img = Image.alpha_composite(img, flaps)

    # re-apply silhouette alpha
    img.putalpha(mask)
    return img


def make_thumb(skin0):
    canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    bbox = skin0.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    crop = skin0.crop(bbox)
    # rotate slightly for a sticker-like pose
    rot = crop.rotate(-16, resample=Image.BICUBIC, expand=True)
    rb = rot.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    rot = rot.crop(rb)
    target_w = int(S * 0.94)
    scale = target_w / rot.width
    nw, nh = target_w, max(1, int(rot.height * scale))
    rot = rot.resize((nw, nh), Image.LANCZOS)
    canvas.alpha_composite(rot, ((S - nw) // 2, (S - nh) // 2))
    return canvas


ANCHORS = [(-0.26, 0.0), (-0.15, -0.06), (0.0, -0.078), (0.15, -0.06), (0.26, 0.0), (-0.12, 0.062), (0.0, 0.07), (0.12, 0.062), (0.0, 0.0)]


def build_mold():
    """Match molds.js/inserts.js particle column format for pulp.js."""
    random.seed(100)
    pitch, pscale = 0.117, 0.342
    stamps, ins = [], []
    for row in range(-6, 7):
        for col in range(-12, 13):
            nx = pitch * (col + (0.5 if row & 1 else 0.0))
            ny = pitch * (row * 0.866)
            x, y = nx * pscale, ny * pscale
            if abs(x) > LX - 0.03:
                continue
            Rr = radius(x)
            if Rr <= 0.02 or abs(y - spine(x)) > 0.84 * Rr:
                continue
            d = math.hypot(x / (LX * 0.86), (y - spine(x)) / (RY * 0.9))
            if d < 0.32:
                h = 5
            elif d < 0.62:
                h = 4
            elif d < 0.86:
                h = 3
            else:
                h = 2
            # nearest anchor section
            sec = min(range(len(ANCHORS)), key=lambda i: (x - ANCHORS[i][0]) ** 2 + (y - ANCHORS[i][1]) ** 2)
            row_i = row + 13
            col_i = col + 12
            ij = row_i * 25 + col_i
            code = sec * 6 + (h - 2)
            stamps.append(ij + 675 * code)
            depth = clamp(0.105 + 0.235 * (1.0 - d) + random.uniform(-0.02, 0.02), 0.08, 0.36)
            seam = random.uniform(0.46, 0.86)
            ins.append((int(depth * 1024) << 8) | int(seam * 255))
    return stamps, ins


def main():
    verts0, tris, vol = build_mesh()
    verts2 = burst_verts(verts0)
    os.makedirs(os.path.join(ROOT, 'assets', 'models'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'assets', 'skins'), exist_ok=True)
    write_bin(os.path.join(ROOT, 'assets/models/sweetpotato0.bin'), verts0, tris)
    write_bin(os.path.join(ROOT, 'assets/models/sweetpotato2.bin'), verts2, tris)
    print('signed volume', round(vol, 6))

    stamps, ins = build_mold()
    with open(os.path.join(ROOT, 'sweetpotatoMold.js'), 'w') as f:
        f.write('// Generated by tooling/make_sweetpotato.py\nexport const mold = ' + repr(stamps).replace(' ', '') + '\n')
        f.write('export const inserts = ' + repr(ins).replace(' ', '') + '\n')
    print('mold stamps', len(stamps), 'particles', sum(2 + (s // 675) % 6 for s in stamps))

    spans = build_spans()
    js = '// Generated by tooling/make_sweetpotato.py\n// Horizontal hit spans, 128 rows.\nexport default ' + (
        '{"sweetpotato0":' + repr(spans).replace(' ', '') + ',"sweetpotato2":' + repr(spans).replace(' ', '') + '}\n'
    )
    with open(os.path.join(ROOT, 'sweetpotatoSpans.js'), 'w') as f:
        f.write(js)
    print('spans', os.path.join(ROOT, 'sweetpotatoSpans.js'))

    base, mask = base_layer()
    details = detail_layer()
    skin0 = Image.alpha_composite(base, details)
    skin0.putalpha(mask)
    skin2 = draw_burst(skin0, mask)

    out0 = skin0.resize((S, S), Image.LANCZOS)
    out2 = skin2.resize((S, S), Image.LANCZOS)
    out0.save(os.path.join(ROOT, 'assets/skins/sweetpotato0.png'))
    out2.save(os.path.join(ROOT, 'assets/skins/sweetpotato2.png'))
    thumb = make_thumb(out0)
    thumb.save(os.path.join(ROOT, 'assets/skins/sweetpotato_thumb.png'))
    print('skins saved')


if __name__ == '__main__':
    main()
