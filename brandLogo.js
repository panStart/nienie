// 咔滋捏捏品牌 logo：裂壳团子 + 「咔滋捏捏」双色贴纸字标。
// 纸面页眉/开场动画与袋子上的品牌贴纸共用同一份绘制逻辑，保证品牌形象一致。
// env 提供：progress(0~1 裂壳动画进度，静态贴纸传 1)、font、linGrad、radGrad、disk、spark、line。

// 双色贴纸字：投影 + 白色贴纸底边 + 立体挤出 + 正面渐变。
// logo 与图鉴标题共用，保证文字样式一致；parts: {t, style(0深/1粉), size, dy, rot}
export function drawStickerText(c, parts, x, cy, env) {
  const { font, linGrad } = env
  c.save()
  c.translate(x, cy)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const gap = 1.6
  const widths = parts.map((p) => {
    c.font = '900 ' + p.size + 'px ' + font
    return c.measureText(p.t).width
  })
  const xs = []
  let cur = 0
  parts.forEach((p, i) => {
    xs.push(cur)
    cur += widths[i] + gap
  })
  const each = (fn) =>
    parts.forEach((p, i) => {
      c.save()
      c.font = '900 ' + p.size + 'px ' + font
      c.translate(xs[i], p.dy || 0)
      c.rotate(p.rot || 0)
      fn(p, i)
      c.restore()
    })
  const maxSize = Math.max(...parts.map((p) => p.size))
  const k = maxSize / 29.5
  // 投影
  c.save()
  c.translate(0.4 * k, 3.4 * k)
  c.lineWidth = 6 * k
  c.strokeStyle = 'rgba(140,50,88,0.32)'
  c.fillStyle = 'rgba(140,50,88,0.32)'
  each((p) => {
    c.strokeText(p.t, 0, 0)
    c.fillText(p.t, 0, 0)
  })
  c.restore()
  // 白色贴纸底边（略厚的粉色下层 + 白色上层）
  c.lineWidth = 7 * k
  c.strokeStyle = '#efc9d6'
  each((p) => {
    c.translate(0, 1.4 * k)
    c.strokeText(p.t, 0, 0)
  })
  c.lineWidth = 6 * k
  c.strokeStyle = '#fff8fa'
  each((p) => c.strokeText(p.t, 0, 0))
  // 立体挤出层（向下错开的深色字边）
  each((p) => {
    const dark = p.style === 0 ? '#48202f' : '#c2405d'
    c.fillStyle = dark
    c.strokeStyle = dark
    c.lineWidth = 1.1 * k
    c.translate(0, 1.9 * k)
    c.strokeText(p.t, 0, 0)
    c.fillText(p.t, 0, 0)
  })
  // 正面渐变
  each((p) => {
    const g = linGrad(
      0,
      -p.size * 0.5,
      0,
      p.size * 0.5,
      p.style === 0
        ? [[0, '#82465c'], [0.55, '#6b3548'], [1, '#542639']]
        : [[0, '#ffb6c3'], [0.55, '#ff8ba2'], [1, '#ef5e7d']],
    )
    c.fillStyle = g
    c.fillText(p.t, 0, 0)
  })
  c.restore()
  return cur - gap
}

export function drawBrandLogo(c, x, cy, env) {
  const { progress = 1, font, linGrad, radGrad, disk, spark, line, iconOnly = false, print = false } = env
  const p = progress
  c.save()
  c.translate(x, cy)
  c.rotate(-0.06)
  // 裂壳团子图标（立体版：贴纸厚边 + 投影 + 果冻渐变与高光）
  c.save()
  c.translate(15, 1)
  c.rotate(-0.06)
  c.scale(1.07, 1.07)
  // 落影（袋面印刷版只留贴合的窄接触影，不做浮起投影）
  c.save()
  c.fillStyle = print ? 'rgba(150,55,95,0.10)' : 'rgba(150,55,95,0.28)'
  c.beginPath()
  c.ellipse(0.6, print ? 12.9 : 13.6, 12.2, print ? 2.2 : 3.2, 0, 0, 6.284)
  c.fill()
  c.restore()
  // 白色贴纸外描边（带粉色厚底边；印刷版底边收薄，像油墨印在膜上）
  c.save()
  c.translate(print ? 0.25 : 0.8, print ? 0.55 : 1.8)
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
  c.ellipse(0.5, print ? 2.2 : 3.4, 11.8, 10.7, 0, 0, 6.284)
  c.fillStyle = '#cc466b'
  c.fill()
  const bg = radGrad(-4.4, -0.6, 1.2, 0, 1.6, 13.6, [[0, '#ffd9e0'], [0.45, '#ff92a6'], [1, '#ef4f77']])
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
    const honey = radGrad(-0.4, -8.2, 0.5, 0, -6.6, 7.4, [[0, '#fff6c2'], [0.5, '#ffd166'], [1, '#ffad3d']])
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
  c.translate(0.4, print ? 0.7 : 1.9)
  c.fillStyle = '#c56f3e'
  shellPath(1)
  c.fill()
  shellPath(-1)
  c.fill()
  c.restore()
  const shellFill = (dir) => {
    const inner = shellInner(dir)
    const g = linGrad(0, -13.2, 0, -1.2, [[0, '#fff4d6'], [0.5, '#ffd58f'], [1, '#ee9f50']])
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
  if (iconOnly) {
    c.restore()
    return
  }
  // 小星闪光（蜜色）
  spark(31, -13.4, 5.2, '#ffb347', 0.25)
  spark(33.4, -14.0, 2.5, '#fff4f7', 0.25)
  // 双色贴纸字：大字「咔滋」+ 略小错落的「捏捏」，带立体挤出边
  drawStickerText(c, [
    { t: '咔滋', style: 0, size: 29.5, dy: -1.4, rot: -0.03 },
    { t: '捏捏', style: 1, size: 24.5, dy: 3.0, rot: 0.035 },
  ], 33, 0, { font, linGrad })
  c.restore()
}
