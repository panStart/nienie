import { regular, toys, clamp } from './catalog.js'

// v28 自有交互层：每日一颗轮换、捏碎评级、阶段化提示文案。
// 与引擎解耦，只读 toy 的 progress / stage / wear.after，不改核心手感。

// v31 单款体验：今日一颗固定为首屏烤红薯，避免首屏出现其他样本入口。
export function todayItem() {
  return regular[0]
}
export const isToday = (item) => item === todayItem()
export const todayTitle = () => toys[todayItem()].title

// 评级：破壳阶段占 0~60%，爆开后揉泥再补 60~100%。
export function gradeOf(t) {
  const after = t.stage === 2 ? Math.min(40, (t.wear?.after || 0) * 7) : 0
  const pct = Math.round(clamp(t.stage === 2 ? 60 + after : t.progress * 60, 0, 100))
  const label =
    pct === 0
      ? '整颗完好'
      : pct < 30
        ? '初裂'
        : pct < 60
          ? '半壳剥落'
          : pct < 85
            ? '爆浆'
            : '揉成泥'
  const stars = pct >= 85 ? 3 : pct >= 60 ? 2 : pct >= 30 ? 1 : 0
  return { pct, label, stars }
}

// 阶段化自有提示：按装袋/进度/场景分档，Feed 只说点按，详情才说划动长按双指。
export function hintFor(t, scene) {
  const p = t.progress
  if (t.stage === 2) {
    if (t.bagged)
      return scene === 'feed' ? '浆都留在袋里，再点几下揉匀它' : '隔袋揉一揉，把碎壳和浆拌匀'
    return scene === 'feed' ? '已经爆开，点一点摊开的碎块' : '双指拉开看看，再揉回一团'
  }
  if (p === 0) {
    if (t.bagged)
      return scene === 'feed' ? '隔着袋子，点出第一个小坑' : '隔袋按住划一划，裂纹跟着手指走'
    return scene === 'feed' ? '先点一处，敲出第一道裂纹' : '按住划开外壳，或长按压到爆浆'
  }
  if (p < 0.35)
    return t.bagged
      ? scene === 'feed'
        ? '袋里裂开了，接着点裂纹边上'
        : '裂纹在袋里蔓延，沿着它往外划'
      : scene === 'feed'
        ? '裂纹露出来了，围着它继续点'
        : '沿裂纹划一圈，壳会一片片剥落'
  if (p < 0.75)
    return scene === 'feed' ? '半边壳已经松了，别停手' : '长按压住这一侧，等夹心涌出来'
  return scene === 'feed' ? '就差一口气，点爆它' : '快爆浆了，长按或双指拉开它'
}

// 小评级徽标：胶囊底 + 三颗星芒 +「初裂 · 23%」，不打断游玩。
// align: 'left' 时 x 为左边缘，'center' 时 x 为中心。
export function drawGrade(ui, t, x, y, align = 'center', w = 118) {
  const g = gradeOf(t)
  const label = g.label + ' · ' + g.pct + '%'
  const left = align === 'left' ? x : x - w / 2
  ui.rect(left, y - 15, w, 30, 15, '#173f35e6')
  const gap = w < 112 ? 14 : 17
  for (let i = 0; i < 3; i++)
    ui.spark(left + 15 + i * gap, y, 6.5, i < g.stars ? '#ffd166' : '#ffffff40', 0.2)
  ui.text(label, left + w - 34, y + 0.5, 12.5, '#fffdf5', 'center', 700, 66)
  return g
}

// 横向评级进度轨：三段刻度 初裂 / 爆浆 / 揉成泥，替代原竖条表。
export function drawGradeTrack(ui, t, y) {
  const g = gradeOf(t)
  const x0 = 34,
    x1 = 286,
    w = x1 - x0
  ui.rect(x0, y - 4, w, 8, 4, '#173f3526')
  if (g.pct > 0) ui.rect(x0, y - 4, Math.max(8, (w * g.pct) / 100), 8, 4, ui.hot)
  for (const [at, name] of [
    [0, '初裂'],
    [60, '爆浆'],
    [85, '揉成泥'],
  ]) {
    const x = x0 + (w * at) / 100
    ui.disk(x, y, 3, g.pct >= at && g.pct > 0 ? '#fffdf5' : '#173f3555')
    ui.text(name, at === 0 ? x + 12 : at === 85 ? x - 4 : x, y + 15, 11, ui.ink, 'center', 700, 44)
  }
  return g
}

// 今日一颗小徽标（图鉴卡角标 / 详情标记共用）。
export function drawTodayBadge(ui, x, y) {
  ui.rect(x, y, 62, 20, 10, '#d94f30')
  ui.spark(x + 12, y + 10, 6, '#ffd166', 0.2)
  ui.text('今日一颗', x + 38, y + 10.5, 11, '#fffdf5', 'center', 700, 46)
}
