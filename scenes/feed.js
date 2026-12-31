import { toys, regular, displayTitle, crispClass, subjectFrac, bagFrac, dist, firstItem } from '../catalog.js'

// v36 A3 奶油烘焙风 Feed：图标页眉 / 居中大标题+副提示 / 主体75%完整露出 /
// 分段装袋开关 / 重捏(图标)下一个 / 首屏红薯自动点陷演示一次。
export function createFeed(game, ui, next = () => game.next()) {
  let down = null
  // 自动演示状态机：waiting -> ring(触点圈) -> pressed(已点陷) -> hint(下面该你了) -> done
  let demo = 'waiting', demoAt = 0, demoTimer = null, userTouched = false
  const DEMO_U = 0.02, DEMO_V = -0.06
  function demoTick() {
    demoTimer = null
    if (userTouched || demo === 'done') return
    const t = game.current
    if (!t || t.item !== firstItem) { demo = 'done'; return }
    const now = game.clock()
    if (demo === 'waiting') { demo = 'ring'; demoAt = now }
    else if (demo === 'ring' && now - demoAt > 650) {
      demo = 'pressed'; demoAt = now
      try {
        t.grid.press(DEMO_U, DEMO_V, 0.52)
        setTimeout(() => { if (!userTouched) { try { t.single(DEMO_U, DEMO_V, 0.09) } catch {} game.redraw?.() } }, 200)
      } catch {}
    } else if (demo === 'pressed' && now - demoAt > 500) { demo = 'hint'; demoAt = now }
    else if (demo === 'hint' && now - demoAt > 3600) { demo = 'done' }
    game.redraw?.()
    if (demo !== 'done') demoTimer = setTimeout(demoTick, 60)
  }
  function stopDemo() {
    userTouched = true
    if (demoTimer) { clearTimeout(demoTimer); demoTimer = null }
    if (demo === 'waiting' || demo === 'ring') demo = 'done'
  }
  function command(id) {
    const data = game.archive.data
    if (id === 'again') game.restart()
    else if (id === 'next') next()
    else if (id === 'wrap') game.toggleWrap()
    else if (id === 'mute') game.toggleMute()
    else if (id === 'vibration') game.toggleHaptics()
    else if (id === 'album') {
      try { dy.enterDetail?.() } catch {}
    } else return false
    if (id !== 'mute' || !data.muted) game.sound.fx('tap')
    return true
  }
  function input(type, p, id) {
    if (type === 'down') stopDemo()
    if (type === 'down') {
      if (!p.inside || down) { down = null; return }
      down = { id, start: game.clock(), p }
      const t = game.current
      if (!ui.command(p) && t.stage !== 2 && t.hitTest(p.u, p.v)) t.grid.press(p.u, p.v, 0.52)
      return
    }
    if (!down || down.id !== id) return
    if (!p.inside || type === 'cancel' || dist(p.x, p.y, down.p.x, down.p.y) > 10) { down = null; return }
    if (type !== 'up') return
    const click = down
    down = null
    if (game.clock() - click.start > 900) return
    const cmd = ui.command(p)
    if (cmd && command(cmd)) return
    const t = game.current
    if (t.stage === 2) {
      if (t.material.candies && t.wear.sweets < 5) t.single(p.u, p.v, p.radius)
      else if (t.fizz?.find(p.u, p.v) || t.encounter?.find(p.u, p.v) || t.findBit(p.u, p.v, p.radius) >= 0) t.single(p.u, p.v, p.radius)
      else if (t.hitTest(p.u, p.v)) t.single(p.u, p.v, p.radius)
      else if (t.bagged) t.single(p.u, p.v, p.radius)
    } else {
      const { u, v, radius } = click.p
      const onToy = t.hitTest(u, v) || t.findBit(u, v, radius) >= 0
      if (t.single(u, v, radius) && onToy) game.recordTouch()
    }
  }
  function draw() {
    const t = game.current, data = game.archive.data
    // v37：与详情同等缩放（构图按全屏），安全区只锚定页眉与底部按钮，
    // 不再整页缩小。按钮行左收避开宿主右侧互动列。
    const topY = ui.safeTop, botY = ui.safeBottom
    ui.begin(toys[t.item].color)
    ui.header({
      index: Math.max(0, regular.indexOf(t.item)),
      total: regular.length,
      soundOn: !data.muted,
      vibOn: data.haptics !== false,
    }, topY + 22)
    ui.text(displayTitle(t.item), 160, topY + 62, 34, ui.ink, 'center', 800, 300)
    const isFirst = t.item === firstItem
    if (isFirst && demo === 'waiting' && !userTouched && !demoTimer && t.stage === 0)
      demoTimer = setTimeout(demoTick, 600)
    const hint = isFirst && !userTouched && (demo === 'hint' || demo === 'pressed' || t.stage > 0) ? '下面该你了，点一点试试'
      : crispClass(t.item) + ' · ' + (crispClass(t.item) === '硬脆'
          ? (t.bagged ? '隔着袋子，敲一敲硬壳' : '敲一敲硬壳，听它崩开')
          : (t.bagged ? '隔着袋子，点出第一个小坑' : '点一点酥皮，听它裂开'))
    ui.text(hint, 160, topY + 88, 15, '#a68a70', 'center', 700, 300)
    const toggleY = botY - 118
    const areaTop = topY + 104, areaBottom = toggleY - 6
    // v41 袋子外框统一（78% 屏宽，Feed 小 8 留安全余量），物品在袋内按属性
    // 分档缩小（草莓45%…西瓜68%），袋内留白真实；去袋物品大小不变
    const bagSize = Math.min(bagFrac * 320 - 8, botY - topY - 189)
    const size = (bagSize * subjectFrac(t.item)) / bagFrac
    const cy = (areaTop + areaBottom) / 2 + 2
    ui.subject(t, cy, size, true, bagSize)
    if (isFirst && (demo === 'ring' || demo === 'pressed'))
      ui.demoRing(160 + DEMO_U * size, cy + DEMO_V * size, game.clock() - demoAt)
    ui.bagToggle(toggleY, t.bagged)
    ui.button('again', '重捏', 16, botY - 72, 112, 52, 'light', 'reset')
    ui.button('next', '下一个', 136, botY - 72, 128, 52, 'bold', 'next')
    ui.text('详情解锁 · 双指捏碎脆皮', 140, botY - 9, 15, '#a68a70', 'center', 700, 260)
  }
  return {
    get toy() { return game.current },
    input, draw,
    cancel() { down = null; game.current.cancel() },
  }
}
