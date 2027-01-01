import { toys, regular, displayTitle, crispClass, subjectFrac, bagFrac, dist, firstItem } from '../catalog.js'

// 参考 vc_nienie 布局：左上品牌 + 右上圆钮 / 居中大主体 / 底部提示 + 缩略图导航。
// 保留原有玩法：分段装袋开关、重捏、图鉴、音效/震动开关与首次自动破皮演示。
export function createFeed(game, ui, next = () => game.next(), openAlbum = null) {
  let down = null
  // 自动演示状态机：waiting -> ring(触点圈) -> cracked(已破皮) -> hint(下面该你了) -> done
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
      // 首次进入演示：触点圈收拢到位置时直接破皮，不再先按压把整只红薯压小一圈
      demo = 'cracked'; demoAt = now
      try {
        t.single(DEMO_U, DEMO_V, 0.09)
      } catch {}
      game.redraw?.()
    } else if (demo === 'cracked' && now - demoAt > 500) { demo = 'hint'; demoAt = now }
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
    else if (id === 'wrap-on' || id === 'wrap-off') {
      // 分段点已选半区无动作（不切换、不出声）；点另一半才切换
      if ((id === 'wrap-on') !== game.current.bagged) game.toggleWrap()
      return true
    }
    else if (id === 'mute') game.toggleMute()
    else if (id === 'vibration') game.toggleHaptics()
    else if (id === 'help') {
      ui.openHelp()
      game.redraw?.()
      return true
    } else if (id === 'album') {
      // 先登记图鉴意图（pendingAlbum），进详情场景后由 main 消费并打开图鉴；
      // 无宿主或进入失败时才在本地打开，避免意图被切场景的 unmount 冲掉。
      let requested = false
      try {
        if (typeof dy.enterDetail === 'function') {
          openAlbum?.()
          const pending = dy.enterDetail()
          if (pending && typeof pending.catch === 'function')
            pending.catch(() => openAlbum?.(true))
          requested = true
        }
      } catch {}
      if (!requested) openAlbum?.(true)
    } else if (id && id.startsWith('open')) {
      const i = Number(id.slice(4))
      if (regular.includes(i) && i !== game.current.item) {
        // 先确保分包/模型就绪再切换，避免点选后卡在占位帧像点不了
        const ready = game.ensure?.(i)
        if (ready && typeof ready.then === 'function')
          ready.catch(() => {}).finally(() => {
            if (game.current.item !== i) game.swap(i)
            game.redraw?.()
          })
        else game.swap(i)
      }
      if (id !== 'mute' || !data.muted) game.sound.fx('tap')
      game.redraw?.()
      return true
    } else return false
    if (id !== 'mute' || !data.muted) game.sound.fx('tap')
    return true
  }
  function input(type, p, id) {
    if (ui.helpOpen) {
      if (type === 'up' && p?.inside) {
        ui.closeHelp()
        game.redraw?.()
      }
      return true
    }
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
    const L = ui.playLayout()
    ui.begin(toys[t.item].color)
    ui.header({
      soundOn: !data.muted,
      vibOn: data.haptics !== false,
    }, L.headerY)
    const isFirst = t.item === firstItem
    if (isFirst && demo === 'waiting' && !userTouched && !demoTimer && t.stage === 0)
      demoTimer = setTimeout(demoTick, 600)
    const perItem = {
      100: '点一点，捏开流蜜',
      16: '敲一敲冰壳，咔嚓脆',
      12: '敲碎糖衣，听它崩开',
      80: '点一点，掰开酥皮',
      101: '敲开糖衣，听它裂开',
      102: '点一点，掰开酥壳',
    }
    const hint =
      isFirst && !userTouched && (demo === 'hint' || demo === 'cracked' || t.stage > 0)
        ? '该你啦，点一点'
        : perItem[t.item] || '点一点试试'
    const size = (L.bagSize * subjectFrac(t.item)) / bagFrac
    ui.subject(t, L.cy, size, true, L.bagSize)
    if (isFirst && (demo === 'ring' || demo === 'cracked')) {
      const [ox, oy] = ui.tiltPoint(DEMO_U * size, DEMO_V * size)
      ui.demoRing(160 + ox, L.cy + oy, game.clock() - demoAt)
    }
    ui.hintText(hint, L.hintY, { hand: true, size: 12.5 })
    ui.actionRow(L.toggleY, t.bagged, 'again')
    ui.hintText('进入详情，双手滑着捏更解压', L.guideY, { size: 11.5, cx: 146, color: '#b06a86' })
    ui.signatureFx?.(t, L.cy, L.bagSize)
    if (ui.helpOpen) ui.help()
  }
  return {
    get toy() { return game.current },
    input, draw, stopDemo,
    cancel() { down = null; game.current.cancel() },
  }
}
