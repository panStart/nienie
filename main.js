import { pointerToCanvasUV } from './pointer-coordinates.js'
import { createRenderer } from './renderer.js'
import { makePaper } from './paper.js'
import { createSession } from './session.js'
import { createArchive } from './archive.js'
import { archiveInterval } from './platform.js'
import { makeSound } from './sound.js'
import { createFeed } from './scenes/feed.js'
import { figureCache } from './cache.js'
import { rootFor } from './groups.js'
import { toys, firstItem, regular, displayTitle } from './catalog.js'
import { createGallery } from './gallery.js'

const ready = dy.deferFeedReady()
const canvas = document.getElementById('game')
const view = createRenderer(canvas),
  ui = makePaper(view)
const sound = makeSound()
const clock = () => performance.now()
const archive = createArchive(
  dy,
  () => {
    sound.setMuted(archive.data.muted)
    // Cloud progress and preferences may arrive after the first tap. Keep the active toy.
    invalidate(true)
  },
  archiveInterval,
)
const game = createSession(archive, sound, clock)
game.gallery = createGallery()
game.redraw = () => invalidate(true)
let pendingNext = false,
  mountPack,
  loading = null
const cache = figureCache(
  async (id) => {
    await mountPack(id)
    if (!disposed) await view.loadToy(toys[id].id, rootFor(id))
  },
  (id) => view.release(toys[id].id),
)
game.ensure = (id) => (id === firstItem ? Promise.resolve() : cache.get(id))
const available = (id) => id === firstItem || cache.has(id)
function loadActive(toy) {
  if (!loading) {
    loading = toy
    game
      .ensure(toy.item)
      .catch((err) => {
        if (active?.toy === toy) failed = 'toy'
        console.warn('加载失败', err)
      })
      .finally(() => {
        loading = null
        invalidate(true)
      })
  }
}
function placeholder(toy) {
  paperKey = null
  ui.begin(toys[firstItem].color)
  const L = ui.playLayout()
  ui.header({ soundOn: true, vibOn: true }, L.topY + 36)
  if (!failed && view.images.first && (!toy || toy.item === firstItem)) {
    // 与真实袋框同尺寸同位置，避免占位帧切到真实渲染时跳动
    const size = L.bagSize
    ui.c.drawImage(view.images.first, 160 - size / 2, L.cy - size / 2, size, size)
    ui.bagToggle(L.toggleY, true)
    ui.hintText(displayTitle(firstItem) + ' · ' + toys[firstItem].kind, L.nameY, { size: 12.5, cx: 148 })
    ui.nav({ items: regular, current: firstItem, y: L.navY, resetId: 'again' })
    ui.hintText(failed ? '加载没成，点一下再试' : '马上好…', L.hintY, { hand: true, size: 12.5 })
  } else if (toy) {
    ui.tile(toy.item, 160 - 100, L.cy - 100, 200)
    ui.hintText(failed ? '加载没成，点一下再试' : '马上好…', L.hintY, { hand: true })
  } else {
    ui.brand(L.cy)
    ui.hintText(failed ? '加载没成，点一下再试' : '马上好…', L.hintY)
  }
  view.upload()
  view.paint(null, null, clock(), width, height)
  last = 0
  // First frame is on screen (placeholder) — signal ready without waiting
  // for images, per container.feed-blocked-by-image.
  if (!announced) {
    announced = true
    ready()
    archive.read()
    // 占位帧期间就绪后立刻预载详情模块与图鉴缩略图，避免底部选款一直显示占位
    if (wanted === 'feed') setTimeout(fetchDetail, 40)
  }
}
function openAlbum() {
  if (detail) {
    detail.openAlbum()
    active = detail
    invalidate(true)
  } else {
    pendingAlbum = true
    fetchDetail()
  }
}
const feed = createFeed(game, ui, () => {
  if (detail) game.next()
  else {
    pendingNext = true
    fetchDetail()
  }
}, openAlbum)
let active = null,
  wanted = 'feed',
  detail = null,
  detailLoading = false,
  pendingAlbum = false
let paused = true,
  disposed = false,
  announced = false,
  assets = false,
  failed = '',
  lost = false
let snapshot = null,
  width = 0,
  height = 0,
  last = 0,
  frame = null,
  dirty = true,
  paintAt = -Infinity
dy.setPreferredFramesPerSecond?.(60)

function layout() {
  paperKey = null
  active?.cancel()
  width = window.innerWidth
  height = window.innerHeight
  view.resize(width, height)
  ui.layout(width, height, snapshot, wanted)
  invalidate(true)
}
function invalidate(immediate = false) {
  dirty = true
  if (immediate) paintAt = -Infinity
  schedule()
}
function schedule() {
  if (!paused && !disposed && !lost && frame === null) frame = requestAnimationFrame(tick)
}
let drawnShadow, drawnBars, drawnGrade, paperKey, warmJob, warmed, logoStarted = false
function prepareToy(toy) {
  if (!toy || toy.wear.cells || warmed === toy.wear || toy.hand || warmJob != null) return
  warmJob = setTimeout(() => {
    warmJob = null
    if (disposed || paused || toy !== active?.toy || toy.hand || active.slide?.busy) return
    sound.prepare(toy.item)
    toy.prepareShell()
    warmed = toy.wear
  }, 32)
}
function tick() {
  frame = null
  if (disposed || paused || lost) return
  const t = clock(),
    dt = last ? Math.max(0.001, Math.min(0.05, (t - last) / 1000)) : 0.016
  last = t
  if (!assets || !active || pendingNext || failed) return placeholder(active?.toy)
  // 真实素材首帧出现时启动 logo 开场裂壳动画
  if (!logoStarted) {
    logoStarted = true
    ui.startLogo?.()
  }
  const slide = active.slide
  if (slide?.step(t)) {
    dirty = true
    paintAt = -Infinity
  }
  const toy = active.toy
  if (toy && !available(toy.item)) {
    loadActive(toy)
    return placeholder(toy)
  }
  if (slide?.offset && slide.incoming) {
    paperKey = null
    view.slide(toy, slide.incoming, slide.offset, active.draw, ui, t, width, height)
    dirty = true
    paintAt = -Infinity
    if (!slide.dragging) schedule()
    return
  }
  view.clearSlide()
  const before = toy?.stage,
    speech = toy?.caption,
    pocket = toy?.encounter?.signal
  const listMoved = active.stepList?.(dt)
  if (active.listOffset != null && !dirty) ui.moveRows(active.listOffset)
  const bubbles = toy?.stage === 2 ? toy.fizz.remaining : 0
  const showing = toy?.tear && toy.tear.pool.age < 0.76
  const moving = toy?.tick(t, dt) || listMoved
  // A stationary finger sends no move events. Invalidate only on a
  // visible bar transition, never on each tick of the charge timer.
  if (toy?.meterBars !== drawnBars) invalidate(true)
  if (toy && Math.round(toy.progress * 20) !== drawnGrade) invalidate(true)
  if (showing && toy.tear.pool.age >= 0.76) invalidate(true)
  if (active.deskActive || (toy?.stage === 2 && bubbles !== toy.fizz.remaining)) dirty = true
  if (toy?.shadowKey !== drawnShadow) dirty = true
  if (toy && (t - toy.wear.secret?.t < 2400 || t - toy.wear.breach?.t < 1560)) dirty = true
  if (before !== toy?.stage || speech !== toy?.caption || pocket !== toy?.encounter?.signal)
    invalidate(true)
  // logo 开场裂壳动画期间逐帧重绘纸面（约 30fps 上限）
  const logoAnim = (ui.logoAnimating?.() ?? false) || (ui.toggleAnimating?.() ?? false)
  if (logoAnim) { dirty = true; paperKey = null }
  if (dirty && (listMoved || active.scrolling || (logoAnim ? t - paintAt >= 26 : t - paintAt >= 80))) {
    const k = active.paperState?.()
    if (!k || k !== paperKey) {
      active.draw()
      drawnShadow = toy?.shadowKey
      view.upload()
    }
    paperKey = k
    drawnBars = toy?.meterBars
    drawnGrade = toy ? Math.round(toy.progress * 20) : null
    dirty = false
    paintAt = t
  }
  // 帮助弹窗打开时隐藏 3D 主体，让纸面弹窗完整可见
  view.paint(ui.helpOpen ? null : toy, ui.loc, t, width, height)
  if (!announced) {
    announced = true
    ready()
    if (wanted === 'feed') setTimeout(fetchDetail, 40)
    archive.read()
  }
  if (!slide?.busy) prepareToy(toy)
  if (active.canPrime && !slide.busy) slide.prepare()
  cache.trim([toy?.item, game.current.item, slide?.incoming?.item])
  if (moving || dirty || active.deskActive || slide?.animating || ui.logoAnimating?.() || ui.toggleAnimating?.()) schedule()
  else last = 0
}
// Start only after presenting the first interactive frame. A transient failure
// leaves a colored prize in place and can be retried when opening the album.
let keepsakeJob
function loadKeepsakes() {
  if (!view.loadKeepsakes || keepsakeJob || disposed) return
  keepsakeJob = view
    .loadKeepsakes()
    .then(() => {
      if (disposed) return
      paperKey = null
      invalidate(true)
    })
    .catch((error) => {
      keepsakeJob = null
      console.warn('小彩蛋加载失败', error)
    })
}
function fetchDetail() {
  if (disposed || detail || detailLoading) return
  detailLoading = true
  import('./scenes/detail.js')
    .then((m) => {
      if (disposed) return
      mountPack = m.mount
      detail = m.createDetail(game, ui)
      // 预载 5 款模型/分包，首页点缩略图（尤其糖葫芦）立刻能切换
      for (const id of regular) if (id !== firstItem) cache.get(id).catch(() => {})
      if (pendingNext) {
        game.next()
        pendingNext = false
      }
      if (pendingAlbum) {
        pendingAlbum = false
        detail.openAlbum()
        active = detail
      }
      invalidate(true)
      if (wanted === 'detail' && !disposed) {
        active = detail
        if (failed === 'detail') failed = ''
        invalidate(true)
      }
    })
    .catch((error) => {
      if (wanted === 'detail' || pendingNext) {
        failed = 'detail'
        invalidate(true)
      }
      console.warn('详情加载失败', error)
    })
    .finally(() => {
      detailLoading = false
    })
}
function sync() {
  active?.cancel()
  if (active === detail && detail) {
    detail.unmount()
    // All Three.js objects belong to the shared renderer. Only drop the editor.
  }
  if (failed === 'detail' || failed === 'toy') failed = ''
  view.clearSlide()
  active = wanted === 'feed' ? feed : detail
  if (!active) fetchDetail()
  snapshot = dy.refreshSafeArea() ?? dy.getSafeArea()
  layout()
}
function pause() {
  paused = true
  clearTimeout(warmJob)
  warmJob = null
  sound.setVisible(false)
  last = 0
  active?.cancel()
  sound.silence()
  if (frame !== null) cancelAnimationFrame(frame)
  frame = null
}
function lifecycle(s) {
  if (disposed) return
  const next = s.scene || 'feed',
    changed = next !== wanted
  wanted = next
  if (!s.visible) {
    if (archiveInterval === 0) archive.flush()
    pause()
    return
  }
  sound.setVisible(true)
  const resume = paused
  paused = false
  if (changed || !active || active !== (wanted === 'feed' ? feed : detail)) sync()
  else if (resume) {
    last = 0
    invalidate(true)
  }
  if (s.type === 'show') {
    archive.resume()
    if (announced && wanted === 'feed') fetchDetail()
  }
}
function pointer(e) {
  if (paused || disposed || lost) return
  const type = e.type.slice(7)
  const p = pointerToCanvasUV(e, canvas)
  // The host can cancel an individual contact without supplying coordinates.
  if (!p && type !== 'cancel') return
  const at = p ? ui.point(p.x * width, p.y * height) : { inside: false }
  if (failed) {
    if (type === 'up' && at.inside) {
      const prev = failed
      failed = ''
      if (prev === 'assets') boot()
      else if (prev === 'detail') fetchDetail()
      else invalidate(true)
    }
    return
  }
  if (!active || !assets || !announced || pendingNext) return
  if (active.toy && !available(active.toy.item)) return
  if (type === 'down' && !at.inside) return
  if (active.input(type, at, e.pointerId ?? 0) === true) {
    schedule()
    return
  }
  invalidate(type !== 'move')
}
function wheel(e) {
  if (paused || lost || disposed || !assets || !active?.wheel) return
  const p = pointerToCanvasUV(e, canvas)
  if (!p) return
  const at = ui.point(p.x * width, p.y * height)
  const units = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? ui.H * 0.7 : 1
  if (active.wheel(at, e.deltaY * units)) {
    e.preventDefault?.()
    schedule()
  }
}
canvas.addEventListener('wheel', wheel, { passive: false })
const events = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']
for (const name of events) canvas.addEventListener(name, pointer)
const safe = dy.watchSafeArea((next) => {
  snapshot = next
  layout()
})
dy.onLifecycleChange(lifecycle)
window.addEventListener('resize', () => {
  snapshot = dy.refreshSafeArea() ?? dy.getSafeArea()
  layout()
})
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault?.()
  lost = true
  active?.cancel()
  sound.silence()
})
canvas.addEventListener('webglcontextrestored', () => {
  lost = false
  last = 0
  invalidate(true)
})
window.addEventListener('pagehide', (event) => {
  if (event?.persisted) {
    pause()
    return
  }
  if (disposed) return
  pause()
  disposed = true
  safe.unsubscribe()
  dy.offLifecycleChange(lifecycle)
  canvas.removeEventListener('wheel', wheel)
  for (const name of events) canvas.removeEventListener(name, pointer)
  if (archiveInterval === 0) archive.flush()
  archive.dispose()
  sound.dispose()
  view.dispose()
})
window.addEventListener('pageshow', () => {
  if (!disposed && paused && !document.hidden) {
    paused = false
    sound.setVisible(true)
    last = 0
    invalidate(true)
  }
})
async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf'
  try {
    let family = dy.loadFont?.(path)
    if (!family && typeof FontFace === 'function' && document.fonts) {
      const face = await new FontFace('CrispUI', 'url(' + path + ')').load()
      document.fonts.add(face)
      family = face.family
    }
    if (family) {
      paperKey = null
      ui.setFont(JSON.stringify(family) + ', sans-serif')
      invalidate(true)
    }
  } catch (e) {
    console.warn('使用系统字体', e?.message)
  }
}
loadFont()
view
  .first()
  .then(() => {
    if (!assets) invalidate(true)
  })
  .catch(() => {})
async function boot() {
  try {
    await view.load()
    assets = true
  } catch (error) {
    failed = 'assets'
    console.warn('素材载入失败', error)
  }
  invalidate(true)
}
boot()
