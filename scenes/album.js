import { toys, regular, displayTitle, crispClass } from '../catalog.js'

// v35 精简版图鉴：直接展示全部 6 款，点选即捏。
// 无喜欢、无捏过的、无今日一颗、无分类页签。
export function drawAlbum(ui, game) {
  const { button, text, ink, rect, albumTitle } = ui
  const topY = ui.safeTop, botY = ui.safeBottom
  albumTitle(10, topY + 28)
  text('共 ' + regular.length + ' 款', 312, topY + 32, 14, ink, 'right', 700, 90)
  const top = topY + 62,
    bottom = botY - 84,
    cols = 2,
    rows = Math.ceil(regular.length / cols),
    pitch = (bottom - top) / rows,
    w = 150
  regular.forEach((id, i) => {
    const x = 8 + (i % cols) * (w + 6),
      y = top + Math.floor(i / cols) * pitch,
      hh = pitch - 10,
      current = game.current.item === id
    rect(x, y + 2, w, hh, 16, '#8a5a3322')
    rect(x, y, w, hh, 16, '#fffdf6e8', current ? ui.hot : '#e4d2b8', current ? 2.4 : 1.2)
    const s = Math.min(hh - 34, w - 16)
    ui.tile(id, x + (w - s) / 2, y + 4, s)
    // 收集进度可见：捏过次数徽标（无新字形，只用 × 与数字）
    const n = game.archive.data.got[id]?.n || 0
    if (n > 0) {
      rect(x + w - 44, y + 6, 38, 18, 9, '#ff8fab')
      text('×' + n, x + w - 25, y + 15, 12, '#fffbfc', 'center', 800, 36)
    }
    text(displayTitle(id) + ' · ' + crispClass(id), x + w / 2, y + hh - 16, 15, ink, 'center', 700, w - 10)
    ui.hit('open' + id, x, y, w, hh)
  })
  button('back', '回去捏', 36, botY - 68, 248, 52, 'bold', 'reset')
}
// 旧入口保留空实现，避免残留引用报错（精简版无造型选择页）
export function drawGrid() {}
export function preview() {}
