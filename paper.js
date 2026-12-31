import { safeBox } from './safe.js'

// 奶油烘焙风格：统一线描图标 + 分段开关 + 主体突出
const palettes = [
  ['#fdf6ec', '#f8ecd9', '#f2e0c8', '#ef7d1a', '#4a2418'],
  ['#fdf6ec', '#f8ecd9', '#f2e0c8', '#ef7d1a', '#4a2418'],
  ['#fdf6ec', '#f8ecd9', '#f2e0c8', '#ef7d1a', '#4a2418'],
  ['#fdf6ec', '#f8ecd9', '#f2e0c8', '#ef7d1a', '#4a2418'],
  ['#fdf6ec', '#f8ecd9', '#f2e0c8', '#ef7d1a', '#4a2418'],
]

export function makePaper(view) {
  const paper = view.paper
  let c = view.context2d,
    listSurface,
    listContext,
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
    safeBottom = 600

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

  function rect(x, y, width, height, r, fill, stroke, lw = 1) {
    const ctx = c
    r = Math.min(r, width / 2, height / 2)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + width, y, x + width, y + height, r)
    ctx.arcTo(x + width, y + height, x, y + height, r)
    ctx.arcTo(x, y + height, x, y, r)
    ctx.arcTo(x, y, x + width, y, r)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    if (stroke) {
      ctx.lineWidth = lw
      ctx.strokeStyle = stroke
      ctx.stroke()
    }
  }

  function text(s, x, y, size, color = ink, align = 'center', weight = 500, max = 312) {
    size = size < 14 ? size + 1.8 : size < 16 ? size + 1 : size
    c.font = weight + ' ' + size + 'px ' + font
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(String(s), x, y, max)
  }

  function button(id, name, x, y, bw, bh, style = 'light', icon = '') {
    const dark = style === 'bold',
      accent = style === 'accent',
      lit = style === 'selected'
    const fill = dark ? hot : accent ? hot : lit ? '#bfe8cf' : '#ffffff'
    const col = dark || accent ? '#fffdf5' : ink,
      r = Math.min(bh * 0.51, 22)
    rect(x, y + 3, bw, bh, r, dark || accent ? '#b34a0855' : '#8a5a3326')
    rect(x, y, bw, bh, r, fill, lit ? ink : dark || accent ? null : ink, lit ? 1.6 : 1.4)
    const size = bh < 37 ? 14 : bw < 95 ? 16 : bh >= 46 ? 18 : 17
    if (icon) {
      const ox =
          x + bw / 2 - ((name.length - (name.match(/[0-9 /]/g) || []).length * 0.5) * size) / 2 - 8,
        oy = y + bh * 0.51
      if (icon === 'heart') heart(ox, oy, 8, col)
      if (icon === 'spark') spark(ox, oy, 9, col, 0.24)
      if (icon === 'paw') paw(ox, oy, 8, col)
      if (icon === 'reset') {
        c.beginPath(); c.arc(ox, oy, 7, -0.4, 4.6); c.strokeStyle = col; c.lineWidth = 2; c.lineCap = 'round'; c.stroke()
        line(ox + 7, oy - 6, ox + 7, oy - 1, col, 2); line(ox + 7, oy - 6, ox + 2, oy - 6, col, 2)
      }
      if (icon === 'next') { line(ox - 3, oy - 5, ox + 3, oy, col, 2); line(ox + 3, oy, ox - 3, oy + 5, col, 2) }
      if (icon === 'up') {
        line(ox - 5, oy + 2, ox, oy - 3, col)
        line(ox, oy - 3, ox + 5, oy + 2, col)
      }
    }
    text(
      name,
      x + bw / 2 + (icon ? 10 : 0),
      y + bh * 0.49,
      size,
      col,
      'center',
      700,
      bw - (icon ? 30 : 7),
    )
    hit(id, x, y, bw, bh)
  }

  function drawHeart(x, y, r, color) {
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

  function line(x, y, u, v, col, lw = 2) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.strokeStyle = col
    c.lineWidth = lw
    c.lineCap = 'round'
    c.stroke()
  }

  function drawSpark(x, y, r, color, spin = 0) {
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

  function drawPaw(x, y, r, color) {
    disk(x, y + r * 0.24, r * 0.58, color)
    for (const [a, b] of [
      [-0.77, -0.23],
      [-0.31, -0.76],
      [0.31, -0.76],
      [0.77, -0.23],
    ])
      disk(x + a * r, y + b * r, r * 0.265, color)
  }

  function drawReset(x, y, color) {
    c.beginPath()
    c.arc(x, y, 7, -0.4, 4.6)
    c.strokeStyle = color
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    c.beginPath()
    c.moveTo(x + 7, y - 6)
    c.lineTo(x + 7, y - 1)
    c.strokeStyle = color
    c.lineWidth = 2
    c.stroke()
    c.beginPath()
    c.moveTo(x + 7, y - 6)
    c.lineTo(x + 2, y - 6)
    c.strokeStyle = color
    c.lineWidth = 2
    c.stroke()
  }

  function drawNext(x, y, color) {
    c.beginPath()
    c.moveTo(x - 3, y - 5)
    c.lineTo(x + 3, y)
    c.strokeStyle = color
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    c.beginPath()
    c.moveTo(x + 3, y)
    c.lineTo(x - 3, y + 5)
    c.strokeStyle = color
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
  }

  function drawUp(x, y, color) {
    c.beginPath()
    c.moveTo(x - 5, y + 2)
    c.lineTo(x, y - 3)
    c.strokeStyle = color
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
    c.beginPath()
    c.moveTo(x, y - 3)
    c.lineTo(x + 5, y + 2)
    c.strokeStyle = color
    c.lineWidth = 2
    c.lineCap = 'round'
    c.stroke()
  }

  function disk(x, y, r, color) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, 6.284)
    c.fill()
  }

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

  function begin(theme) {
    list = null
    view.hideRows?.()
    const pal = palettes[theme]
    ink = pal[4]
    hot = pal[3]
    buttons = []
    loc = null
    c.setTransform(paper.width / w, 0, 0, paper.height / h, 0, 0)
    c.globalAlpha = 1
    c.fillStyle = pal[0]
    const bg = c.createLinearGradient(0, 0, w * 0.42, h)
    bg.addColorStop(0, pal[0])
    bg.addColorStop(0.51, pal[1])
    bg.addColorStop(1, pal[2])
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.globalAlpha = 0.32
    if (view.images.table) c.drawImage(view.images.table, 0, 0, w, h)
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

  function brand(y) {
    drawSpark(56, y + 4, 13, hot, 0.3)
    drawSpark(264, y + 4, 13, '#2e7d5b', -0.3)
    text('脆皮捏捏', 160, y + 6, 36, ink)
  }

  function subject(toy, y, size, decor = true, bagSize = size) {
    loc = { x: left + 160 * scale, y: top + y * scale, size: size * scale, bagSize: bagSize * scale }
    const r = size * 0.406,
      wrap = toy.bagged ? 2 : toy.recipe?.wrap === 1 ? 1 : 0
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

  function header({ index, total, soundOn, vibOn, albumId = 'album' }, cy = 36) {
    // v35 页眉：左图鉴圆钮+编号，右声音/震动圆钮（对标参考图）
    function circleBtn(id, cx, cy, r, label, drawIcon, on = true) {
      disk(cx, cy + 2, r, '#8a5a3322')
      disk(cx, cy, r, '#fffdf8')
      c.beginPath()
      c.arc(cx, cy, r, 0, 6.284)
      c.strokeStyle = ink
      c.lineWidth = 1.4
      c.stroke()
      drawIcon(cx, cy - 4, on ? ink : '#b09a86')
      text(label, cx, cy + r - 9, 11, on ? ink : '#b09a86', 'center', 700, r * 2)
      if (id) hit(id, cx - r, cy - r, r * 2, r * 2)
    }
    circleBtn(albumId, 34, cy, 24, '图鉴', (x, y, col) => {
      // 打开的书：两页 + 中缝，统一 1.8 线宽
      c.beginPath(); c.moveTo(x, y - 7); c.quadraticCurveTo(x - 5, y - 9, x - 9, y - 7)
      c.lineTo(x - 9, y + 6); c.quadraticCurveTo(x - 5, y + 4, x, y + 6)
      c.quadraticCurveTo(x + 5, y + 4, x + 9, y + 6); c.lineTo(x + 9, y - 7)
      c.quadraticCurveTo(x + 5, y - 9, x, y - 7); c.closePath()
      c.strokeStyle = col; c.lineWidth = 1.8; c.lineJoin = 'round'; c.stroke()
      line(x, y - 7, x, y + 6, col, 1.8)
    })
    text(
      String(index + 1).padStart(2, '0') + ' / ' + String(total).padStart(2, '0'),
      74,
      cy + 1,
      17,
      ink,
      'left',
      700,
      80,
    )
    circleBtn(
      'mute',
      242,
      cy,
      23,
      '声音',
      (x, y, col) => {
        c.beginPath()
        c.moveTo(x - 8, y - 3)
        c.lineTo(x - 5, y - 3)
        c.lineTo(x, y - 8)
        c.lineTo(x, y + 8)
        c.lineTo(x - 5, y + 3)
        c.lineTo(x - 8, y + 3)
        c.closePath()
        c.fillStyle = col
        c.fill()
        if (soundOn)
          for (const r of [4, 8]) {
            c.beginPath()
            c.arc(x, y, r, -0.82, 0.82)
            c.strokeStyle = col
            c.lineWidth = 1.8
            c.stroke()
          }
        else {
          line(x + 3, y - 3, x + 8, y + 3, col, 1.8)
          line(x + 3, y + 3, x + 8, y - 3, col, 1.8)
        }
      },
      soundOn,
    )
    circleBtn(
      'vibration',
      292,
      cy,
      23,
      '震动',
      (x, y, col) => {
        rect(x - 4, y - 8, 8, 15, 2, '#ffffff00', col, 1.8)
        if (vibOn)
          for (const k of [-1, 1]) {
            line(x + 7 * k, y - 4, x + 7 * k, y + 4, col, 1.8)
            line(x + 10 * k, y - 2, x + 10 * k, y + 2, col, 1.5)
          }
        else line(x - 8, y + 8, x + 8, y - 8, col, 2)
      },
      vibOn,
    )
  }

  function subtitle(name, y) {
    text(name, 160, y, 16, hot)
  }

  function bagToggle(y, bagged) {
    // A3 分段开关：选中半边深棕底白字，未选中透明深棕字，滑块不遮字
    const x = 78, w = 164, h = 40, half = w / 2
    rect(x, y + 2, w, h, 20, '#8a5a3322')
    rect(x, y, w, h, 20, '#fffdf8', '#d8c3a8', 1.2)
    rect(bagged ? x + half + 3 : x + 3, y + 3, half - 6, h - 6, 17, '#4a2418')
    text('去袋', x + half / 2, y + h / 2 + 1, 16, bagged ? '#a68a70' : '#fffdf5', 'center', 700, 60)
    text('装袋', x + half + half / 2, y + h / 2 + 1, 16, bagged ? '#fffdf5' : '#a68a70', 'center', 700, 60)
    hit('wrap', x, y, w, h)
  }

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
      thumb.ctx.fillStyle = '#99563299'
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

  function point(x, y) {
    const inside = x >= 0 && x <= w && y >= 0 && y <= h
    return {
      x: (x - left) / scale,
      y: (y - top) / scale,
      inside,
      u: loc ? (x - loc.x) / loc.size : 0,
      v: loc ? (y - loc.y) / loc.size : 0,
      radius: loc ? Math.max(0.06, (w * 44) / 720 / loc.size) : 0,
    }
  }

  return {
    layout,
    begin,
    brand,
    subject,
    point,
    rect,
    disk,
    text,
    button,
    hit,
    subtitle,
    header,
    bagToggle,
    rows: view.getRow ? rows : null,
    moveRows,
    command,
    get c() {
      return c
    },
    setFont(f) {
      font = f
    },
    get H() {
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