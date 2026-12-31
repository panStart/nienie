#!/usr/bin/env python3
"""脆皮炸牛奶 (item 102): 原图投影皮肤 + 轮廓拟合网格 + 奶浆模具。

原图为用户选定的生成图（正上方俯视、纯白底）。皮肤直接投影原图，
爆浆态在中段画奶浆破口；网格沿长轴按轮廓宽度逐段拟合。
"""
import math, os, random
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
from foodlib import ROOT, R, clamp, smoothstep, mix, px, py, orient, write_bin, dent_front, finish, spans_from_mask

SRC = os.path.expanduser('~/workspace/imagine_media/media-generation-0-6ed642b3-5cdc-43c5-bae5-272ae4e3d513.webp')
# 目标轮廓包围盒（模型坐标 -0.5..0.5）：长条斜放，袋内按真实大小
BOX_W, BOX_H = 0.645, 0.826


def cutout():
    im = Image.open(SRC).convert('RGB')
    w, h = im.size
    src = im.load()
    alpha = Image.new('L', (w, h), 0)
    ap = alpha.load()
    for y in range(h):
        for x in range(w):
            r, g, b = src[x, y]
            # 白底：亮度高且饱和度低；金黄酥壳饱和度高
            sat = max(r, g, b) - min(r, g, b)
            a = clamp((sat - 14) / 46) * clamp((252 - min(r, g, b)) / 60 + 0.35)
            ap[x, y] = int(255 * clamp(a))
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.2))
    bbox = alpha.point(lambda v: 255 if v > 24 else 0).getbbox()
    crop = im.crop(bbox)
    amask = alpha.crop(bbox)
    # 去白边：边缘像素向酥壳色靠拢
    crop = ImageEnhance.Color(crop).enhance(1.06)
    crop = ImageEnhance.Contrast(crop).enhance(1.03)
    rgba = crop.convert('RGBA')
    rgba.putalpha(amask)
    # 等比放入目标包围盒，居中
    tw, th = int(BOX_W * R), int(BOX_H * R)
    scale = min(tw / rgba.width, th / rgba.height)
    nw, nh = max(1, int(rgba.width * scale)), max(1, int(rgba.height * scale))
    rgba = rgba.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    canvas.alpha_composite(rgba, ((R - nw) // 2, (R - nh) // 2))
    mask = canvas.getchannel('A')
    return canvas, mask


def axis_of(mask):
    """轮廓主轴（PCA）：返回中心、长轴单位向量、投影范围。"""
    small = mask.resize((256, 256), Image.LANCZOS)
    pts = []
    sp = small.load()
    for y in range(256):
        for x in range(256):
            if sp[x, y] > 128:
                pts.append((x / 256 - 0.5, y / 256 - 0.5))
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    sxx = sum((p[0] - cx) ** 2 for p in pts)
    syy = sum((p[1] - cy) ** 2 for p in pts)
    sxy = sum((p[0] - cx) * (p[1] - cy) for p in pts)
    th = 0.5 * math.atan2(2 * sxy, sxx - syy)
    ux, uy = math.cos(th), math.sin(th)
    if uy < 0:
        ux, uy = -ux, -uy
    us = [(p[0] - cx) * ux + (p[1] - cy) * uy for p in pts]
    return (cx, cy), (ux, uy), (min(us), max(us)), pts


def profile(mask):
    """沿长轴分段量半宽与中心偏移。"""
    (cx, cy), (ux, uy), (u0, u1), pts = axis_of(mask)
    vx, vy = -uy, ux
    nb = 41
    half = [0.0] * nb
    off = [0.0] * nb
    lo = [9.0] * nb
    hi = [-9.0] * nb
    for x, y in pts:
        u = (x - cx) * ux + (y - cy) * uy
        v = (x - cx) * vx + (y - cy) * vy
        i = min(nb - 1, max(0, int((u - u0) / (u1 - u0) * nb)))
        lo[i] = min(lo[i], v)
        hi[i] = max(hi[i], v)
    for i in range(nb):
        if hi[i] > lo[i]:
            half[i] = (hi[i] - lo[i]) / 2
            off[i] = (hi[i] + lo[i]) / 2
    # 平滑
    for _ in range(2):
        half = [sum(half[max(0, i - 1):i + 2]) / len(half[max(0, i - 1):i + 2]) for i in range(nb)]
        off = [sum(off[max(0, i - 1):i + 2]) / len(off[max(0, i - 1):i + 2]) for i in range(nb)]
    return (cx, cy), (ux, uy), (u0, u1), half, off


def mesh(mask, burst=False):
    (cx, cy), (ux, uy), (u0, u1), half, off = profile(mask)
    vx, vy = -uy, ux
    nb = len(half)
    NV = 30
    verts, rings = [], []
    # 两端极点
    def point(u, v, z):
        return [cx + ux * u + vx * v, cy + uy * u + vy * v, z]
    verts.append(point(u0, off[0], 0.0))
    for i in range(nb):
        u = u0 + (u1 - u0) * (i + 0.5) / nb
        wdt = max(0.012, half[i] * 0.985)
        thick = 0.028 + 0.052 * clamp(wdt / 0.16)
        ids = []
        for j in range(NV):
            th = 2 * math.pi * j / NV
            v = off[i] + wdt * math.cos(th)
            z = thick * math.sin(th)
            if z > 0:  # 正面微鼓、带酥壳颗粒起伏
                z *= 1.18 + 0.05 * math.sin(u * 90 + th * 3)
            ids.append(len(verts))
            verts.append(point(u, v, z))
        rings.append(ids)
    verts.append(point(u1, off[-1], 0.0))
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
    verts, tris, _ = orient(verts, tris)
    if burst:
        verts = dent_front(verts, cx, cy, 0.15, 0.21, 0.11, rim_push=0.007, rim_z=0.012, zmin=0.02)
    return verts, tris


def burst_art(skin0, mask):
    img = skin0.copy()
    (cx, cy), (ux, uy), (u0, u1), half, off = profile(mask)
    vx, vy = -uy, ux
    rnd = random.Random(102)

    def blob(cu, length, width, wob=1.0, steps=120):
        pts = []
        for k in range(steps):
            a = 2 * math.pi * k / steps
            w = 1 + wob * (0.10 * math.sin(a * 5 + 0.7) + 0.06 * math.sin(a * 3 - 1.1) + 0.04 * math.sin(a * 8 + 2.0))
            u = cu + length * w * math.cos(a)
            v = width * w * math.sin(a)
            x = cx + ux * u + vx * v
            y = cy + uy * u + vy * v
            pts.append((px(x), py(y)))
        return pts

    lay = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)
    # 破口：焦香酥壳边 ->  pale 酥屑 -> 香甜奶浆
    d.polygon(blob(0.0, 0.228, 0.100), fill=(190, 112, 38, 255))
    d.polygon(blob(0.0, 0.219, 0.093), fill=(246, 220, 164, 255))
    d.polygon(blob(0.0, 0.206, 0.084), fill=(255, 248, 226, 255))
    # 奶浆内层光影（同色系叠层，不用透明层模糊以免发灰）
    d.polygon(blob(-0.02, 0.158, 0.060), fill=(255, 251, 234, 255))
    d.polygon(blob(0.06, 0.098, 0.042), fill=(255, 242, 210, 255))
    d.polygon(blob(-0.07, 0.082, 0.034), fill=(255, 254, 246, 255))
    # 奶浆高光与流淌感
    gloss = Image.new('RGBA', (R, R), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    for cu, ln, wd, al in [(-0.08, 0.075, 0.020, 190), (0.05, 0.055, 0.015, 150), (0.13, 0.035, 0.010, 120)]:
        gd.polygon(blob(cu, ln, wd, wob=0.4, steps=60), fill=(255, 255, 250, al))
    lay = Image.alpha_composite(lay, gloss)
    # 破口周边酥屑
    cd = ImageDraw.Draw(lay)
    for _ in range(90):
        a = rnd.uniform(0, 2 * math.pi)
        rr = rnd.uniform(0.92, 1.22)
        u = 0.225 * rr * math.cos(a)
        v = 0.100 * rr * math.sin(a)
        x = cx + ux * u + vx * v
        y = cy + uy * u + vy * v
        s = rnd.uniform(2.5, 6.5)
        tone = rnd.choice([(214, 138, 44), (238, 176, 80), (250, 222, 168), (176, 104, 30)])
        cd.ellipse([px(x) - s, py(y) - s * 0.7, px(x) + s, py(y) + s * 0.7], fill=tone + (235,))
    # 只落在轮廓内
    lay.putalpha(Image.composite(lay.getchannel('A'), Image.new('L', (R, R), 0), mask))
    img = Image.alpha_composite(img, lay)
    img.putalpha(mask)
    return img


def make_mold(mask):
    random.seed(102)
    pitch, pscale = 0.117, 0.342
    (cx, cy), (ux, uy), (u0, u1), half, off = profile(mask)
    anchors = []
    for k in range(8):
        u = u0 + (u1 - u0) * (k + 0.5) / 8
        i = min(len(half) - 1, int((u - u0) / (u1 - u0) * len(half)))
        anchors.append((cx + ux * u - uy * off[i], cy + uy * u + ux * off[i]))
    mp = mask.load()
    stamps, ins = [], []
    for row in range(-10, 11):
        for col in range(-10, 11):
            nx = pitch * (col + (0.5 if row & 1 else 0.0))
            ny = pitch * (row * 0.866)
            x, y = nx * pscale, ny * pscale
            # 轮廓内且离边有余量
            ok = True
            for dx, dy in [(0, 0), (0.035, 0), (-0.035, 0), (0, 0.035), (0, -0.035)]:
                ix, iy = int(px(x + dx)), int(py(y + dy))
                if not (0 <= ix < R and 0 <= iy < R) or mp[ix, iy] < 200:
                    ok = False
                    break
            if not ok:
                continue
            u = (x - cx) * ux + (y - cy) * uy
            v = (x - cx) * -uy + (y - cy) * ux
            i = min(len(half) - 1, max(0, int((u - u0) / (u1 - u0) * len(half))))
            dloc = abs(v - off[i]) / max(0.02, half[i])
            h = 5 if dloc < 0.38 else 4 if dloc < 0.72 else 3
            sec = min(range(8), key=lambda k: (x - anchors[k][0]) ** 2 + (y - anchors[k][1]) ** 2)
            ij = (row + 13) * 25 + (col + 12)
            stamps.append(ij + 675 * (sec * 6 + h - 2))
            depth = clamp(0.13 + 0.20 * (1 - dloc) + random.uniform(-0.02, 0.02), 0.09, 0.36)
            seam = random.uniform(0.44, 0.84)
            ins.append((int(depth * 1024) << 8) | int(seam * 255))
    return stamps, ins


def main():
    print('friedmilk:')
    skin0, mask = cutout()
    skin2 = burst_art(skin0, mask)
    v0, t0 = mesh(mask, False)
    v2, t2 = mesh(mask, True)
    write_bin(os.path.join(ROOT, 'assets/models/friedmilk0.bin'), v0, t0)
    write_bin(os.path.join(ROOT, 'assets/models/friedmilk2.bin'), v2, t2)
    finish(skin0, mask, os.path.join(ROOT, 'assets/skins/friedmilk0.png'),
           os.path.join(ROOT, 'assets/skins/friedmilk_thumb.png'))
    finish(skin2, mask, os.path.join(ROOT, 'assets/skins/friedmilk2.png'))
    spans = spans_from_mask(mask)
    with open(os.path.join(ROOT, 'friedmilkSpans.js'), 'w') as f:
        f.write('// Generated by tooling/make_friedmilk.py\n// Horizontal hit spans, 128 rows.\n')
        f.write('export default {"friedmilk0":' + repr(spans).replace(' ', '') +
                ',"friedmilk2":' + repr(spans).replace(' ', '') + '}\n')
    stamps, ins = make_mold(mask)
    with open(os.path.join(ROOT, 'friedmilkMold.js'), 'w') as f:
        f.write('// Generated by tooling/make_friedmilk.py\nexport const mold = ' + repr(stamps).replace(' ', '') + '\n')
        f.write('export const inserts = ' + repr(ins).replace(' ', '') + '\n')
    print('  spans friedmilkSpans.js mold stamps', len(stamps))


if __name__ == '__main__':
    main()
