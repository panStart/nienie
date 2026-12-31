import { safeBox } from './safe.js'
import { thumbForItem } from './toyMeta.js'

// 樱花粉风格（对齐参考项目 vc_nienie 布局）：格子桌布 + 顶部品牌/圆钮 + 主体居中 + 底部缩略图导航。
const palettes = [
  ['#fce3ea', '#fff4f7', '#ffd2dd', '#ff5d7e', '#6b3548'],
  ['#fce3ea', '#fff4f7', '#ffd2dd', '#ff5d7e', '#6b3548'],
  ['#fce3ea', '#fff4f7', '#ffd2dd', '#ff5d7e', '#6b3548'],
  ['#fce3ea', '#fff4f7', '#ffd2dd', '#ff5d7e', '#6b3548'],
  ['#fce3ea', '#fff4f7', '#ffd2dd', '#ff5d7e', '#6b3548'],
]
// 与 renderer.js 的主体倾斜一致：CSS rotate(-6deg)
const TILT = (-6 * Math.PI) / 180
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)

export function makePaper(view) {
  const paper = view.paper
  let c = view.context2d,
    list = null,
    listSurface = null
  let font = "'PingFang SC', 'HarmonyOS Sans SC', 'MiSans', 'Noto Sans SC', 'Microsoft YaHei', sans-serif",
    scale = 1,
    box,
    top,
    left,
    w,
    h,
    ink,
    hot,
    buttons = [],
    clip = null,
    loc = null,
    H = 600,
    safeTop = 0,
    safeBottom = 600,
    helpOpen = false,
    bgCache = null,
    bgKey = ''

  function layout(width, height, snap, scene) {
    w = width
    h = height
    box = safeBox(width, height, snap, scene)
    scale = Math.max(0.1, Math.min(width / 320, height / 640))
    H = height / scale
    top = 0
    left = (width - 320 * scale) / 2
    safeTop = Math.max(0, box.top / scale)
    safeBottom = Math.min(H, box.bottom / scale)
    if (safeBottom - safeTop < 420) {
      safeTop = Math.min(safeTop, H * 0.14)
      safeBottom = Math.max(safeBottom, H * 0.82)
    }
  }

  // ---------- 基础图元 ----------
  function roundPath(x, y, width, height, r) {
    r = Math.min(r, width / 2, height / 2)
    c.beginPath()
    c.moveTo(x + r, y)
    c.arcTo(x + width, y, x + width, y + height, r)
    c.arcTo(x + width, y + height, x, y + height, r)
    c.arcTo(x, y + height, x, y, r)
    c.arcTo(x, y, x + width, y, r)
    c.closePath()
  }

  // 抖音容器 2D 上下文不支持 clip()：用内缩下半圆角描边替代裁剪后的大圆弧高光
  function lowerRim(x, y, width, height, color, lw = 2, inset = 1.4) {
    const r = Math.max(0, height / 2 - inset)
    const l = x + inset,
      rt = x + width - inset,
      b = y + height - inset,
      mid = y + height / 2
    c.save()
    c.strokeStyle = color
    c.lineWidth = lw
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(l, mid)
    c.lineTo(l, b - r)
    c.arcTo(l, b, l + r, b, r)
    c.lineTo(rt - r, b)
    c.arcTo(rt, b, rt, b - r, r)
    c.lineTo(rt, mid)
    c.stroke()
    c.restore()
  }

  function rect(x, y, width, height, r, fill, stroke, lw = 1) {
    roundPath(x, y, width, height, r)
    c.fillStyle = fill
    c.fill()
    if (stroke) {
      c.lineWidth = lw
      c.strokeStyle = stroke
      c.stroke()
    }
  }

  function disk(x, y, r, color) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, 6.284)
    c.fill()
  }

  function ring(x, y, r, color, lw = 1.5) {
    c.beginPath()
    c.arc(x, y, r, 0, 6.284)
    c.strokeStyle = color
    c.lineWidth = lw
    c.stroke()
  }

  function line(x, y, u, v, col, lw = 2) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.strokeStyle = col
    c.lineWidth = lw
    c.lineCap = 'round'
    c.stroke()
  }

  function setType(size, weight = 500, align = 'center') {
    c.font = weight + ' ' + size + 'px ' + font
    c.textAlign = align
    c.textBaseline = 'middle'
  }

  function text(s, x, y, size, color = ink, align = 'center', weight = 500, max = 312) {
    size = size < 14 ? size + 1.8 : size < 16 ? size + 1 : size
    c.font = weight + ' ' + size + 'px ' + font
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(String(s), x, y, max)
  }

  // ---------- 图标 ----------
  function heart(x, y, r, color) {
    c.save()
    c.translate(x, y)
    c.scale(r, r)
    c.fillStyle = color
    c.beginPath()
    c.moveTo(0, 0.83)
    c.bezierCurveTo(-2, -0.42, -0.68, -1.46, 0, -0.56)
    c.bezierCurveTo(0.68, -1.46, 2, -0.42, 0, 0.83)
    c.closePath()
    c.fill()
    c.restore()
  }

  function spark(x, y, r, color, spin = 0) {
    c.save()
    c.translate(x, y)
    c.rotate(spin)
    c.beginPath()
    c.moveTo(0, -r)
    for (let i = 0; i < 4; i++) {
      c.quadraticCurveTo(r * 0.13, -r * 0.13, r, 0)
      c.rotate(Math.PI / 2)
    }
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.restore()
  }

  function paw(x, y, r, color) {
    disk(x, y + r * 0.24, r * 0.58, color)
    for (const [a, b] of [
      [-0.77, -0.23],
      [-0.31, -0.76],
      [0.31, -0.76],
      [0.77, -0.23],
    ])
      disk(x + a * r, y + b * r, r * 0.265, color)
  }

  // 参考项目 #reset 的 SVG 路径（32x32 视框）
  const resetPath = new Path2D('M5.5 14A11 11 0 1 1 8 24M5 5v9h9')
  function drawResetIcon(x, y, color, r = 6.5, lw = 2) {
    const s = (r * 2) / 32
    c.save()
    c.translate(x - 16 * s, y - 16 * s)
    c.scale(s, s)
    c.strokeStyle = color
    c.lineWidth = lw / s
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke(resetPath)
    c.restore()
  }

  function drawNextIcon(x, y, color, lw = 2.1) {
    line(x - 3, y - 5.5, x + 3, y, color, lw)
    line(x + 3, y, x - 3, y + 5.5, color, lw)
  }

  function drawUpIcon(x, y, color) {
    line(x - 5, y + 2, x, y - 3, color)
    line(x, y - 3, x + 5, y + 2, color)
  }

  // 参考项目的手型提示图标（28x28 视框）
  const handPath = new Path2D(
    'M8 13V6a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 0 1 4 1v4c0 5-3 8-8 8h-1q-4 0-7-4l-5-6q-1-3 2-3l3 2Z',
  )
  const handLines = new Path2D('M4 8H2m3-4L3 2m12 2 2-2')
  function drawHand(x, y, size, color = '#a8567a') {
    c.save()
    c.translate(x, y)
    c.rotate(-0.32)
    c.scale(size / 28, size / 28)
    c.translate(-14, -14)
    c.fillStyle = '#fff7f9'
    c.fill(handPath)
    c.strokeStyle = color
    c.lineWidth = 2.2
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke(handPath)
    c.lineWidth = 1.9
    c.stroke(handLines)
    c.restore()
  }

  // ---------- 通用按钮（图鉴/编辑等页面） ----------
  function button(id, name, x, y, bw, bh, style = 'light', icon = '') {
    const primary = style === 'bold' || style === 'accent',
      lit = style === 'selected',
      r = Math.min(bh * 0.5, 22)
    const gloss = (gx, gy, gw, gh, alpha) =>
      rect(gx + gw * 0.08, gy, gw * 0.84, Math.max(2, gh * 0.16), gh * 0.08, 'rgba(255,255,255,' + alpha + ')')
    if (primary) {
      // 立体主按钮：投影 + 深色厚度 + 上浅下深渐变面 + 顶部高光
      rect(x, y + 3.6, bw, bh + 0.6, r, 'rgba(170,55,95,0.3)')
      rect(x, y + 2.0, bw, bh, r, '#d94f7a88')
      rect(x + 1, y + 1.0, bw - 2, bh, r, '#c93e69')
      const g = c.createLinearGradient(0, y, 0, y + bh)
      g.addColorStop(0, '#ffa9bd')
      g.addColorStop(0.55, '#ff87a2')
      g.addColorStop(1, '#ff5c82')
      rect(x, y, bw, bh, r, g)
      gloss(x, y + 2.4, bw, bh, 0.5)
    } else if (lit) {
      rect(x, y + 3.0, bw, bh, r, 'rgba(190,85,120,0.28)')
      rect(x, y + 1.8, bw, bh, r, '#e08aa5')
      const g = c.createLinearGradient(0, y, 0, y + bh)
      g.addColorStop(0, '#fff4f8')
      g.addColorStop(1, '#ffc6d4')
      rect(x, y, bw, bh, r, g, '#ff5d7e', 1.8)
      gloss(x, y + 2.6, bw, bh, 0.65)
    } else {
      rect(x, y + 3.0, bw, bh, r, 'rgba(190,85,120,0.22)')
      rect(x, y + 1.8, bw, bh, r, '#e3a3b8')
      const g = c.createLinearGradient(0, y, 0, y + bh)
      g.addColorStop(0, '#ffffff')
      g.addColorStop(1, '#ffe9ef')
      rect(x, y, bw, bh, r, g, '#f0b5c6', 1.2)
      gloss(x, y + 2.6, bw, bh, 0.65)
    }
    const col = primary ? '#fffbfc' : ink
    const size = bh < 37 ? 13 : bw < 95 ? 15 : bh >= 46 ? 17 : 16
    setType(size, 800)
    const max = bw - (icon ? 34 : 10)
    const tw = Math.min(c.measureText(name).width, max)
    const total = tw + (icon ? 18 : 0)
    const startX = x + (bw - total) / 2
    if (icon) {
      const ox = startX + 7,
        oy = y + bh * 0.5
      if (icon === 'heart') heart(ox, oy, 8, col)
      if (icon === 'spark') spark(ox, oy, 8.5, col, 0.24)
      if (icon === 'paw') paw(ox, oy, 7.5, col)
      if (icon === 'reset') drawResetIcon(ox, oy, col, 6.2, 2)
      if (icon === 'next') drawNextIcon(ox, oy, col)
      if (icon === 'up') drawUpIcon(ox, oy, col)
    }
    c.font = 800 + ' ' + size + 'px ' + font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = col
    c.fillText(String(name), startX + total - tw / 2, y + bh * 0.5 + 0.5, max)
    hit(id, x, y, bw, bh)
  }

  // ---------- 命中 ----------
  function hit(id, x, y, bw, bh) {
    const d = Math.max(44, (w * 44) / (360 * scale))
    buttons.push({
      id,
      clip,
      x: x + bw * 0.5,
      y: y + bh * 0.5,
      w: Math.max(bw, d),
      h: Math.max(bh, d),
    })
  }

  function command(p) {
    const found = buttons.filter(
      (b) =>
        (!b.clip || (p.y >= b.clip.top && p.y < b.clip.bottom)) &&
        Math.abs(p.x - b.x) <= b.w * 0.5 &&
        Math.abs(p.y - b.y) <= b.h * 0.5,
    )
    found.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
    return found[0]?.id
  }

  // ---------- 背景 ----------
  function backgroundImage() {
    const bg = view.images?.background
    return bg && bg.complete && bg.naturalWidth ? bg : null
  }
  function paintBackground(pal, g) {
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalAlpha = 1
    const bg = backgroundImage()
    if (bg) {
      // 使用樱花粉格子背景图：等比 cover 铺满画布，多余部分居中裁掉，避免非等比拉伸变形
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      const W = paper.width,
        H = paper.height,
        iw = bg.naturalWidth,
        ih = bg.naturalHeight,
        s = Math.max(W / iw, H / ih),
        sw = W / s,
        sh = H / s
      g.drawImage(bg, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, W, H)
      return
    }
    // 图片未就绪时的兜底：按原样式程序化绘制格子桌布与中央柔光
    g.setTransform(paper.width / w, 0, 0, paper.height / h, 0, 0)
    g.fillStyle = pal[0]
    g.fillRect(0, 0, w, h)
    const grid = Math.max(24, Math.min(68, w * 0.085))
    g.fillStyle = 'rgba(255,160,195,0.16)'
    for (let row = 0; row * grid < h; row += 2) g.fillRect(0, row * grid, w, grid)
    for (let col = 0; col * grid < w; col += 2) g.fillRect(col * grid, 0, grid, h)
    g.save()
    g.translate(w * 0.5, h * 0.44)
    g.scale(w * 0.53, h * 0.68)
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, '#fff3f6')
    glow.addColorStop(0.08, '#fff3f6')
    glow.addColorStop(0.53, '#fff2f5bb')
    glow.addColorStop(1, '#fff2f500')
    g.fillStyle = glow
    g.fillRect(-3, -3, 6, 6)
    g.restore()
    g.globalAlpha = 1
  }

  function begin(theme) {
    list = null
    view.hideRows?.()
    const pal = palettes[theme] || palettes[0]
    ink = pal[4]
    hot = pal[3]
    buttons = []
    loc = null
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalAlpha = 1
    if (backgroundImage()) paintBackground(pal, c)
    else {
      // 静态兜底背景只在尺寸/主题变化时重绘一次，其余帧直接贴图
      const key = w + ',' + h + ',' + theme + ',' + paper.width + ',' + paper.height
      if (!bgCache) bgCache = document.createElement('canvas')
      if (key !== bgKey) {
        bgCache.width = paper.width
        bgCache.height = paper.height
        paintBackground(pal, bgCache.getContext('2d'))
        bgKey = key
      }
      c.drawImage(bgCache, 0, 0)
    }
    c.setTransform(paper.width / w, 0, 0, paper.height / h, 0, 0)
    c.translate(left, top)
    c.scale(scale, scale)
  }

  // ---------- 布局 ----------
  function playLayout() {
    const topY = safeTop,
      botY = safeBottom,
      navY = botY - 16 - 40,
      hintY = navY - 26,
      areaTop = topY + 94,
      areaBottom = hintY - 52,
      // 袋框各款统一：约占屏宽 78%（320 * bagFrac），比之前 301 收紧一圈，袋内不再空荡
      bagSize = Math.max(140, Math.min(250, areaBottom - areaTop)),
      cy = (areaTop + areaBottom) / 2,
      // 装袋开关：放在中间模型正下方居中（袋体旋转 6° 后最低角约为半对角线 1.1 倍）
      toggleY = Math.min(areaBottom - 28, cy + (bagSize / 2) * 1.1 + 8)
    return { topY, botY, navY, hintY, areaTop, areaBottom, bagSize, cy, toggleY }
  }

  // ---------- 品牌与页眉（「咔滋捏捏」裂壳团子：立体果冻麻薯 + 裂开的脆糖壳 + 有层次的双色贴纸字） ----------
  // 开场动画：先完好闭合，停顿片刻后脆壳慢慢裂开、流蜜涌出；结束后保持最终裂开状态
  let logoAt = 0
  const LOGO_HOLD = 380,
    LOGO_DUR = 1350,
    LOGO_TAIL = 120
  function logoProgress() {
    if (!logoAt) return 0
    const p = (performance.now() - logoAt - LOGO_HOLD) / LOGO_DUR
    return Math.max(0, Math.min(1, p))
  }
  function logoAnimating() {
    return logoAt > 0 && performance.now() - logoAt < LOGO_HOLD + LOGO_DUR + LOGO_TAIL
  }
  function startLogo(now = performance.now()) {
    logoAt = now
  }
  function drawLogo(x, cy) {
    const p = logoProgress()
    c.save()
    c.translate(x, cy)
    c.rotate(-0.06)
    // 裂壳团子图标（立体版：贴纸厚边 + 投影 + 果冻渐变与高光）
    c.save()
    c.translate(15, 1)
    c.rotate(-0.06)
    c.scale(1.07, 1.07)
    // 落影
    c.save()
    c.fillStyle = 'rgba(150,55,95,0.28)'
    c.beginPath()
    c.ellipse(0.6, 13.6, 12.2, 3.2, 0, 0, 6.284)
    c.fill()
    c.restore()
    // 白色贴纸外描边（带粉色厚底边）
    c.save()
    c.translate(0.8, 1.8)
    c.fillStyle = '#efc9d6'
    c.beginPath()
    c.ellipse(0, 1.0, 13.9, 12.8, 0, 0, 6.284)
    c.fill()
    c.beginPath()
    c.ellipse(0, -4.0, 13.0, 9.6, 0, 0, 6.284)
    c.fill()
    c.restore()
    c.beginPath()
    c.ellipse(0, 1.0, 13.9, 12.8, 0, 0, 6.284)
    c.fillStyle = '#fff8fa'
    c.fill()
    c.beginPath()
    c.ellipse(0, -4.0, 13.0, 9.6, 0, 0, 6.284)
    c.fillStyle = '#fff8fa'
    c.fill()
    // 麻薯身体：底部厚度 + 径向果冻渐变
    c.beginPath()
    c.ellipse(0.5, 3.4, 11.8, 10.7, 0, 0, 6.284)
    c.fillStyle = '#cc466b'
    c.fill()
    const bg = c.createRadialGradient(-4.4, -0.6, 1.2, 0, 1.6, 13.6)
    bg.addColorStop(0, '#ffd9e0')
    bg.addColorStop(0.45, '#ff92a6')
    bg.addColorStop(1, '#ef4f77')
    c.beginPath()
    c.ellipse(0, 1.6, 11.7, 10.7, 0, 0, 6.284)
    c.fillStyle = bg
    c.fill()
    c.strokeStyle = '#8a3f55'
    c.lineWidth = 1.3
    c.stroke()
    // 底部内缘暗面
    c.beginPath()
    c.arc(0, 1.6, 10.3, Math.PI * 0.2, Math.PI * 0.8)
    c.strokeStyle = 'rgba(196,44,86,0.35)'
    c.lineWidth = 1.9
    c.lineCap = 'round'
    c.stroke()
    // 左侧果冻高光与光点
    c.beginPath()
    c.ellipse(-6.6, 1.0, 2.0, 3.6, 0.25, 0, 6.284)
    c.fillStyle = 'rgba(255,255,255,0.52)'
    c.fill()
    disk(-7.7, 3.8, 0.85, 'rgba(255,255,255,0.68)')
    // 表情
    disk(-3.6, 2.8, 1.25, '#5c2a3d')
    disk(3.6, 2.8, 1.25, '#5c2a3d')
    disk(-4.0, 2.4, 0.38, 'rgba(255,255,255,0.88)')
    disk(3.2, 2.4, 0.38, 'rgba(255,255,255,0.88)')
    c.beginPath()
    c.arc(0, 3.6, 2.2, 0.28 * Math.PI, 0.72 * Math.PI)
    c.strokeStyle = '#5c2a3d'
    c.lineWidth = 1.25
    c.lineCap = 'round'
    c.stroke()
    disk(-6.4, 4.6, 1.35, 'rgba(255,150,170,0.85)')
    disk(6.4, 4.6, 1.35, 'rgba(255,150,170,0.85)')
    // 动画分段：轻微停顿 -> 出现裂纹 -> 脆壳向两侧慢慢裂开、流蜜涌出 -> 碎粒弹出
    const ss = (a, b, x) => {
        const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
        return t * t * (3 - 2 * t)
      },
      open = ss(0.08, 0.94, p),
      crack = ss(0.01, 0.2, p) * (1 - ss(0.28, 0.6, p)),
      honeyA = ss(0.05, 0.28, p),
      crumbP = ss(0.5, 0.98, p),
      glint = Math.sin(Math.PI * ss(0.1, 0.78, p))
    // 裂口里的流蜜夹心（随裂开逐渐涌出）
    if (honeyA > 0.01) {
      c.save()
      c.translate(0, -6.6)
      c.scale(0.34 + 0.66 * open, 0.58 + 0.42 * open)
      c.translate(0, 6.6)
      c.globalAlpha = honeyA
      const honey = c.createRadialGradient(-0.4, -8.2, 0.5, 0, -6.6, 7.4)
      honey.addColorStop(0, '#fff6c2')
      honey.addColorStop(0.5, '#ffd166')
      honey.addColorStop(1, '#ffad3d')
      c.beginPath()
      c.moveTo(-2.6, -12.6)
      c.lineTo(-1.0, -10.2)
      c.lineTo(-3.6, -8.6)
      c.lineTo(-1.4, -6.4)
      c.lineTo(-2.6, -3.8)
      c.lineTo(-0.8, -1.6)
      c.lineTo(1.0, -3.2)
      c.lineTo(0.4, -5.8)
      c.lineTo(3.2, -7.4)
      c.lineTo(1.2, -9.8)
      c.lineTo(2.8, -12.8)
      c.closePath()
      c.fillStyle = honey
      c.fill()
      c.strokeStyle = '#d98a2e'
      c.lineWidth = 0.95
      c.lineJoin = 'round'
      c.stroke()
      // 流蜜高光与小蜜滴（蜜滴随裂开鼓起）
      c.beginPath()
      c.ellipse(-0.6, -9.4, 1.2, 2.1, -0.2, 0, 6.284)
      c.fillStyle = 'rgba(255,255,255,0.7)'
      c.fill()
      const dp = 0.25 + 0.75 * open
      disk(0.1, -2.3, 1.15 * dp, '#ffd166')
      disk(-0.2, -2.65, 0.38 * dp, 'rgba(255,255,255,0.85)')
      c.restore()
    }
    // 脆糖壳左右两片：闭合时沿中心锯齿缝拼合，裂开时内缘向两侧滑开
    const seam = [
        [0.3, -12.2],
        [-0.7, -9.8],
        [0.8, -8.4],
        [-0.7, -6.2],
        [0.6, -4.4],
        [-0.4, -2.2],
        [0, -1.5],
      ],
      leftOpen = [
        [-2.2, -12.0],
        [-3.6, -9.6],
        [-1.6, -8.4],
        [-3.2, -6.0],
        [-1.4, -4.4],
        [-2.4, -2.0],
        [-6.0, -1.4],
      ],
      rightOpen = leftOpen.map(([ix, iy]) => [-ix, iy])
    const shellInner = (dir) => {
      const fin = dir > 0 ? rightOpen : leftOpen
      // 闭合时给两半留 0.3 的重叠量避免拼缝漏底色，随裂开消失
      const overlap = (1 - open) * 0.3 * -dir
      return seam.map((pt, i) => [
        pt[0] + (fin[i][0] - pt[0]) * open + overlap,
        pt[1] + (fin[i][1] - pt[1]) * open,
      ])
    }
    // 只填充整片轮廓；外轮廓单独描边，内缘锯齿在闭合时不描边，保证“没裂开”时是一整块脆壳
    const shellPath = (dir, inner = shellInner(dir)) => {
      c.beginPath()
      c.moveTo(dir * 11.2, -2.2)
      c.quadraticCurveTo(dir * 11.8, -10.2, dir * 4.8, -12.6)
      c.quadraticCurveTo(dir * 2.8, -13.2, inner[0][0], inner[0][1])
      for (let i = 1; i < inner.length; i++) c.lineTo(inner[i][0], inner[i][1])
      c.closePath()
    }
    c.save()
    c.translate(0.4, 1.9)
    c.fillStyle = '#c56f3e'
    shellPath(1)
    c.fill()
    shellPath(-1)
    c.fill()
    c.restore()
    const shellFill = (dir) => {
      const inner = shellInner(dir)
      const g = c.createLinearGradient(0, -13.2, 0, -1.2)
      g.addColorStop(0, '#fff4d6')
      g.addColorStop(0.5, '#ffd58f')
      g.addColorStop(1, '#ee9f50')
      shellPath(dir, inner)
      c.fillStyle = g
      c.fill()
      // 外轮廓（顶部圆弧 + 底边）
      c.save()
      c.strokeStyle = '#a4583a'
      c.lineWidth = 1.15
      c.lineJoin = 'round'
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(dir * 11.2, -2.2)
      c.quadraticCurveTo(dir * 11.8, -10.2, dir * 4.8, -12.6)
      c.quadraticCurveTo(dir * 2.8, -13.2, inner[0][0], inner[0][1])
      c.moveTo(inner[inner.length - 1][0], inner[inner.length - 1][1])
      c.lineTo(dir * 11.2, -2.2)
      c.stroke()
      // 裂开后内缘锯齿也随之描边
      if (open > 0.02) {
        c.beginPath()
        c.moveTo(inner[0][0], inner[0][1])
        for (let i = 1; i < inner.length; i++) c.lineTo(inner[i][0], inner[i][1])
        c.stroke()
      }
      c.restore()
    }
    shellFill(1)
    shellFill(-1)
    // 脆壳高光、暗边与裂纹细节
    c.beginPath()
    c.ellipse(-7.0, -8.6, 2.4, 1.2, -0.55, 0, 6.284)
    c.fillStyle = 'rgba(255,255,255,0.62)'
    c.fill()
    c.beginPath()
    c.ellipse(6.7, -9.2, 1.6, 0.85, 0.5, 0, 6.284)
    c.fillStyle = 'rgba(255,255,255,0.5)'
    c.fill()
    line(-8.6, -4.8, -6.6, -6.2, '#c77a4a', 0.8)
    line(8.4, -5.2, 6.4, -6.6, '#c77a4a', 0.8)
    // 早期阶段：沿着锯齿缝浮现的裂纹线
    if (crack > 0.02) {
      c.save()
      c.globalAlpha = crack
      c.beginPath()
      c.moveTo(seam[0][0], seam[0][1])
      for (let i = 1; i < seam.length; i++) c.lineTo(seam[i][0], seam[i][1])
      c.strokeStyle = '#8a3f28'
      c.lineWidth = 1.1
      c.lineJoin = 'round'
      c.lineCap = 'round'
      c.stroke()
      c.beginPath()
      c.moveTo(seam[2][0], seam[2][1])
      c.lineTo(seam[2][0] + 2.0, seam[2][1] - 0.9)
      c.moveTo(seam[4][0], seam[4][1])
      c.lineTo(seam[4][0] - 2.0, seam[4][1] + 0.8)
      c.lineWidth = 0.85
      c.stroke()
      c.restore()
    }
    // 裂开瞬间的亮闪
    if (glint > 0.02)
      spark(0.8, -11.0, 1.0 + 3.0 * glint, 'rgba(255,247,214,' + (0.9 * glint).toFixed(3) + ')', 0.25)
    // 脆壳碎粒：裂开后期从缝口弹出到最终位置
    if (crumbP > 0.02) {
      const crumbs = [
        [-4.6, -14.2, 0.95, 0.6, -0.8, -12.6],
        [5.0, -14.0, 0.85, 0.52, 1.2, -12.8],
      ]
      const pr = 0.3 + 0.7 * crumbP
      for (const [x1, y1, rw, , x0, y0] of crumbs)
        disk(x0 + (x1 - x0) * crumbP, y0 + (y1 - y0) * crumbP, rw * pr, '#fff8fa')
      for (const [x1, y1, , rc, x0, y0] of crumbs)
        disk(x0 + (x1 - x0) * crumbP, y0 + (y1 - y0) * crumbP, rc * pr, '#ffcf8a')
    }
    c.restore()
    // 小星闪光（蜜色）
    spark(31, -13.4, 5.2, '#ffb347', 0.25)
    spark(33.4, -14.0, 2.5, '#fff4f7', 0.25)
    // 双色贴纸字：大字「咔滋」+ 略小错落的「捏捏」，带立体挤出边
    const parts = [
      { t: '咔滋', style: 0, size: 29.5, dy: -1.4, rot: -0.03 },
      { t: '捏捏', style: 1, size: 24.5, dy: 3.0, rot: 0.035 },
    ]
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    const tx = 33,
      gap = 1.6
    const widths = parts.map((p) => {
      c.font = '900 ' + p.size + 'px ' + font
      return c.measureText(p.t).width
    })
    const xs = []
    let cur = tx
    parts.forEach((p, i) => {
      xs.push(cur)
      cur += widths[i] + gap
    })
    const each = (fn) =>
      parts.forEach((p, i) => {
        c.save()
        c.font = '900 ' + p.size + 'px ' + font
        c.translate(xs[i], p.dy)
        c.rotate(p.rot)
        fn(p, i)
        c.restore()
      })
    // 投影
    c.save()
    c.translate(0.4, 3.4)
    c.lineWidth = 6
    c.strokeStyle = 'rgba(140,50,88,0.32)'
    c.fillStyle = 'rgba(140,50,88,0.32)'
    each((p) => {
      c.strokeText(p.t, 0, 0)
      c.fillText(p.t, 0, 0)
    })
    c.restore()
    // 白色贴纸底边（略厚的粉色下层 + 白色上层）
    c.lineWidth = 7
    c.strokeStyle = '#efc9d6'
    each((p) => {
      c.translate(0, 1.4)
      c.strokeText(p.t, 0, 0)
    })
    c.lineWidth = 6
    c.strokeStyle = '#fff8fa'
    each((p) => c.strokeText(p.t, 0, 0))
    // 立体挤出层（向下错开的深色字边）
    each((p) => {
      const dark = p.style === 0 ? '#48202f' : '#c2405d'
      c.fillStyle = dark
      c.strokeStyle = dark
      c.lineWidth = 1.1
      c.translate(0, 1.9)
      c.strokeText(p.t, 0, 0)
      c.fillText(p.t, 0, 0)
    })
    // 正面渐变
    each((p) => {
      const g = c.createLinearGradient(0, -p.size * 0.5, 0, p.size * 0.5)
      if (p.style === 0) {
        g.addColorStop(0, '#82465c')
        g.addColorStop(0.55, '#6b3548')
        g.addColorStop(1, '#542639')
      } else {
        g.addColorStop(0, '#ffb6c3')
        g.addColorStop(0.55, '#ff8ba2')
        g.addColorStop(1, '#ef5e7d')
      }
      c.fillStyle = g
      c.fillText(p.t, 0, 0)
    })
    c.restore()
  }

  function iconSound(x, y, col, on = true) {
    c.save()
    c.translate(x, y)
    // 与震动图标统一视觉体量：略缩小，并按“含声波/仅喇叭”分别做水平光学居中
    c.scale(0.84, 0.84)
    c.translate(on ? 1.4 : 3.75, 0)
    c.fillStyle = col
    c.strokeStyle = col
    c.lineWidth = 1.7
    c.lineJoin = 'round'
    c.lineCap = 'round'
    // 圆润的小喇叭（边角全部收圆，避免尖角显得生硬）
    c.beginPath()
    c.moveTo(-8.2, -2.2)
    c.lineTo(-5, -2.2)
    c.lineTo(-1.2, -5.8)
    c.quadraticCurveTo(1.6, -8.2, 1.6, -5.2)
    c.lineTo(1.6, 5.2)
    c.quadraticCurveTo(1.6, 8.2, -1.2, 5.8)
    c.lineTo(-5, 2.2)
    c.lineTo(-8.2, 2.2)
    c.quadraticCurveTo(-9.2, 2.2, -9.2, 1.2)
    c.lineTo(-9.2, -1.2)
    c.quadraticCurveTo(-9.2, -2.2, -8.2, -2.2)
    c.closePath()
    c.fill()
    c.stroke()
    // 开启时画两道圆润声波；静音时只留喇叭，颜色变淡
    if (on) {
      c.lineWidth = 2.15
      for (const r of [3.4, 6.4]) {
        c.beginPath()
        c.arc(1.4, 0, r, -0.72, 0.72)
        c.stroke()
      }
    }
    c.restore()
  }

  function iconVibe(x, y, col, on = true) {
    c.save()
    c.translate(x, y)
    c.strokeStyle = col
    c.lineWidth = 2.1
    c.lineCap = 'round'
    c.lineJoin = 'round'
    // 圆润小手机 + 底部小横条
    rect(-3.6, -6.1, 7.2, 12.2, 2.4, '#00000000', col, 2.1)
    line(-1.1, 3.6, 1.1, 3.6, col, 1.7)
    // 开启时左右各两道震动波纹；关闭时只留手机，颜色变淡
    if (on)
      for (const k of [-1, 1])
        for (const [r, a] of [[6.1, 0.6], [8.7, 0.44]]) {
          c.beginPath()
          if (k > 0) c.arc(0, 0, r, -a, a)
          else c.arc(0, 0, r, Math.PI - a, Math.PI + a)
          c.stroke()
        }
    c.restore()
  }

  function glossyCircle(cx, cy, r, on = true) {
    // 樱花果冻圆钮：柔和投影 + 两层底厚度 + 左上来光径向渐变 + 内缘暗面 + 顶部高光
    c.save()
    c.fillStyle = 'rgba(160,55,95,0.3)'
    c.beginPath()
    c.ellipse(cx, cy + r + 1.9, r * 0.9, 3.3, 0, 0, 6.284)
    c.fill()
    c.restore()
    disk(cx, cy + 3.2, r, on ? '#dd6f92' : '#dca4b8')
    disk(cx, cy + 1.9, r, on ? '#f7b0c5' : '#eec2d1')
    const g = c.createRadialGradient(cx - r * 0.36, cy - r * 0.42, r * 0.12, cx, cy, r * 1.06)
    g.addColorStop(0, on ? '#ffffff' : '#fffafb')
    g.addColorStop(0.55, on ? '#fff4f7' : '#fbe9ef')
    g.addColorStop(1, on ? '#ffdde8' : '#f1d3de')
    disk(cx, cy, r, g)
    ring(cx, cy, r - 0.8, on ? 'rgba(255,255,255,0.82)' : 'rgba(255,255,255,0.66)', 1.2)
    // 底部内缘暗面，强化凸起体积感
    c.beginPath()
    c.arc(cx, cy, r - 2.4, Math.PI * 0.18, Math.PI * 0.82)
    c.strokeStyle = on ? 'rgba(220,100,140,0.36)' : 'rgba(198,122,152,0.3)'
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    // 顶部弧形高光 + 左上小光斑
    c.beginPath()
    c.arc(cx, cy, r - 4.0, Math.PI * 1.12, Math.PI * 1.72)
    c.strokeStyle = 'rgba(255,255,255,0.95)'
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    disk(cx - r * 0.34, cy - r * 0.44, r * 0.1, 'rgba(255,255,255,0.9)')
  }

  function header({ soundOn, vibOn } = {}, cy = 26) {
    drawLogo(10, cy)
    // 右上圆形设置钮：只保留声音 / 震动
    const defs = [
      { id: 'mute', on: soundOn, draw: (x, y, col) => iconSound(x, y, col, soundOn) },
      {
        id: 'vibration',
        on: vibOn,
        draw: (x, y, col) => iconVibe(x, y, col, vibOn),
      },
    ]
    const d = 37,
      r = d / 2,
      gap = 7,
      totalW = defs.length * d + (defs.length - 1) * gap
    const startX = 320 - 10 - totalW
    defs.forEach((b, i) => {
      const cx = startX + i * (d + gap) + r,
        on = b.on !== false
      glossyCircle(cx, cy, r, on)
      b.draw(cx, cy, on ? '#6b3548' : '#b596a6')
      hit(b.id, cx - r, cy - r, d, d)
    })
  }

  function brand(y) {
    c.save()
    c.translate(160, y)
    spark(-86, -18, 11, hot, 0.3)
    spark(88, 16, 10, '#ff9fb8', -0.3)
    c.restore()
    drawLogo(104, y - 2)
  }

  // 模型坐标 -> 屏幕偏移（与 3D 主体一致顺/逆时针旋转 6°）
  function tiltPoint(ux, vy) {
    return [ux * COS_T - vy * SIN_T, ux * SIN_T + vy * COS_T]
  }

  function subject(toy, y, size, decor = true, bagSize = size) {
    loc = { x: left + 160 * scale, y: top + y * scale, size: size * scale, bagSize: bagSize * scale }
    const r = size * 0.406,
      wrap = toy.bagged ? 2 : toy.recipe?.wrap === 1 ? 1 : 0
    if (decor) {
      // 柔和落影随主体一起倾斜，像浮在格子桌布上
      c.save()
      c.translate(160, y + bagSize * 0.37)
      c.rotate(TILT)
      c.scale(1, 0.3)
      const g = c.createRadialGradient(0, 0, bagSize * 0.08, 0, 0, bagSize * 0.45)
      g.addColorStop(0, 'rgba(150,60,95,0.26)')
      g.addColorStop(0.55, 'rgba(150,60,95,0.10)')
      g.addColorStop(1, 'rgba(150,60,95,0)')
      c.fillStyle = g
      c.beginPath()
      c.arc(0, 0, bagSize * 0.45, 0, 6.284)
      c.fill()
      c.restore()
    }
    c.save()
    c.translate(160, y)
    if (wrap === 1) {
      disk(1, 6, r * 1.11, '#c994a8')
      disk(0, 0, r * 1.11, '#fffffb')
      disk(0, 0, r * 1.045, '#dcc0cb')
      disk(0, 0, r * 1.032, '#fff4f7')
    }
    c.restore()
  }

  // 提示/状态文字（参考项目 hint / flavor）
  function hintText(s, y, opts = {}) {
    const size = opts.size || 14.6,
      textStr = String(s || '')
    c.font = '800 ' + size + 'px ' + font
    if ('letterSpacing' in c) c.letterSpacing = '0.5px'
    const tw = Math.min(282, c.measureText(textStr).width)
    if ('letterSpacing' in c) c.letterSpacing = '0px'
    const hand = !!opts.hand,
      iconW = hand ? size * 1.3 : 0,
      gap = hand ? size * 0.52 : 0,
      total = iconW + gap + tw,
      x0 = 160 - total / 2
    if (hand) drawHand(x0 + iconW / 2, y - 0.8, iconW * 1.05)
    c.save()
    c.font = '800 ' + size + 'px ' + font
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    if ('letterSpacing' in c) c.letterSpacing = '0.5px'
    // 白色描边让提示文字在花瓣背景上更清晰
    c.strokeStyle = 'rgba(255,248,250,0.9)'
    c.lineWidth = 2.8
    c.strokeText(textStr, x0 + iconW + gap, y + 0.5, 282)
    c.fillStyle = opts.color || '#8f4a66'
    c.fillText(textStr, x0 + iconW + gap, y + 0.5, 282)
    if ('letterSpacing' in c) c.letterSpacing = '0px'
    c.restore()
  }

  function bagToggle(y, bagged, x = 110) {
    // 模型正下方居中的装袋/去袋分段开关：底厚度 + 渐变面 + 凸起的选中胶囊
    const width = 100,
      height = 27,
      half = width / 2,
      rad = height / 2
    c.save()
    c.fillStyle = 'rgba(160,55,95,0.24)'
    c.beginPath()
    c.ellipse(x + width / 2, y + height + 2.6, (width / 2) * 0.94, 3, 0, 0, 6.284)
    c.fill()
    c.restore()
    // 立体厚度两层
    rect(x, y + 2.9, width, height, rad, '#d88ba5')
    rect(x, y + 1.5, width, height, rad, '#f5bfd0')
    // 正面渐变与描边
    const fg = c.createLinearGradient(0, y, 0, y + height)
    fg.addColorStop(0, '#ffffff')
    fg.addColorStop(0.6, '#fff6f9')
    fg.addColorStop(1, '#ffe3eb')
    rect(x, y, width, height, rad, fg, '#ffc4d5', 1.1)
    // 顶部高光与底部内阴影
    c.save()
    c.beginPath()
    c.arc(x + rad, y + rad, rad - 3.2, Math.PI * 1.12, Math.PI * 1.72)
    c.strokeStyle = 'rgba(255,255,255,0.95)'
    c.lineWidth = 1.5
    c.lineCap = 'round'
    c.stroke()
    c.restore()
    lowerRim(x, y, width, height, 'rgba(240,160,188,0.5)', 1.8, 1.6)
    // 选中段：凸起的深玫瑰小胶囊
    const px = bagged ? x + half + 1.6 : x + 1.6,
      pw = half - 3.2,
      ph = height - 3.2,
      py = y + 1.6
    rect(px, py + 1.9, pw, ph, ph / 2, 'rgba(90,28,55,0.3)')
    const ag = c.createLinearGradient(0, py, 0, py + ph)
    ag.addColorStop(0, '#8f4d67')
    ag.addColorStop(0.55, '#733850')
    ag.addColorStop(1, '#5a293e')
    rect(px, py, pw, ph, ph / 2, ag)
    c.save()
    c.beginPath()
    c.arc(px + ph / 2, py + ph / 2, ph / 2 - 2.4, Math.PI * 1.14, Math.PI * 1.7)
    c.strokeStyle = 'rgba(255,255,255,0.42)'
    c.lineWidth = 1.4
    c.lineCap = 'round'
    c.stroke()
    c.restore()
    c.font = '800 11.6px ' + font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = bagged ? '#a8748a' : '#fffbfc'
    c.fillText('去袋', x + half / 2, y + height / 2 + 0.6)
    c.fillStyle = bagged ? '#fffbfc' : '#a8748a'
    c.fillText('装袋', x + half + half / 2, y + height / 2 + 0.6)
    hit('wrap', x, y, width, height)
  }

  function thumbFor(id) {
    const key = thumbForItem(id)
    return key ? view.images?.[key] : null
  }

  function drawThumb(id, cx, cy, s, rot = 0) {
    const atlas = view.images?.catalog
    c.save()
    c.translate(cx, cy)
    c.rotate(rot)
    // 缩略图素材本身已保证内容落在圆形范围内（透明底），无需 clip
    const special = thumbFor(id)
    if (special) {
      c.drawImage(special, -s / 2, -s / 2, s, s)
    } else if (atlas && id < 100) {
      const cols = 10,
        cell = atlas.width / cols
      c.drawImage(
        atlas,
        (id % cols) * cell,
        Math.floor(id / cols) * cell,
        cell,
        cell,
        -s / 2,
        -s / 2,
        s,
        s,
      )
    } else {
      c.fillStyle = '#ffd3e0'
      c.beginPath()
      c.arc(0, 0, s / 2, 0, 6.284)
      c.fill()
      paw(0, 1, s * 0.2, '#e085a0')
    }
    c.restore()
  }

  // 底部导航：缩略图药丸 + 粉色回转圆钮（对齐参考项目）
  function nav({ items, current, y, resetId = 'again' }) {
    const d = 27,
      gap = 3,
      pad = 5,
      pillH = d + pad * 2,
      btnD = 37,
      btnGap = 9
    const list = items || []
    const pillW = list.length * d + Math.max(0, list.length - 1) * gap + pad * 2
    const total = pillW + btnGap + btnD
    const sx = (320 - total) / 2,
      cy = y + 20
    // 药丸容器：投影 + 两层底厚度 + 渐变正面 + 高光/内阴影
    const ptop = cy - pillH / 2
    c.save()
    c.fillStyle = 'rgba(160,55,95,0.28)'
    c.beginPath()
    c.ellipse(sx + pillW / 2, cy + pillH / 2 + 4.8, (pillW / 2) * 0.95, 4.2, 0, 0, 6.284)
    c.fill()
    c.restore()
    rect(sx, ptop + 3.8, pillW, pillH, pillH / 2, '#d98aa4')
    rect(sx, ptop + 2.0, pillW, pillH, pillH / 2, '#f7c3d3')
    const pg = c.createLinearGradient(0, ptop, 0, ptop + pillH)
    pg.addColorStop(0, '#ffffff')
    pg.addColorStop(0.55, '#fff8fa')
    pg.addColorStop(1, '#ffe4ec')
    rect(sx, ptop, pillW, pillH, pillH / 2, pg, '#ffc4d5', 1.2)
    // 顶部高光弧 + 底部内阴影（内缩描边替代裁剪）
    c.save()
    c.beginPath()
    c.arc(sx + pillH / 2, cy, pillH / 2 - 3.4, Math.PI * 1.12, Math.PI * 1.55)
    c.strokeStyle = 'rgba(255,255,255,0.95)'
    c.lineWidth = 1.8
    c.lineCap = 'round'
    c.stroke()
    c.restore()
    lowerRim(sx, ptop, pillW, pillH, 'rgba(240,160,188,0.55)', 2.4, 1.8)
    list.forEach((id, i) => {
      const bx = sx + pad + i * (d + gap),
        by = cy - d / 2,
        cx0 = bx + d / 2,
        cy0 = by + d / 2,
        on = id === current
      if (on) {
        // 选中：凸起的粉色小圆章
        c.save()
        c.fillStyle = 'rgba(170,55,95,0.32)'
        c.beginPath()
        c.ellipse(cx0, cy0 + d / 2 - 0.3, (d / 2) * 0.86, 2.4, 0, 0, 6.284)
        c.fill()
        c.restore()
        disk(cx0, cy0 + 2.0, d / 2, '#e57a9b')
        const g = c.createRadialGradient(cx0 - 4, cy0 - 5, 1, cx0, cy0, d / 2 * 1.05)
        g.addColorStop(0, '#fff3f7')
        g.addColorStop(0.6, '#ffd3de')
        g.addColorStop(1, '#ffadc2')
        disk(cx0, cy0, d / 2, g)
        ring(cx0, cy0, d / 2 - 1.1, '#ff5d7e', 2.1)
        c.beginPath()
        c.arc(cx0, cy0, d / 2 - 2.4, Math.PI * 1.12, Math.PI * 1.74)
        c.strokeStyle = 'rgba(255,255,255,0.9)'
        c.lineWidth = 1.3
        c.lineCap = 'round'
        c.stroke()
      } else {
        // 未选中：带厚度和内凹感的奶油圆面
        disk(cx0, cy0 + 1.3, d / 2, '#f0c2d2')
        const g = c.createLinearGradient(0, by, 0, by + d)
        g.addColorStop(0, '#ffffff')
        g.addColorStop(0.6, '#fff3f6')
        g.addColorStop(1, '#f9d9e4')
        disk(cx0, cy0, d / 2, g)
        ring(cx0, cy0, d / 2 - 0.5, '#ffd0dd', 1.1)
        // 内缩圆弧完全落在圆盘内，无需裁剪
        c.beginPath()
        c.arc(cx0, cy0 + 2.4, d / 2 - 1.6, Math.PI * 1.12, Math.PI * 1.88)
        c.strokeStyle = 'rgba(214,145,175,0.4)'
        c.lineWidth = 2
        c.lineCap = 'round'
        c.stroke()
      }
      drawThumb(id, cx0, cy0, d * (on ? 0.82 : 0.78), on ? -0.14 : 0)
      hit('open' + id, bx, by, d, d)
    })
    // 粉色圆钮：重捏这一颗（参考项目右下角回转按钮）
    const rx = sx + pillW + btnGap + btnD / 2,
      rr = btnD / 2
    c.save()
    c.fillStyle = 'rgba(160,55,95,0.3)'
    c.beginPath()
    c.ellipse(rx, cy + rr + 1.9, rr * 0.9, 3.6, 0, 0, 6.284)
    c.fill()
    c.restore()
    // 立体厚度 + 果冻正面
    disk(rx, cy + 3.4, rr, '#c9345d')
    disk(rx, cy + 1.9, rr, '#f05d84')
    const rg = c.createRadialGradient(rx - rr * 0.36, cy - rr * 0.42, rr * 0.1, rx, cy, rr * 1.05)
    rg.addColorStop(0, '#ffd0da')
    rg.addColorStop(0.55, '#ff93ab')
    rg.addColorStop(1, '#ff5d81')
    disk(rx, cy, rr, rg)
    ring(rx, cy, rr - 0.8, 'rgba(255,255,255,0.8)', 1.4)
    c.beginPath()
    c.arc(rx, cy, rr - 4.2, Math.PI * 1.12, Math.PI * 1.72)
    c.strokeStyle = 'rgba(255,255,255,0.9)'
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    c.beginPath()
    c.arc(rx, cy, rr - 2.6, Math.PI * 0.2, Math.PI * 0.8)
    c.strokeStyle = 'rgba(200,40,85,0.35)'
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    disk(rx - rr * 0.3, cy - rr * 0.46, rr * 0.1, 'rgba(255,255,255,0.85)')
    drawResetIcon(rx, cy + 0.4, '#fffaf5', 8.1, 2.9)
    hit(resetId, rx - rr, cy - rr, btnD, btnD)
  }

  // ---------- 图鉴缩略图 ----------
  function tile(id, x, y, s) {
    const atlas = view.images?.catalog
    c.save()
    // 缩略图素材透明圆角范围内已含内容，直接贴图即可，无需 clip
    const special = thumbFor(id)
    if (special) {
      c.drawImage(special, x, y, s, s)
    } else if (atlas && id < 100) {
      const cols = 10,
        cell = atlas.width / cols
      c.drawImage(
        atlas,
        (id % cols) * cell,
        Math.floor(id / cols) * cell,
        cell,
        cell,
        x,
        y,
        s,
        s,
      )
    } else {
      roundPath(x, y, s, s, s * 0.24)
      c.fillStyle = '#ffd3e0'
      c.fill()
      paw(x + s / 2, y + s / 2, s * 0.22, '#e085a0')
    }
    c.restore()
  }

  // ---------- 试捏进度条 / 首次演示触点 ----------
  function meter(t, y) {
    const x0 = 34,
      x1 = 286,
      ww = x1 - x0,
      p = Math.max(0, Math.min(1, t.stage === 2 ? 1 : t.progress || 0))
    rect(x0, y - 4, ww, 8, 4, '#f2c6d4')
    if (p > 0) rect(x0, y - 4, Math.max(8, ww * p), 8, 4, hot)
    const kx = x0 + ww * p
    disk(kx, y, 6.2, '#fffbfc')
    disk(kx, y, 4, hot)
  }

  function demoRing(x, y, age) {
    const a = Math.min(1, age / 650),
      r = 10 + a * 10
    c.save()
    c.globalAlpha = 0.75 * (1 - a * 0.55)
    ring(x, y, r, hot, 2.2)
    c.globalAlpha = 0.22 * (1 - a)
    disk(x, y, r * 1.5, hot)
    c.restore()
    disk(x, y, 7.5, '#fffbfc')
    ring(x, y, 7.5, hot, 2)
    disk(x, y, 3.4, hot)
  }

  // ---------- 怎么玩弹窗（参考项目 dialog） ----------
  function wrapHelp(segments, maxW) {
    const lines = [[]]
    let lw = 0
    for (let i = 0; i < segments.length; i += 2) {
      const parts = [
        [segments[i], true],
        [segments[i + 1] || '', false],
      ]
      for (const [txt, bold] of parts) {
        c.font = (bold ? '800 ' : '500 ') + '12.5px ' + font
        for (const ch of txt) {
          const cw = c.measureText(ch).width
          if (lw + cw > maxW && lines[lines.length - 1].length) {
            lines.push([])
            lw = 0
          }
          const line = lines[lines.length - 1]
          const last = line[line.length - 1]
          if (last && last.bold === bold) {
            last.text += ch
            last.w += cw
          } else line.push({ text: ch, bold, w: cw })
          lw += cw
        }
      }
    }
    return lines
  }

  function help() {
    if (!helpOpen) return
    c.save()
    c.fillStyle = 'rgba(105,50,78,0.4)'
    c.fillRect(0, 0, 320, H)
    const wd = 276,
      padX = 22,
      lineH = 17.5,
      paraGap = 8
    const paras = [
      ['轻点', '看袋子凹下去又弹起；', '按住', '，等指腹下的脆壳咔嚓裂开。'],
      ['拖动', '揉开夹心，双指合拢再拉开，把碎壳揉进夹里。'],
      ['点缩略图', '换一款；点粉色回转按钮重捏这一颗；点右侧图鉴看全部款式。'],
      ['顶部圆钮', '开关音效与震动；左上角可切换装袋 / 去袋。'],
    ]
    const maxW = wd - padX * 2
    const wrapped = paras.map((seg) => wrapHelp(seg, maxW))
    const textLines = wrapped.reduce((n, ls) => n + ls.length, 0)
    const hd = 34 + textLines * lineH + (paras.length - 1) * paraGap + 62
    const x = (320 - wd) / 2,
      y = Math.max(18, H * 0.5 - hd / 2)
    rect(x, y + 6, wd, hd, 26, '#ffbfd0')
    rect(x, y, wd, hd, 26, '#fff6f9')
    roundPath(x, y, wd, hd, 26)
    c.strokeStyle = '#ffffff'
    c.lineWidth = 4
    c.stroke()
    // 标题
    c.font = '800 21px ' + font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = ink
    c.fillText('怎么玩？', 160, y + 27)
    // 正文
    let ly = y + 52
    c.textAlign = 'left'
    for (const lines of wrapped) {
      for (const line of lines) {
        let lx = x + padX
        for (const run of line) {
          c.font = (run.bold ? '800 ' : '500 ') + '12.5px ' + font
          c.fillStyle = run.bold ? ink : '#7d5065'
          c.fillText(run.text, lx, ly)
          lx += run.w
        }
        ly += lineH
      }
      ly += paraGap
    }
    // 开捏按钮
    const bx = x + 26,
      bw = wd - 52,
      by = y + hd - 54,
      bh = 38
    rect(bx, by + 4, bw, bh, 19, 'rgba(170,55,95,0.3)')
    rect(bx, by + 2.2, bw, bh, 19, '#c93e69')
    const g = c.createLinearGradient(0, by, 0, by + bh)
    g.addColorStop(0, '#ffa9bd')
    g.addColorStop(0.55, '#ff87a2')
    g.addColorStop(1, '#ff5c82')
    rect(bx, by, bw, bh, 19, g)
    rect(bx + 10, by + 3.2, bw - 20, 4.6, 2.3, 'rgba(255,255,255,0.45)')
    c.font = '800 17px ' + font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#ffffff'
    c.fillText('开捏！', 160, by + bh / 2 + 0.8)
    c.restore()
  }

  // ---------- 滚动列表 ----------
  function rows(spec) {
    list = { ...spec, slots: [], offset: -1 }
    moveRows(spec.offset)
  }

  function moveRows(offset) {
    if (!list || list.offset === offset) return
    const { top: start, bottom: end, cols, count, pitch, draw, max, slots } = list
    list.offset = offset
    const span = end - start,
      capacity = Math.ceil(span / pitch) + 1
    const first = Math.floor(offset / pitch)
    const last = Math.min(Math.ceil(count / cols), Math.ceil((offset + span) / pitch))
    view.hideRows()
    buttons = buttons.filter((b) => !b.clip)
    const leftUV = left / w,
      widthUV = (320 * scale) / w
    for (let r = first; r < last; r++) {
      const slot = r % capacity
      const row = view.getRow(slot)
      const y = start + r * pitch - offset
      const from = Math.max(start - y, 0),
        to = Math.min(pitch, end - y)
      if (to <= from) continue
      const fresh = slots[slot]?.index !== r
      if (fresh) {
        c = row.ctx
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.clearRect(0, 0, 640, 416)
        c.setTransform(2, 0, 0, 2, 0, 0)
        clip = { top: start, bottom: end }
        const before = buttons.length
        try {
          for (let i = r * cols; i < Math.min(count, (r + 1) * cols); i++) draw(i, 0)
          slots[slot] = { index: r, hits: buttons.splice(before) }
        } finally {
          clip = null
          c = view.context2d
        }
      }
      for (const b of slots[slot].hits) buttons.push({ ...b, y: b.y + y })
      row.place(
        leftUV,
        (top + (y + from) * scale) / h,
        widthUV,
        ((to - from) * scale) / h,
        from * 2,
        to * 2,
        fresh,
      )
    }
    const thumb = view.getRow(capacity)
    const size = Math.max(24, (span * span) / (max + span))
    if (!list.thumb) {
      thumb.ctx.setTransform(1, 0, 0, 1, 0, 0)
      thumb.ctx.clearRect(0, 0, 640, 416)
      thumb.ctx.fillStyle = '#c98aa8aa'
      thumb.ctx.fillRect(0, 0, 640, 416)
    }
    thumb.place(
      (left + 317 * scale) / w,
      (top + (start + ((span - size) * offset) / max) * scale) / h,
      (2.5 * scale) / w,
      (size * scale) / h,
      1,
      415,
      !list.thumb,
    )
    list.thumb = true
  }

  // 抖音容器不支持 clip()：先画到离屏画布，再只把可视区间贴回纸面
  function clipList(start, end, fn) {
    const height = Math.max(1, Math.ceil(end - start))
    // 离屏缩放跟随纸面分辨率（至少 2x），避免高像素密度屏上列表内容被放大
    const k = Math.max(2, Math.min(4, paper.width / Math.max(1, w)))
    const sw = Math.ceil(320 * k),
      sh = Math.ceil(height * k)
    if (!listSurface) listSurface = document.createElement('canvas')
    if (listSurface.width !== sw || listSurface.height < sh) {
      listSurface.width = sw
      listSurface.height = Math.max(1344, sh)
    }
    const g = listSurface.getContext('2d')
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, sw, sh)
    g.setTransform(k, 0, 0, k, 0, -start * k)
    const prev = c
    c = g
    clip = { top: start, bottom: end }
    try {
      fn()
    } finally {
      clip = null
      c = prev
    }
    c.drawImage(listSurface, 0, 0, sw, sh, 0, start, 320, height)
  }

  function point(x, y) {
    const inside = x >= 0 && x <= w && y >= 0 && y <= h
    // 指尖坐标逆变换回倾斜前的主体坐标，保证点哪捏哪
    let u = 0,
      v = 0
    if (loc) {
      const dx = x - loc.x,
        dy = y - loc.y
      u = (dx * COS_T + dy * SIN_T) / loc.size
      v = (-dx * SIN_T + dy * COS_T) / loc.size
    }
    return {
      x: (x - left) / scale,
      y: (y - top) / scale,
      inside,
      u,
      v,
      radius: loc ? Math.max(0.06, (w * 44) / 720 / loc.size) : 0,
    }
  }

  return {
    layout,
    begin,
    startLogo,
    logoAnimating,
    brand,
    subject,
    point,
    tiltPoint,
    rect,
    disk,
    line,
    spark,
    paw,
    heart,
    tile,
    text,
    button,
    hit,
    subtitle: (name, y) => text(name, 160, y, 16, hot),
    header,
    hintText,
    nav,
    bagToggle,
    meter,
    demoRing,
    help,
    openHelp() {
      helpOpen = true
    },
    closeHelp() {
      helpOpen = false
    },
    get helpOpen() {
      return helpOpen
    },
    clipList,
    rows: view.getRow ? rows : null,
    moveRows,
    command,
    playLayout,
    get c() {
      return c
    },
    setFont(f) {
      font = f
    },
    get H() {
      return H
    },
    get pageSpan() {
      return H
    },
    get safeTop() {
      return safeTop
    },
    get safeBottom() {
      return safeBottom
    },
    get ink() {
      return ink
    },
    get hot() {
      return hot
    },
    get loc() {
      return loc
    },
    images: view.images,
  }
}
