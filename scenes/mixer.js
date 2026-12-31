import { defaults, flavors, shells, names, swatch, fractureNames, dryMode } from '../feel.js'
import { options, toys, clamp } from '../catalog.js'
import { drawRows } from './scroll.js'
import { drawGradeTrack } from '../grade.js'
const palette = [
  0xff485e, 0xff8274, 0xffad32, 0xffefaa, 0x62c37c, 0x29bdb5, 0x58a3f9, 0xa180fa, 0xff8fcb, 0xf7eddf,
  0xb86532, 0x5e3451,
]
export function mixer(ui, game) {
  let f,
    source,
    carry,
    swatches,
    setting = 'a',
    colorMode = false,
    save = false,
    edit = false,
    testing = false,
    trial = null
  function enter(t, editing) {
    source = t
    edit = editing
    f = { ...t.settings }
    carry = !!game.archive.data.carry
    swatches = (game.archive.data.swatches || Array(6).fill(-1)).slice()
    colorMode = save = testing = false
    setting = 'a'
    makeTrial()
  }
  function makeTrial() {
    trial = game.create(source.item, source.recipe, source.starAt, f, true)
    if (trial.bagged !== source.bagged) trial.toggleWrap()
  }
  function played() {
    return (
      !edit &&
      (source.stage > 0 || source.wear.total > 0 || source.wear.miles > 0 || source.wear.pop.length > 0)
    )
  }
  function fresh() {
    return played() && (source.settings.thick !== f.thick || source.material.dry !== trial.material.dry)
  }
  function handle(id) {
    if (id === 'return') return false
    if (id === 'mixExit') return 'close'
    if (id === 'apply' || id === 'rebuild') {
      game.archive.data.swatches = swatches
      game.archive.data.carry = carry
      game.archive.write()
      if (edit) return { ...f }
      if (id === 'rebuild' || fresh() || !source.adjust(f)) game.restart(f)
      return 'close'
    }
    if (id === 'testMix') {
      testing = !testing
      makeTrial()
      return
    }
    if (id === 'resetMix') {
      makeTrial()
      return
    }
    if (id === 'toneMode') {
      if (!trial.material.dry) colorMode = !colorMode
      save = false
      return
    }
    if (id === 'carry') {
      carry = !carry
      return
    }
    if (id === 'store') {
      save = !save
      return
    }
    if (id === 'swap') {
      setting = setting === 'a' ? 'b' : 'a'
      save = false
      return
    }
    const [k, v] = id.split('-'),
      n = Number(v)
    if (k === 'default') {
      f = defaults(source.item)
      colorMode = save = false
      setting = 'a'
    }
    if (k === 'pick') f[setting] = palette[n]
    if (k === 'slot') {
      if (save) {
        swatches[n] = currentColor()
        save = false
      } else if (swatches[n] >= 0) f[setting] = swatches[n]
    }
    if (k === 'clearTone') {
      if (setting === 'b' && f.a < 0)
        f.a = trial.material.a.reduce((v, x) => v * 256 + Math.round(255 * clamp(x)), 0)
      f[setting] = -1
    }
    if (['flavor', 'hard', 'thick', 'juice', 'ratio'].includes(k)) f[k] = k === 'hard' ? n + 1 : n
    makeTrial()
  }
  function currentColor() {
    if (f[setting] >= 0) return f[setting]
    return trial.material[setting].reduce((v, x) => v * 256 + Math.round(255 * clamp(x)), 0)
  }
  // Use the same vertical grid for the controls and the RGB touch bands.
  const y = (n) => (n * (ui.H - 40)) / 490
  function rgb(p) {
    if (!colorMode || testing || p.x < 44 || p.x > 303) return false
    const n = Math.round((p.y - y(241)) / y(36))
    if (n < 0 || n > 2 || Math.abs(p.y - y(241 + 36 * n)) > y(18)) return false
    const shift = (2 - n) * 8,
      q = currentColor()
    f[setting] = (q & ~(255 << shift)) | (Math.round(255 * clamp((p.x - 54) / 235)) << shift)
    return true
  }
  function draw() {
    const { text, button, rect, disk, hit, H, ink, hot } = ui
    const footer = H - 84
    if (testing) {
      text('试捏中  ·  ' + trial.material.label, 160, 34, 22)
      ui.subject(trial, H * 0.44, Math.min(344, (H - 184) * 0.97))
      text(
        trial.stage === 2
          ? trial.crumb
            ? '碎开了，接着碾碎片'
            : '爆浆了，接着揉夹心'
          : '试捏不记进度，调好再应用',
        160,
        footer - 38,
        14,
        hot,
      )
      drawGradeTrack(ui, trial, footer - 16)
      button('resetMix', '再试一次', 7, footer, 143, 44)
      button('testMix', '继续调', 157, footer, 156, 44, 'bold')
      return
    }
    const m = trial.material,
      white = '#fffaf0',
      muted = '#805e47'
    text('调手感', 9, y(21), 23, ink, 'left', 800)
    text(toys[source.item].title, 310, y(21), 15, hot, 'right', 700, 198)
    // 当前组合摘要条（替代原页签栏）
    rect(6, y(38), 308, y(34), 15, ink)
    text(
      flavors[f.flavor] + ' · ' + shells[f.thick] + ' · ' + (m.dry ? fractureNames : names)[f.hard - 1],
      160,
      y(55),
      15,
      white,
      'center',
      700,
      296,
    )
    function panel(a, b) {
      rect(6, y(a), 308, y(b - a), 16, '#fffaf0db')
    }
    function choice(id, label, x, cy, w, active) {
      const h = Math.min(42, y(34))
      rect(x, y(cy) - h / 2, w, h, 11, active ? '#ffdf80' : '#f4e6d4', active ? ink : null, 1.5)
      text(label, x + w / 2, y(cy), 14, ink, 'center', 700, w - 4)
      hit(id, x, y(cy) - h / 2, w, h)
    }
    function row(key, title, list, cy, selected) {
      text(title, 16, y(cy), 14, ink, 'left')
      const w = 252 / list.length
      list.forEach((v, j) => choice(key + '-' + j, v, 56 + j * w, cy, w - 4, j === selected))
    }
    if (!colorMode) {
      // v28 动线：脆度在上、材质在下（与原版上下顺序相反）
      panel(80, 218)
      text('脆度', 17, y(95), 17, ink, 'left', 800)
      text(
        ['薄片飞散', '脆皮弹开', '厚块崩出', '一按爆脆'][f.thick] +
          ' · ' +
          (m.dry ? fractureNames : names)[f.hard - 1],
        302,
        y(95),
        12,
        hot,
        'right',
      )
      row('thick', '脆皮', shells, 126, f.thick)
      row('hard', m.dry ? '碎度' : '软硬', m.dry ? fractureNames : names, 162, f.hard - 1)
      text(m.dry ? '纯脆只掉碎片，不出浆' : '脆皮厚度与软硬一起决定手感', 160, y(198), 12, muted, 'center', 700, 281)
      panel(226, 398)
      text('材质', 17, y(241), 17, ink, 'left', 800)
      text(f.flavor ? m.feelHint : '原配 · ' + m.label, 302, y(241), 12, hot, 'right', 700, 218)
      flavors.forEach((v, j) =>
        choice('flavor-' + j, v, 14 + (j % 3) * 99, 272 + 34 * Math.floor(j / 3), 95, j === f.flavor),
      )
    } else {
      panel(90, 216)
      for (let j = 0; j < 2; j++) {
        const k = j ? 'b' : 'a',
          x = 14 + j * 100,
          active = setting === k
        rect(x, y(113) - 17, 94, 34, 12, active ? '#ffdf80' : '#f4e6d4', active ? ink : null, 1.5)
        const v = m[k].reduce((n, t) => n * 256 + Math.round(255 * clamp(t)), 0)
        disk(x + 21, y(113), 13, white)
        disk(x + 21, y(113), 11, swatch(v))
        text(j ? '副色' : '主色', x + 61, y(113), 14)
        if (!active) hit('swap', x, y(113) - 17, 94, 34)
      }
      choice('clearTone', setting === 'b' ? '同主色' : '原色', 214, 113, 91, false)
      palette.forEach((value, j) => {
        const x = 40 + (j % 6) * 48,
          cy = y(155 + 39 * Math.floor(j / 6))
        disk(x, cy, 18, f[setting] === value ? ink : '#eadac7')
        disk(x, cy, 16, '#ffffff')
        disk(x, cy, 14, swatch(value))
        hit('pick-' + j, x - 20, cy - 19, 40, 38)
      })
      panel(222, 373)
      const tone = currentColor()
      for (let j = 0; j < 3; j++) {
        const level = (tone >> ((2 - j) * 8)) & 255,
          cy = y(241 + j * 36),
          x = 54 + (235 * level) / 255
        text(['红', '绿', '蓝'][j], 27, cy, 14)
        ui.line(54, cy, 289, cy, '#ecdecc', 10)
        ui.line(54, cy, x, cy, ['#ed5564', '#36b977', '#538deb'][j], 10)
        disk(x, cy, 10, ink)
        disk(x, cy, 7, white)
      }
      if (f.b < 0 || f.b === f.a) text('选好不同的主色和副色，就能调双色比例', 160, y(350), 12, muted)
      else row('ratio', '副色', ['10%', '30%', '50%', '70%', '90%'], 350, f.ratio)
      choice('store', save ? '选位置' : '存颜色', 9, 396, 70, save)
      swatches.forEach((v, j) => {
        const x = 103 + 38 * j,
          cy = y(396)
        disk(x, cy, 16, white)
        if (v < 0) text('+', x, cy, 16)
        else disk(x, cy, 14, swatch(v))
        hit('slot-' + j, x - 18, cy - 18, 36, 36)
      })
    }
    const restart = fresh() || (!edit && source.stage === 2)
    const resume = played() && !restart
    const hint = save
      ? '点一个圆格存色，确认后保存'
      : edit
        ? '只改手作配方，试捏不会改变作品'
        : restart
          ? source.stage === 2
            ? '这只已捏完，换上新手感重新捏'
            : '更换脆皮或切换干湿后，需要从头捏'
          : resume
            ? '继续捏保留裂痕和进度，重捏会从头开始'
            : colorMode
              ? '颜色只改变露出的夹心'
              : '试捏不记进度，调好再应用'
    text(hint, 160, footer - 58, 12, hot, 'center', 700, 302)
    // v28 动线：取消/重置降为小字钮，试捏与应用做大按钮
    button('mixExit', '取消', 7, footer - 42, 72, 34, 'light')
    button('default', '重置', 85, footer - 42, 72, 34, 'light')
    if (resume) button('rebuild', '重捏', 163, footer - 42, 72, 34, 'light')
    button('testMix', '先试捏', 7, footer, 138, 46, 'selected')
    button(
      resume ? 'apply' : restart ? 'rebuild' : 'apply',
      edit ? '用于手作' : resume ? '继续捏' : restart ? '重新捏' : '应用手感',
      153,
      footer,
      160,
      46,
      'bold',
      'spark',
    )
  }
  return {
    draw,
    enter,
    handle,
    rgb,
    refresh: makeTrial,
    get testing() {
      return testing
    },
    get toy() {
      return testing ? trial : null
    },
  }
}
export function drawLikes(ui, game, scroll) {
  const list = game.archive.data.likes || [],
    { text, button, ink, hot, H } = ui
  if (!list.length) {
    scroll.layout('book13', 105, H - 64, 0)
    ui.heart(160, H * 0.43, 31, '#ec6271')
    text('还没有收藏', 160, H * 0.43 + 66, 19)
    text('点亮爱心，就能收藏这款手感', 160, H * 0.43 + 96, 13, hot)
    return
  }
  drawRows(ui, scroll, 'book13', 99, H - 65, list.length, 1, 107, (j, y) => {
    const v = list[j],
      f = v.feel
    ui.rect(5, y, 310, 100, 16, '#fffdf4')
    ui.tile(v.item, 6, y + 7, 84)
    text(toys[v.item].title, 92, y + 21, 16, ink, 'left', 700, 148)
    text(
      flavors[f.flavor] +
        ' · ' +
        (f.flavor === 1 || (!f.flavor && dryMode(v.item)) ? fractureNames : names)[f.hard - 1] +
        ' · ' +
        shells[f.thick],
      92,
      y + 46,
      12,
      hot,
      'left',
      700,
      206,
    )
    text(
      (v.recipe ? '手作' : '原款') + ' · ' + (v.bag ? '封袋' : v.recipe?.wrap === 1 ? '瓷盘' : '裸捏'),
      92,
      y + 75,
      12,
      ink,
      'left',
    )
    if (f.a >= 0) ui.disk(190, y + 75, 9, swatch(f.a))
    if (f.b >= 0) ui.disk(202, y + 75, 9, swatch(f.b))
    button('pickLike-' + j, '重玩', 223, y + 57, 82, 34, 'bold')
    button('unlike-' + j, '移除', 244, y + 6, 61, 30)
    ui.hit('pickLike-' + j, 6, y, 79, 96)
  })
}
