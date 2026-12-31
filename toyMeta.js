// 扩展款式注册表：集中管理当前 6 款主推的非默认资源映射（缩略图 / 命中轮廓 / 夹心模具）。
// 新增款式只需在这里登记，避免在渲染、物理、UI 各处写死 item 编号。
import sweetSpans from './sweetpotatoSpans.js'
import foodSpans from './foodSpans.js'
import { mold as sweetMold, inserts as sweetInserts } from './sweetpotatoMold.js'
import { mold as tangMold, inserts as tangInserts } from './tanghuluMold.js'
import friedSpans from './friedmilkSpans.js'
import { mold as friedMold, inserts as friedInserts } from './friedmilkMold.js'

const entries = {
  12: { thumb: 'berry_thumb' },
  16: { thumb: 'melon_thumb' },
  80: { thumb: 'melonpan_thumb' },
  100: { thumb: 'sweetpotato_thumb', mold: sweetMold, inserts: sweetInserts },
  101: { thumb: 'tanghulu_thumb', mold: tangMold, inserts: tangInserts },
  102: { thumb: 'friedmilk_thumb', mold: friedMold, inserts: friedInserts },
}

export const extraSpans = { ...sweetSpans, ...foodSpans, ...friedSpans }
export const thumbImages = [...new Set(Object.values(entries).map((e) => e.thumb).filter(Boolean))]
export const thumbForItem = (id) => entries[id]?.thumb || null

export function moldForItem(item, defaultMolds, defaultInserts) {
  const entry = entries[item]
  return entry?.mold
    ? { stamps: entry.mold, inserts: entry.inserts }
    : { stamps: defaultMolds[item], inserts: defaultInserts[item] }
}
