import profiles from '../profiles.js'
import { mixer } from './mixer.js'
import { shellIndex } from '../feel.js'
export { mount } from './mount.js'
import { tableSecrets } from './table.js'
import { createSwipe } from './swipe.js'
import { createScroll } from './scroll.js'
import { collected } from '../progress.js'
import { saveDesign, findRecipe, alphabet } from '../collection.js'
import { decodeRecipe, codeLimit } from '../recipes.js'
import { drawAlbum } from './album.js'
import { drawStudio, pairHint } from './studio.js'
import {
  toys,
  regular,
  displayTitle,
  crispClass,
  subjectFrac,
  bagFrac,
  options,
  eggReady,
  freshRecipe,
  addBit,
  scatter,
  placeable,
  fittedBits,
  dist,
} from '../catalog.js'

function status(t, now) {
  const w = t.wear
  if (t.stage !== 2) {
    const h = t.hand
    if (h?.filmOnly) return '捏住袋边，往中间推'
    if (h?.b) return h.ripped ? '两边都能接着揉' : pairHint(h)
    const count = t.target - t.zones.left() + ' / ' + t.target
    if (t.material.instant) return '一碰就碎  ·  ' + count
    if (t.caption) return '「' + t.caption + '」'
    if (!count.startsWith('0 ')) return '裂开啦，接着点裂纹边'
    if (t.item === 99) return '逐个点果冻格，听它弹响'
    if (t.item === 80) return '掰开酥皮，捏出黄油'
    if (t.item === 4) return '敲开蛋壳，流沙涌出来'
    if (t.item === 20) return '捏一捏罐身，桃汽冒泡'
    if (t.item === 16) return '敲开冰壳，听它碎裂'
    if (t.item === 12) return '敲碎糖衣，听它崩开'
    if (t.item === 100) return '按住薯皮，捏开流蜜'
    if (t.item === 101) return '敲开糖衣，听它裂开'
    if (t.item === 102) return '掰开酥皮，捏出奶浆'
    return '轻点酥皮，听它裂开'
  }
  const { hand: h, wear, stage } = t
  if (!t.recipe && stage === 2 && t.tear.pool.age < 0.76 && !h)
    return (
      { 100: '流蜜啦', 16: '冰沙涌出来啦', 12: '糖壳崩开啦', 80: '黄油化开啦', 101: '糖壳崩开啦', 102: '奶浆涌出来啦', 20: '桃汽涌出来了' }[
        t.item
      ] || '爆浆了'
    )
  if (h?.filmOnly) return '隔着袋子，把浆揉匀'
  if (t.caption) return '「' + t.caption + '」'
  if (stage === 2) {
    if (h?.b)
      return h.pinch ? '把两边揉成一团' : t.strand ? '慢慢拉，看丝能拉多长' : '两指分开，摊开碎块'
    if (t.item === 20 && t.fizz.remaining && !h?.travel) return '浮起的气泡，逐个戳破 · ' + t.fizz.remaining
    if (t.tear.pool.reunited) return '拼回去了，再拉开一次'
    if (t.tear.split) return '双指向中间合，拼回去'
    if (wear.after > 1) return '揉匀啦，双指拉开看看'
    return (
      {
        按爆: '压爆了',
        双指捏爆: '捏爆了',
        双指拉爆: '拉开了',
        拉爆: '撕开了',
        拧开: '拧开了',
        揉开: '揉开了',
        敲开: '敲开了',
      }[t.gesture] || '爆浆了'
    ) + ([80, 101, 102].includes(t.item) ? '，接着碾碎片' : '，接着揉')
  }
  return '接着捏'
}
export function createDetail(game, ui) {
  let page = 'play',
    draft = null,
    editToy = null,
    step = 0,
    kind = 3,
    painting = null,
    history = [],
    notice = '',
    shelf = 0,
    code = '',
    legacy = false,
    press = null
  const desk = tableSecrets(ui, game),
    mix = mixer(ui, game)
  let origin = 'play',
    slider = null
  const slide = createSwipe(game, ui, desk)
  const pointers = new Set()
  const scroll = createScroll()
  const listing = () => page === 'book' || page === 'molds'
  const getToy = () =>
    page === 'mix'
      ? mix.toy
      : page === 'play'
        ? game.current
        : page === 'edit' || page === 'trial'
          ? editToy
          : null
  function openRecipe(r) {
    if (!r) return
    game.open(r.shape, r, r.star)
    page = 'play'
  }
  function changeShape(id) {
    if (!regular.includes(id)) return
    if (draft.shape !== id) {
      history = []
      if (!game.archive.data.carry && draft.feel && !draft.feel.flavor) {
        draft.feel = { ...draft.feel, hard: profiles[id][0], thick: profiles[id][1] }
        draft.shell = shellIndex[draft.feel.thick]
      }
    }
    notice = ''
    draft.shape = id
    draft.bits = draft.bits.filter(([x, y]) => placeable(id, x, y))
    replaceDraft()
  }
  function cancel() {
    slide.reset()
    scroll.stop()
    if (painting && draft) {
      draft.bits = painting.before
      replaceDraft()
    }
    slider = null
    press = painting = null
    pointers.clear()
    getToy()?.cancel()
    game.sound.silence()
  }
  function replaceDraft() {
    editToy = game.create(draft.shape, draft, draft.star, draft.feel || null, true)
    page = 'edit'
  }
  function action(id) {
    // 分段点已选半区无动作：不取消手势、不出声、不切换
    if (
      (id === 'wrap-on' || id === 'wrap-off') &&
      page === 'play' &&
      (id === 'wrap-on') === game.current.bagged
    )
      return
    cancel()
    if (page === 'edit' && id.startsWith('wrap-') && (draft.wrap === 2) !== (id === 'wrap-2')) {
      const sealing = id === 'wrap-2'
      game.sound.one(sealing ? 'bagSeal' : 'bagOpen', sealing ? 0.74 : 0.82)
    } else if (id !== 'wrap-on' && id !== 'wrap-off' && id !== 'mute') game.sound.fx('tap')
    const data = game.archive.data
    if (page === 'mix') {
      const result = mix.handle(id)
      if (result === 'close') page = origin
      if (result && typeof result === 'object') {
        draft.feel = result
        draft.juice = result.juice
        draft.shell = shellIndex[result.thick]
        replaceDraft()
      }
      return
    }
    if (id.startsWith('shelf-')) {
      if (shelf === Number(id.slice(6))) scroll.reset(page + shelf)
      shelf = Number(id.slice(6))
      if (shelf === 4 && page === 'book') game.viewKeepsakes()
      return
    }
    switch (id) {
      case 'mute':
        game.toggleMute()
        if (!data.muted) game.sound.fx('tap')
        break
      case 'wrap-on':
      case 'wrap-off':
        if ((id === 'wrap-on') !== game.current.bagged) game.toggleWrap()
        break
      case 'speech':
        game.toggleSpeech()
        break
      case 'vibration':
        game.toggleHaptics()
        break
      case 'next':
        game.next()
        break
      case 'reset':
        game.restart()
        break
      case 'back':
      case 'cancel':
        page = 'play'
        draft = editToy = null
        break
      case 'help':
        ui.openHelp()
        break
      case 'resume':
        game.resume()
        break
      case 'molds':
        shelf = draft.shape >= 43 ? 8 : draft.shape >= 27 ? 5 : 0
        scroll.reset('molds' + shelf)
        page = 'molds'
        break
      case 'shapeNext':
      case 'shapePrev':
        changeShape(
          regular[
            (regular.indexOf(draft.shape) + (id === 'shapeNext' ? 1 : -1) + regular.length) %
              regular.length
          ],
        )
        break
      case 'legacy':
      case 'enterCode':
        legacy = id === 'legacy'
        code = notice = ''
        page = 'enter'
        break
      case 'playCode': {
        const r = legacy ? decodeRecipe(code) : findRecipe(data, code)
        if (r) openRecipe(r)
        else
          notice = legacy
            ? '请检查旧配方码'
            : code.length < 4
              ? '请输入完整的四位配方码'
              : '当前存档没有这份配方'
        break
      }
      case 'book':
        page = 'book'
        break
      case 'surprise': {
        const pool = regular.filter((i) => !data.got[i])
        if (eggReady(data) && !data.egg) pool.push(4)
        const choices = pool.length ? pool : regular
        game.open(choices[Math.floor(Math.random() * choices.length)])
        page = 'play'
        break
      }
      case 'album':
        shelf = 0
        page = 'book'
        break
      case 'own':
        openRecipe(findRecipe(data, code))
        break
      case 'egg':
        if (eggReady(data)) {
          game.open(4)
          page = 'play'
        }
        break
      case 'create': {
        draft =
          page === 'play' && game.current.recipe
            ? JSON.parse(JSON.stringify(game.current.recipe))
            : freshRecipe()
        if (page === 'play') {
          draft.feel = { ...game.current.settings }
          draft.shell = shellIndex[draft.feel.thick]
          draft.juice = draft.feel.juice
          if (game.current.bagged) draft.wrap = 2
        }
        draft.bits = fittedBits(draft)
        if (page === 'play' && regular.includes(game.current.item) && !game.current.recipe)
          draft.shape = game.current.item
        notice = ''
        step = 0
        kind = 3
        history = []
        replaceDraft()
        break
      }
      case 'try':
      case 'retry':
        replaceDraft()
        page = 'trial'
        break
      case 'edit':
        replaceDraft()
        break
      case 'save': {
        shelf = 7
        scroll.reset('book7')
        saveDesign(data, draft)
        game.archive.write()
        draft = editToy = null
        page = 'book'
        game.sound.fx('charm')
        break
      }
      default: {
        if (page === 'book' && id.startsWith('mine-')) {
          const key = id.slice(5)
          if (findRecipe(data, key)) {
            code = key
            notice = ''
            page = 'show'
          }
          return
        }
        if (page === 'book' && id.startsWith('play-')) {
          openRecipe(findRecipe(data, id.slice(5)))
          return
        }
        if (id.startsWith('digit-') && page === 'enter') {
          const key = id.slice(6)
          if (key === '清空') code = ''
          else if (key === '删除') code = code.slice(0, -1)
          else if (
            legacy
              ? /^\d$/.test(key) && code.length < codeLimit
              : key.length === 1 && alphabet.includes(key) && code.length < 4
          )
            code += key
          notice = ''
          break
        }
        if (page === 'molds' && id.startsWith('shape-')) {
          changeShape(Number(id.slice(6)))
          break
        }
        if (id.startsWith('open')) {
          const i = Number(id.slice(4))
          if (regular.includes(i)) {
            game.open(i, null, data.got[i]?.starAt)
            page = 'play'
          }
          break
        }
        if (page !== 'edit') return
        notice = ''
        if (id === 'settings' || id === 'filling' || id === 'decorate') {
          step = id === 'settings' ? 1 : id === 'filling' ? 2 : 0
          return
        }
        if (id === 'sprinkle' || id === 'erase') {
          const before = cloneBits()
          if (id === 'erase') draft.bits = []
          else {
            if (kind === 9) kind = 3
            scatter(draft, kind)
          }
          if (before.length !== draft.bits.length) remember(before)
          else if (id === 'sprinkle') notice = '放满啦，可以先擦掉几颗'
        } else if (id === 'undo') {
          if (history.length) draft.bits = history.pop()
          else notice = '还没有可撤回的操作'
        } else {
          const [key, n] = id.split('-')
          if (key === 'bit') {
            kind = Number(n)
            return
          } else {
            draft[key] = Number(n)
            if (draft.feel && key === 'juice') draft.feel.juice = +n
            if (key === 'shell') {
              // Three legacy recipe positions. Keep the fourth in feel.
              draft.shell = shellIndex[+n]
              draft.feel = { ...editToy.settings, thick: +n }
            }
            if (draft.feel && key === 'tint') {
              draft.feel.a = -1
              draft.feel.b = -1
            }
            if (key === 'shape')
              draft.bits = draft.bits.filter(([x, y]) => placeable(draft.shape, x, y))
          }
        }
        replaceDraft()
      }
    }
  }
  function cloneBits() {
    return draft.bits.map((b) => b.slice())
  }
  function remember(before) {
    history.push(before)
    if (history.length > 32) history.shift()
  }
  function brush(p, end = false) {
    const a = painting
    if (!a || !p.inside) return
    const bits = draft.bits
    if (a.drag >= 0) {
      const old = bits[a.drag]
      const next = { shape: draft.shape, bits: bits.filter((_, i) => i !== a.drag) }
      notice = addBit(next, p.u, p.v, old[2])
      if (!notice) bits[a.drag] = next.bits.pop()
    } else {
      const dx = p.u - a.u,
        dy = p.v - a.v
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.035))
      for (let k = 1; k <= n; k++) {
        const x = a.u + (dx * k) / n,
          y = a.v + (dy * k) / n
        if (a.kind === 9) {
          const i = bits.findIndex(([u, v]) => dist(u, v, x, y) < 0.071)
          if (i >= 0) bits.splice(i, 1)
        } else {
          const msg = addBit(draft, x, y, a.kind)
          if (!msg) {
            notice = ''
            game.sound.one('touch', 0.47, 1.3)
          } else if (a.before.length === bits.length) notice = msg
        }
      }
    }
    a.u = p.u
    a.v = p.v
    editToy.rebind()
    if (end) {
      if (JSON.stringify(a.before) !== JSON.stringify(bits)) {
        remember(a.before)
        notice = ''
      }
      painting = null
    }
  }
  function input(type, p, id) {
    if (ui.helpOpen) {
      if (type === 'up' && p?.inside) {
        ui.closeHelp()
        game.redraw()
      }
      return true
    }
    if (page === 'mix' && !mix.testing) {
      if (slider === id) {
        if (type === 'move' || type === 'up') mix.rgb(p)
        if (type === 'cancel' || type === 'up') {
          slider = null
          mix.refresh()
        }
        return
      }
      if (type === 'down' && mix.rgb(p)) {
        slider = id
        return
      }
    }
    if (slide.handle(type, p, id)) return
    const t = getToy()
    if (listing()) {
      if (type === 'down') {
        if (scroll.busy || press) return
        if (scroll.start(id, p, game.clock())) {
          const cmd = ui.command(p)
          press = cmd ? { id, p, cmd } : null
          return true
        }
      } else if (scroll.track(type, id, p, game.clock())) {
        press = null
        return true
      }
    }
    if (painting) {
      if (painting.id !== id) return
      if (type === 'cancel' || !p.inside) {
        draft.bits = painting.before
        painting = null
        replaceDraft()
        return
      }
      brush(p, type === 'up')
      return
    }
    if (type === 'cancel' || (!p.inside && !pointers.has(id))) {
      if (press?.id === id) press = null
      if (pointers.delete(id)) t.up(id, true)
      return
    }
    if (type === 'down') {
      if (pointers.size >= 2 || pointers.has(id)) return
      const cmd = ui.command(p)
      if (cmd === 'next' && !pointers.size && page === 'play' && !game.replay) {
        slide.start(id, p, true)
        return
      }
      if (cmd) {
        if (!pointers.size) press = { id, p, cmd }
        return
      }
      press = null
      if (!t) return
      if (page === 'edit') {
        if (step === 0 && Math.abs(p.u) < 0.47 && Math.abs(p.v) < 0.47) {
          const drag = kind === 9 ? -1 : t.findBit(p.u, p.v, 0.053)
          painting = { id, drag, before: cloneBits(), kind, u: p.u, v: p.v }
          if (drag < 0) brush(p)
        }
        return
      }
      if (t.down(id, p.u, p.v, p.radius)) {
        if (page === 'play' && !t.hand?.filmOnly) game.recordTouch()
        pointers.add(id)
      } else if (!pointers.size && page === 'play') {
        slide.start(id, p, false)
      }
      return
    }
    if (press?.id === id) {
      const start = press
      if (
        page === 'edit' &&
        start.cmd.startsWith('bit-') &&
        type === 'move' &&
        Math.abs(p.u) < 0.42 &&
        Math.abs(p.v) < 0.39
      ) {
        kind = Number(start.cmd.slice(4))
        press = null
        painting = { id, drag: -1, before: cloneBits(), kind, u: p.u, v: p.v }
        brush(p)
        return
      }
      if (type !== 'up') return
      press = null
      if (dist(start.p.x, start.p.y, p.x, p.y) < 16 && ui.command(p) === start.cmd) action(start.cmd)
      return
    }
    if (!pointers.has(id)) return
    if (type === 'move') {
      const rim = t.hand?.filmOnly
      t.move(id, p.u, p.v)
      if (page === 'play' && rim && t.hand && !t.hand.filmOnly) game.recordTouch()
    }
    if (type === 'up') {
      pointers.delete(id)
      if (t.hand?.b) t.move(id, p.u, p.v)
      t.up(id)
    }
  }
  function draw(t = getToy()) {
    const h = ui.H,
      data = game.archive.data
    ui.begin(!t ? 3 : toys[t.item].color)
    if (page === 'mix') return mix.draw()
    if (page === 'book') {
      drawAlbum(ui, game)
      return
    }
    if (page === 'edit' || page === 'trial') {
      drawStudio(ui, t, draft, step, kind, notice, page === 'trial')
      return
    }
    // 参考 vc_nienie 布局：左上品牌 + 右上圆钮 / 居中大主体 / 底部提示 + 缩略图导航
    const L = ui.playLayout()
    ui.header({
      soundOn: !data.muted,
      vibOn: data.haptics !== false,
    }, L.headerY)
    const size = (L.bagSize * subjectFrac(t.item)) / bagFrac
    ui.subject(t, L.cy, size, true, L.bagSize)
    const hint = slide.error ? '加载没成，点一下再试' : slide.waiting ? '马上好…' : status(t, game.clock())
    ui.hintText(hint, L.hintY, { hand: false, size: 12.5 })
    ui.actionRow(L.toggleY, t.bagged, 'reset')
    ui.signatureFx?.(t, L.cy, L.bagSize)
    if (ui.helpOpen) ui.help()
  }

  function openAlbum() {
    cancel()
    shelf = 0
    scroll.reset('book0')
    notice = ''
    page = 'book'
  }

  return {
    get toy() {
      return getToy()
    },
    input,
    slide,
    openAlbum,
    // Only upload the paper texture if a visible value changed.
    // Toy deformation, foam and film still render every animation frame.
    paperState() {
      if (page !== 'play' || desk.active) return null
      const t = game.current,
        data = game.archive.data
      return [
        t.item,
        t.title,
        t.recipe?.shell,
        t.recipe?.wrap,
        t.shadowKey,
        t.bagged,
        t.stage === 2,
        t.reveal,
        t.progress,
        Math.round(t.progress * 20),
        t.meterBars,
        status(t, game.clock()),
        t.settings.flavor,
        t.settings.thick,
        t.settings.hard,
        t.wear.secret?.name,
        t.caption,
        t.caption ? Math.floor(t.wear.total) : 0,
        t.wear.sweets,
        t.material.candies && !!(t.hand?.b || t.hand?.travel),
        t.wear.ballAt != null && game.clock() - t.wear.ballAt < 1200,
        t.character && t.wear.vent,
        game.archive.note,
        data.muted,
        data.haptics,
        data.got[t.item]?.n,
        data.egg,
        collected(data).length,
        data.desk?.join(','),
        game.hasNewKeepsake,
        game.replay,
        slide.waiting,
        slide.error,
        ui.helpOpen,
        t.wear.signature?.kind,
        t.wear.signature ? Math.floor((game.clock() - t.wear.signature.t) / 33) : 0,
      ].join('|')
    },
    get deskActive() {
      return page === 'play' && desk.active
    },
    get canPrime() {
      return page === 'play'
    },
    get listOffset() {
      return listing() ? scroll.position : null
    },
    stepList(dt) {
      return listing() && scroll.tick(dt)
    },
    get scrolling() {
      return listing() && (scroll.moving || scroll.busy)
    },
    wheel(p, delta) {
      return listing() && scroll.wheel(p, delta)
    },
    draw,
    cancel,
    unmount() {
      cancel()
      page = 'play'
      draft = editToy = null
    },
  }
}
