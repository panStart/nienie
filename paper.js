import { safeBox } from './safe.js'

// 奶油烘焙风格（对齐参考项目 vc_nienie）：格子桌布 + 顶部品牌/圆钮 + 主体居中 + 底部缩略图导航。
const palettes = [
  ['#fff0c9', '#fff6dd', '#ffe9c4', '#ff7e8f', '#794630'],
  ['#fff0c9', '#fff6dd', '#ffe9c4', '#ff7e8f', '#794630'],
  ['#fff0c9', '#fff6dd', '#ffe9c4', '#ff7e8f', '#794630'],
  ['#fff0c9', '#fff6dd', '#ffe9c4', '#ff7e8f', '#794630'],
  ['#fff0c9', '#fff6dd', '#ffe9c4', '#ff7e8f', '#794630'],
]
// 与 renderer.js 的主体倾斜一致：CSS rotate(-6deg)
const TILT = (-6 * Math.PI) / 180
const COS_T = Math.cos(TILT)
const SIN_T = Math.sin(TILT)
const THUMB_KEYS = {
  12: 'berry_thumb',
  16: 'melon_thumb',
  80: 'melonpan_thumb',
  100: 'sweetpotato_thumb',
  101: 'tanghulu_thumb',
}

export function makePaper(view) {
  const paper = view.paper
  let c = view.context2d,
    list = null
  let font = 'sans-serif',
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
    helpOpen = false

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
  function drawHand(x, y, size, color = '#9b613d') {
    c.save()
    c.translate(x, y)
    c.rotate(-0.32)
    c.scale(size / 28, size / 28)
    c.translate(-14, -14)
    c.fillStyle = '#fffaf1'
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
    if (primary) {
      rect(x, y + 3, bw, bh, r, '#db4e6288')
      const g = c.createLinearGradient(0, y, 0, y + bh)
      g.addColorStop(0, '#ff9aa6')
      g.addColorStop(1, '#ff7287')
      rect(x, y, bw, bh, r, g)
      rect(x + 4, y + 2, bw - 8, 1.6, 0.8, '#ffbcbc99')
    } else if (lit) {
      rect(x, y + 2, bw, bh, r, '#db995b66')
      rect(x, y, bw, bh, r, '#ffdf9e', '#ff8564', 1.6)
    } else {
      rect(x, y + 2, bw, bh, r, '#db995b66')
      rect(x, y, bw, bh, r, '#fffdf3', '#f0d9ba', 1.2)
    }
    const col = primary ? '#fffdf5' : ink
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
  function begin(theme) {
    list = null
    view.hideRows?.()
    const pal = palettes[theme] || palettes[0]
    ink = pal[4]
    hot = pal[3]
    buttons = []
    loc = null
    c.setTransform(paper.width / w, 0, 0, paper.height / h, 0, 0)
    c.globalAlpha = 1
    c.fillStyle = pal[0]
    c.fillRect(0, 0, w, h)
    // 格子桌布：两组半透明方格错位叠加（对齐参考项目 body 背景）
    const grid = Math.max(24, Math.min(68, w * 0.085))
    c.fillStyle = 'rgba(255,202,117,0.188)'
    for (let row = 0; row * grid < h; row += 2) c.fillRect(0, row * grid, w, grid)
    for (let col = 0; col * grid < w; col += 2) c.fillRect(col * grid, 0, grid, h)
    // 中央奶油柔光
    c.save()
    c.translate(w * 0.5, h * 0.44)
    c.scale(w * 0.53, h * 0.68)
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    glow.addColorStop(0, '#fff6dd')
    glow.addColorStop(0.08, '#fff6dd')
    glow.addColorStop(0.53, '#fff4dbbb')
    glow.addColorStop(1, '#fff4db00')
    c.fillStyle = glow
    c.fillRect(-3, -3, 6, 6)
    c.restore()
    c.globalAlpha = 1
    c.fillStyle = ink
    const edge = c.createLinearGradient(0, 0, 0, Math.max(top, 1))
    edge.addColorStop(0, ink + '68')
    edge.addColorStop(0.59, ink + '39')
    edge.addColorStop(1, ink + '00')
    c.fillStyle = edge
    c.fillRect(0, 0, w, top)
    c.translate(left, top)
    c.scale(scale, scale)
  }

  // ---------- 布局 ----------
  function playLayout() {
    const topY = safeTop,
      botY = safeBottom,
      navY = botY - 16 - 40,
      hintY = navY - 26,
      areaTop = topY + 78,
      areaBottom = hintY - 52,
      bagSize = Math.max(140, Math.min(301, areaBottom - areaTop)),
      cy = (areaTop + areaBottom) / 2
    return { topY, botY, navY, hintY, areaTop, areaBottom, bagSize, cy }
  }

  // ---------- 品牌与页眉（对齐参考项目：粉色团子 + 双色贴纸字） ----------
  function drawLogo(x, cy) {
    c.save()
    c.translate(x, cy)
    c.rotate(-0.075)
    // 粉色团子图标
    c.save()
    c.translate(14, 1.5)
    c.rotate(-0.1)
    c.fillStyle = 'rgba(160,90,50,0.26)'
    c.beginPath()
    c.ellipse(0, 10.4, 10.5, 3.2, 0, 0, 6.284)
    c.fill()
    // 白色贴纸外描边
    c.beginPath()
    c.ellipse(0, 0, 13.2, 12.4, 0, 0, 6.284)
    c.fillStyle = '#fffaf0'
    c.fill()
    // 团子身体
    const bg = c.createLinearGradient(0, -11, 0, 11)
    bg.addColorStop(0, '#ffb9c4')
    bg.addColorStop(0.5, '#ff8b9d')
    bg.addColorStop(1, '#ff607e')
    c.beginPath()
    c.ellipse(0, 0.5, 10.8, 10, 0, 0, 6.284)
    c.fillStyle = bg
    c.fill()
    c.strokeStyle = '#8a4a38'
    c.lineWidth = 1.35
    c.stroke()
    // 顶部高光
    c.beginPath()
    c.ellipse(-3.8, -4.4, 3.6, 1.8, -0.5, 0, 6.284)
    c.fillStyle = 'rgba(255,255,255,0.6)'
    c.fill()
    // 表情
    disk(-3.7, 0.8, 1.3, '#6b3a2a')
    disk(3.7, 0.8, 1.3, '#6b3a2a')
    c.beginPath()
    c.arc(0, 1.7, 2.5, 0.3, Math.PI - 0.3)
    c.strokeStyle = '#6b3a2a'
    c.lineWidth = 1.25
    c.lineCap = 'round'
    c.stroke()
    disk(-6.6, 3.4, 1.5, 'rgba(255,170,175,0.75)')
    disk(6.6, 3.4, 1.5, 'rgba(255,170,175,0.75)')
    // 顶部小蒸汽/嫩芽
    c.strokeStyle = '#f0a13c'
    c.lineWidth = 1.8
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-4.8, -11.2)
    c.quadraticCurveTo(-5.6, -13.8, -3.8, -14.6)
    c.stroke()
    c.beginPath()
    c.moveTo(1.2, -11.4)
    c.quadraticCurveTo(0.6, -13.8, 2.4, -14.8)
    c.stroke()
    c.restore()
    // 黄色小星
    spark(27.5, -13.2, 5, '#ffd45c', 0.25)
    spark(29.8, -13.8, 2.4, '#fff8e6', 0.25)
    // 双色贴纸字
    const size = 27
    c.font = '900 ' + size + 'px ' + font
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.lineJoin = 'round'
    const parts = [
      ['脆皮', 0],
      ['捏捏', 1],
    ]
    const widths = parts.map(([t]) => c.measureText(t).width)
    const gap = 1.2
    const tx = 30
    const drawParts = (fn) => {
      let px = tx
      parts.forEach((p, i) => {
        fn(p[0], px, i)
        px += widths[i] + gap
      })
    }
    // 投影
    c.save()
    c.translate(0, 2.8)
    c.lineWidth = 6
    c.strokeStyle = 'rgba(158,92,52,0.42)'
    c.fillStyle = 'rgba(158,92,52,0.42)'
    drawParts((t, px) => {
      c.strokeText(t, px, 0)
      c.fillText(t, px, 0)
    })
    c.restore()
    // 奶油贴纸描边
    c.lineWidth = 6
    c.strokeStyle = '#fffaf0'
    drawParts((t, px) => c.strokeText(t, px, 0))
    // 填色：脆皮深棕 / 捏捏粉红
    drawParts((t, px, i) => {
      if (i === 0) {
        c.fillStyle = '#7a4630'
        c.fillText(t, px, 0)
      } else {
        const tg = c.createLinearGradient(0, -size * 0.5, 0, size * 0.5)
        tg.addColorStop(0, '#ff9dab')
        tg.addColorStop(1, '#f06882')
        c.fillStyle = tg
        c.fillText(t, px, 0)
      }
    })
    c.restore()
  }

  function iconBook(x, y, col, s = 1) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    c.strokeStyle = col
    c.lineWidth = 2
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(0, -6.5)
    c.quadraticCurveTo(-5, -8.5, -9.2, -6.5)
    c.lineTo(-9.2, 6.2)
    c.quadraticCurveTo(-5, 4.2, 0, 7.2)
    c.quadraticCurveTo(5, 4.2, 9.2, 6.2)
    c.lineTo(9.2, -6.5)
    c.quadraticCurveTo(5, -8.5, 0, -6.5)
    c.closePath()
    c.stroke()
    line(0, -6.5, 0, 7.2, col, 2)
    c.restore()
  }

  function iconSound(x, y, col, on) {
    c.save()
    c.translate(x, y)
    c.scale(1.16, 1.16)
    c.fillStyle = col
    c.beginPath()
    c.moveTo(-8.2, -3.4)
    c.lineTo(-5, -3.4)
    c.lineTo(0.2, -8.4)
    c.lineTo(0.2, 8.4)
    c.lineTo(-5, 3.4)
    c.lineTo(-8.2, 3.4)
    c.closePath()
    c.fill()
    c.strokeStyle = col
    c.lineWidth = 2.1
    c.lineCap = 'round'
    if (on)
      for (const r of [3.8, 7.8]) {
        c.beginPath()
        c.arc(0, 0, r, -0.82, 0.82)
        c.stroke()
      }
    else {
      line(3.2, -3.4, 8.2, 3.4, col, 2.1)
      line(3.2, 3.4, 8.2, -3.4, col, 2.1)
    }
    c.restore()
  }

  function iconVibe(x, y, col, on) {
    c.save()
    c.translate(x, y)
    c.scale(1.1, 1.1)
    c.strokeStyle = col
    c.lineWidth = 2.05
    c.lineCap = 'round'
    c.lineJoin = 'round'
    rect(-4.3, -8.4, 8.6, 16, 2.8, '#00000000', col, 2.05)
    line(-1, 4.8, 1, 4.8, col, 1.8)
    if (on) {
      for (const k of [-1, 1]) {
        c.beginPath()
        c.arc(0, 0, 9.2, k > 0 ? -0.62 : Math.PI - 0.62, k > 0 ? 0.62 : Math.PI + 0.62)
        c.stroke()
      }
    } else line(-8, 8, 8, -8, col, 2.3)
    c.restore()
  }

  function iconHelp(x, y, col) {
    c.save()
    c.translate(x, y)
    c.scale(1.12, 1.12)
    c.strokeStyle = col
    c.lineWidth = 2.9
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(-4.6, -4.4)
    c.bezierCurveTo(-4.6, -11.2, 4.8, -11.2, 4.8, -4.2)
    c.bezierCurveTo(4.8, 0.4, 0, -0.4, 0, 3.4)
    c.stroke()
    disk(0, 7.4, 2.05, col)
    c.restore()
  }

  function glossyCircle(cx, cy, r, on = true) {
    // 参考项目圆钮：底部投影 + 奶油厚度 + 象牙白正面 + 顶部高光
    c.save()
    c.fillStyle = 'rgba(160,96,54,0.24)'
    c.beginPath()
    c.ellipse(cx, cy + r + 2.6, r * 0.84, 3.4, 0, 0, 6.284)
    c.fill()
    c.restore()
    disk(cx, cy + 2.8, r, on ? '#f4dbb4' : '#eed3ae')
    disk(cx, cy + 1.4, r, on ? '#fff6e3' : '#ffecd2')
    const g = c.createLinearGradient(0, cy - r, 0, cy + r)
    g.addColorStop(0, on ? '#ffffff' : '#fff4e2')
    g.addColorStop(1, on ? '#fffaf0' : '#ffe8ce')
    disk(cx, cy, r, g)
    c.beginPath()
    c.arc(cx, cy, r - 3.2, Math.PI * 1.12, Math.PI * 1.88)
    c.strokeStyle = 'rgba(255,255,255,0.95)'
    c.lineWidth = 1.7
    c.lineCap = 'round'
    c.stroke()
  }

  function header({ soundOn, vibOn } = {}, cy = 26) {
    drawLogo(10, cy)
    // 右上圆形设置钮：声音 / 震动 / 怎么玩（对齐参考项目）
    const defs = [
      { id: 'mute', on: soundOn, draw: (x, y, col) => iconSound(x, y, col, soundOn) },
      {
        id: 'vibration',
        on: vibOn,
        draw: (x, y, col) => iconVibe(x, y, col, vibOn),
      },
      { id: 'help', draw: (x, y, col) => iconHelp(x, y, col) },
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
      b.draw(cx, cy, on ? '#7a4630' : '#b49c88')
      hit(b.id, cx - r, cy - r, d, d)
    })
  }

  function albumTab(y) {
    // 参考图右侧粉色贴纸页签：贴边圆钮，点击进入图鉴
    const cx = 301,
      cy = y,
      r = 21
    c.save()
    c.fillStyle = 'rgba(160,96,54,0.24)'
    c.beginPath()
    c.ellipse(cx, cy + r + 2.6, r * 0.8, 3.2, 0, 0, 6.284)
    c.fill()
    c.restore()
    disk(cx, cy + 2.8, r, '#d94a62aa')
    const g = c.createLinearGradient(0, cy - r, 0, cy + r)
    g.addColorStop(0, '#ffa1ad')
    g.addColorStop(1, '#ff6e86')
    disk(cx, cy, r, g)
    c.beginPath()
    c.arc(cx, cy, r - 2.4, Math.PI * 1.12, Math.PI * 1.88)
    c.strokeStyle = '#ffd3d6cc'
    c.lineWidth = 1.8
    c.lineCap = 'round'
    c.stroke()
    iconBook(cx, cy - 5.4, '#ffffff', 0.86)
    c.font = '800 9.5px ' + font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#ffffff'
    c.fillText('图鉴', cx, cy + 10.4)
    hit('album', cx - r, cy - r, r * 2, r * 2)
  }

  function titleChip(name, meta, index, total, y) {
    const hasCount = Number.isFinite(total) && total > 0,
      hasMeta = !!meta
    // 量取宽度
    c.font = '800 15px ' + font
    const tw = c.measureText(name).width
    let mw = 0,
      cw = 0
    if (hasMeta) {
      c.font = '700 11px ' + font
      mw = c.measureText(meta).width
    }
    const countText = hasCount
      ? String((index || 0) + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0')
      : ''
    if (hasCount) {
      c.font = '700 11px ' + font
      cw = c.measureText(countText).width
    }
    const padX = 12,
      gapMeta = 6,
      gapCount = 9
    let width = padX * 2 + tw
    if (hasMeta) width += gapMeta + mw + 8
    if (hasCount) width += gapCount + cw
    width = Math.min(width, 306)
    const height = 25,
      x = 160 - width / 2,
      ty = y - height / 2
    rect(x, ty + 2, width, height, height / 2, '#d9a26a33')
    rect(x, ty, width, height, height / 2, '#fffdf3e6', '#f0dcc0', 1)
    let tx = x + padX
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.font = '800 15px ' + font
    c.fillStyle = ink
    c.fillText(name, tx, y + 0.6, tw + 1)
    tx += tw
    if (hasMeta) {
      tx += gapMeta
      c.font = '700 11px ' + font
      c.fillStyle = '#a68a70'
      c.fillText('·', tx, y + 0.6)
      tx += 8
      c.fillText(meta, tx, y + 0.6, mw + 1)
      tx += mw
    }
    if (hasCount) {
      c.font = '700 11px ' + font
      c.fillStyle = '#a68a70'
      c.textAlign = 'right'
      c.fillText(countText, x + width - padX, y + 0.7, cw + 1)
    }
  }

  function brand(y) {
    c.save()
    c.translate(160, y)
    spark(-86, -18, 11, hot, 0.3)
    spark(88, 16, 10, '#ffd166', -0.3)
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
      g.addColorStop(0, 'rgba(150,74,42,0.27)')
      g.addColorStop(0.55, 'rgba(150,74,42,0.11)')
      g.addColorStop(1, 'rgba(150,74,42,0)')
      c.fillStyle = g
      c.beginPath()
      c.arc(0, 0, bagSize * 0.45, 0, 6.284)
      c.fill()
      c.restore()
    }
    c.save()
    c.translate(160, y)
    if (wrap === 1) {
      disk(1, 6, r * 1.11, '#c49486')
      disk(0, 0, r * 1.11, '#fffffb')
      disk(0, 0, r * 1.045, '#d5cbbd')
      disk(0, 0, r * 1.032, '#fff6ed')
    }
    c.restore()
  }

  function decor(L) {
    // 参考项目里的飘浮大星星、闪光和粉色小爱心
    c.save()
    const starX = 26,
      starY = L.areaTop + 24
    const starPath = (R, r2) => {
      c.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2,
          rr = i % 2 ? r2 : R
        const px = Math.cos(a) * rr,
          py = Math.sin(a) * rr
        i ? c.lineTo(px, py) : c.moveTo(px, py)
      }
      c.closePath()
    }
    // 星星投影
    c.save()
    c.translate(starX + 1, starY + 3)
    c.rotate(-0.28)
    starPath(13.6, 6.6)
    c.fillStyle = 'rgba(160,100,50,0.26)'
    c.fill()
    c.restore()
    // 星星本体
    c.save()
    c.translate(starX, starY)
    c.rotate(-0.28)
    starPath(13.6, 6.6)
    const sg = c.createLinearGradient(0, -14, 0, 14)
    sg.addColorStop(0, '#ffe07a')
    sg.addColorStop(1, '#ffc94b')
    c.fillStyle = sg
    c.fill()
    c.strokeStyle = '#fff6dc'
    c.lineWidth = 3
    c.lineJoin = 'round'
    c.stroke()
    starPath(13.6, 6.6)
    c.fillStyle = sg
    c.fill()
    c.restore()
    // 高光与小心心
    spark(296, L.areaTop + 12, 9.5, '#fffef8', 0.2)
    spark(288, L.areaTop + 48, 4.5, '#ffd166', -0.3)
    heart(294, L.areaBottom - 16, 7.2, '#ff9bb0')
    heart(292, L.areaBottom - 18.5, 2.4, '#ffd3dc')
    spark(20, L.areaBottom - 42, 5, '#ffb8c4', 0.4)
    spark(302, L.cy + L.bagSize * 0.3, 4.5, '#fffdf5', 0.2)
    c.restore()
  }

  // 提示/状态文字（参考项目 hint / flavor）
  function hintText(s, y, opts = {}) {
    const size = opts.size || 14.2,
      textStr = String(s || '')
    c.font = '800 ' + size + 'px ' + font
    const tw = Math.min(282, c.measureText(textStr).width)
    const hand = !!opts.hand,
      iconW = hand ? size * 1.5 : 0,
      gap = hand ? size * 0.48 : 0,
      total = iconW + gap + tw,
      x0 = 160 - total / 2
    if (hand) drawHand(x0 + iconW / 2, y, iconW * 1.05)
    c.save()
    c.font = '800 ' + size + 'px ' + font
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillStyle = opts.color || '#8f5a3a'
    if ('letterSpacing' in c) c.letterSpacing = '0.4px'
    c.fillText(textStr, x0 + iconW + gap, y + 0.5, 282)
    if ('letterSpacing' in c) c.letterSpacing = '0px'
    c.restore()
  }

  function bagToggle(y, bagged, x = 12) {
    // 左上角装袋/去袋紧凑分段开关（保留玩法，不占用底部参考布局）
    const width = 92,
      height = 25,
      half = width / 2
    rect(x, y + 2, width, height, height / 2, '#db995b55')
    rect(x, y, width, height, height / 2, '#fffdf5')
    c.save()
    roundPath(x, y, width, height, height / 2)
    c.clip()
    c.beginPath()
    c.arc(x + width / 2, y + height + 2, width / 2, Math.PI * 1.08, Math.PI * 1.92)
    c.strokeStyle = '#ffeac9'
    c.lineWidth = 3
    c.stroke()
    c.restore()
    rect(bagged ? x + half + 1.8 : x + 1.8, y + 1.8, half - 3.6, height - 3.6, (height - 3.6) / 2, '#7a4630')
    c.font = '800 10.5px ' + font
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = bagged ? '#b5927a' : '#fffdf5'
    c.fillText('去袋', x + half / 2, y + height / 2 + 0.6)
    c.fillStyle = bagged ? '#fffdf5' : '#b5927a'
    c.fillText('装袋', x + half + half / 2, y + height / 2 + 0.6)
    hit('wrap', x, y, width, height)
  }

  function thumbFor(id) {
    const key = THUMB_KEYS[id]
    return key ? view.images?.[key] : null
  }

  function drawThumb(id, cx, cy, s, rot = 0) {
    const atlas = view.images?.catalog
    c.save()
    c.translate(cx, cy)
    c.rotate(rot)
    c.beginPath()
    c.arc(0, 0, s / 2 + 1.2, 0, 6.284)
    c.clip()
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
      c.fillStyle = '#ffe7c4'
      c.beginPath()
      c.arc(0, 0, s / 2, 0, 6.284)
      c.fill()
      paw(0, 1, s * 0.2, '#e0a473')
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
    // 药丸容器：投影 + 奶油厚度 + 象牙白正面
    c.save()
    c.fillStyle = 'rgba(160,96,54,0.24)'
    c.beginPath()
    c.ellipse(sx + pillW / 2, cy + pillH / 2 + 3.2, pillW / 2 * 0.94, 4.2, 0, 0, 6.284)
    c.fill()
    c.restore()
    rect(sx, cy - pillH / 2 + 3.4, pillW, pillH, pillH / 2, '#f1d7b1')
    rect(sx, cy - pillH / 2 + 1.6, pillW, pillH, pillH / 2, '#fff6e6')
    const pg = c.createLinearGradient(0, cy - pillH / 2, 0, cy + pillH / 2)
    pg.addColorStop(0, '#ffffff')
    pg.addColorStop(1, '#fffaf2')
    rect(sx, cy - pillH / 2, pillW, pillH, pillH / 2, pg)
    // 顶部高光弧
    c.save()
    roundPath(sx, cy - pillH / 2, pillW, pillH, pillH / 2)
    c.clip()
    c.beginPath()
    c.arc(sx + pillW / 2, cy + pillH / 2 - 2, pillW / 2 - 4, Math.PI * 1.06, Math.PI * 1.94)
    c.strokeStyle = '#fff1dc'
    c.lineWidth = 4
    c.stroke()
    c.restore()
    list.forEach((id, i) => {
      const bx = sx + pad + i * (d + gap),
        by = cy - d / 2,
        cx0 = bx + d / 2,
        cy0 = by + d / 2,
        on = id === current
      if (on) {
        const g = c.createRadialGradient(cx0, cy0 - 4, 2, cx0, cy0, d / 2)
        g.addColorStop(0, '#fff4d2')
        g.addColorStop(1, '#ffdf9e')
        disk(cx0, cy0, d / 2, g)
        ring(cx0, cy0, d / 2 - 1.1, '#ff8b6a', 2.4)
        ring(cx0, cy0, d / 2 - 3.4, '#fff7da', 1.2)
      } else {
        const g = c.createLinearGradient(0, by, 0, by + d)
        g.addColorStop(0, '#fffaf0')
        g.addColorStop(1, '#f4e4cf')
        disk(cx0, cy0, d / 2, g)
        c.save()
        c.beginPath()
        c.arc(cx0, cy0, d / 2, 0, 6.284)
        c.clip()
        c.beginPath()
        c.arc(cx0, cy0 + 3, d / 2, Math.PI * 1.08, Math.PI * 1.92)
        c.strokeStyle = 'rgba(206,152,96,0.32)'
        c.lineWidth = 2.4
        c.stroke()
        c.restore()
      }
      drawThumb(id, cx0, cy0, d * (on ? 0.82 : 0.78), on ? -0.14 : 0)
      hit('open' + id, bx, by, d, d)
    })
    // 粉色圆钮：重捏这一颗（参考项目右下角回转按钮）
    const rx = sx + pillW + btnGap + btnD / 2,
      rr = btnD / 2
    c.save()
    c.fillStyle = 'rgba(160,70,70,0.26)'
    c.beginPath()
    c.ellipse(rx, cy + rr + 3.2, rr * 0.78, 3.8, 0, 0, 6.284)
    c.fill()
    c.restore()
    disk(rx, cy + 3.2, rr, '#e04d66cc')
    disk(rx, cy + 1.7, rr, '#ff8fa0')
    const rg = c.createLinearGradient(0, cy - rr, 0, cy + rr)
    rg.addColorStop(0, '#ffa5b0')
    rg.addColorStop(1, '#ff6d85')
    disk(rx, cy, rr, rg)
    c.beginPath()
    c.arc(rx, cy, rr - 3.1, Math.PI * 1.12, Math.PI * 1.88)
    c.strokeStyle = '#ffd6d6dd'
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    drawResetIcon(rx, cy + 0.4, '#fffaf5', 8.1, 2.9)
    hit(resetId, rx - rr, cy - rr, btnD, btnD)
  }

  // ---------- 图鉴缩略图 ----------
  function tile(id, x, y, s) {
    const atlas = view.images?.catalog
    c.save()
    roundPath(x, y, s, s, s * 0.24)
    c.clip()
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
      c.fillStyle = '#ffe7c4'
      c.fillRect(x, y, s, s)
      paw(x + s / 2, y + s / 2, s * 0.22, '#e0a473')
    }
    c.restore()
  }

  // ---------- 试捏进度条 / 首次演示触点 ----------
  function meter(t, y) {
    const x0 = 34,
      x1 = 286,
      ww = x1 - x0,
      p = Math.max(0, Math.min(1, t.stage === 2 ? 1 : t.progress || 0))
    rect(x0, y - 4, ww, 8, 4, '#ecd9bd')
    if (p > 0) rect(x0, y - 4, Math.max(8, ww * p), 8, 4, hot)
    const kx = x0 + ww * p
    disk(kx, y, 6.2, '#fffdf5')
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
    disk(x, y, 7.5, '#fffdf5')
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
    c.fillStyle = 'rgba(116,69,38,0.4)'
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
    rect(x, y + 6, wd, hd, 26, '#ffdda9')
    rect(x, y, wd, hd, 26, '#fffae9')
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
          c.fillStyle = run.bold ? ink : '#8a6046'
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
    rect(bx, by + 3, bw, bh, 19, '#db4e6288')
    const g = c.createLinearGradient(0, by, 0, by + bh)
    g.addColorStop(0, '#ff9aa6')
    g.addColorStop(1, '#ff7287')
    rect(bx, by, bw, bh, 19, g)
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
      thumb.ctx.fillStyle = '#c98f5a99'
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

  function clipList(start, end, fn) {
    c.save()
    c.beginPath()
    c.rect(0, start, 320, end - start)
    c.clip()
    clip = { top: start, bottom: end }
    try {
      fn()
    } finally {
      clip = null
      c.restore()
    }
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
    brand,
    subject,
    decor,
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
    albumTab,
    titleChip,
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
