#!/usr/bin/env python3
"""Shared mesh/texture helpers for the procedural toy generators (requires Pillow)."""
import math, os, struct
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
    # 保证缩略图内容完全落在内切圆内：运行时圆形裁切直接用 drawImage 即可
    alpha = canvas.getchannel('A').load()
    maxr = 0.0
    for yy in range(S):
        for xx in range(S):
            if alpha[xx, yy] > 8:
                r = math.hypot((xx + 0.5) / S - 0.5, (yy + 0.5) / S - 0.5)
                if r > maxr:
                    maxr = r
    if maxr > 0.495:
        n = max(1, int(S * 0.495 / maxr))
        small = canvas.resize((n, n), Image.LANCZOS)
        canvas = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        canvas.alpha_composite(small, ((S - n) // 2, (S - n) // 2))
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

