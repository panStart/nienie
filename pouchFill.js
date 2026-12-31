// Packed pulp is simulated in a common space once the last patch opens.
// Match the heat seal, irrespective of the original size of the solid food.
import { bagFrac, subjectFrac } from './catalog.js'
import { seal } from './pouchSpace.js'

export const packedExtent = item => seal * bagFrac / subjectFrac(item)

// Spread the actual particles under the film. Preserve the order of neighbours
// across the bag and locally down each strip, even for a narrow potato or two
// skewers. No extra particles or permanent backing layer behind a torn gap.
export function planFill(points, project) {
  const ordered = points.filter(p => !p.drop && !p.ray).sort((a, b) => a.x - b.x)
  const n = ordered.length
  const width = Math.ceil(n / 8)
  const targets = []
  const heights = ordered.map(project)
  const rank = (i, count) => 2 * (i + 0.5) / count - 1
  for (let i = 0; i < n; i++) {
    const p = ordered[i]
    const x = rank(i, n)
    const y0 = heights[i]
    let below = 0
    const start = Math.max(0, i - width), end = Math.min(n, i + width + 1)
    for (let j = start; j < end; j++) {
      if (heights[j] < y0 || (heights[j] === y0 && j < i)) below++
    }
    const y = rank(below, end - start)
    // Leave rounded, slightly uneven corners at the weld.
    const radius = 1.04 - 0.054 * (x * y) ** 4 + 0.026 * (p.id - 0.5)
    targets.push({ p, x: x * radius, y: y * radius })
  }
  return targets
}
