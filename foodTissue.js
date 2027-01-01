// Only stock fillings use these profiles. Keep mode, shell strength, gesture
// thresholds, sound and haptic routing independent of the edible interior.
export const tissues = {
  sweetpotato: {
    surface: 1, lift: 0.66, spread: 0.13, gravity: 0.00021, support: 0.105,
    spray: 0, pool: 0.04, grip: 1.16, tear: 0.58, fiber: 0.72,
  },
  melon: {
    surface: 2, lift: 0.84, spread: 0.62, gravity: 0.0016, support: 0.057,
    spray: 0.59, pool: 0.77, grip: 0.86, tear: 1, fiber: 0,
  },
  berry: {
    surface: 3, lift: 0.63, spread: 0.41, gravity: 0.00075, support: 0.072,
    spray: 0.32, pool: 0.47, grip: 1.03, tear: 0.87, fiber: 0,
  },
  melonpan: {
    surface: 4, lift: 0.58, spread: 0.12, gravity: 0.00018, support: 0.145,
    spray: 0, pool: 0.035, grip: 0.95, tear: 0.75, fiber: 0.48,
  },
  tanghulu: {
    surface: 5, lift: 0.48, spread: 0.16, gravity: 0.00035, support: 0.092,
    spray: 0, pool: 0.09, grip: 1.08, tear: 0.82, fiber: 0,
  },
  friedmilk: {
    // 低支撑+高摊开+成池：奶浆塌成一滩，不保持模具条形。
    surface: 6, lift: 0.38, spread: 0.85, gravity: 0.0011, support: 0.035,
    spray: 0, pool: 0.62, grip: 0.82, tear: 0.55, fiber: 0.18,
  },
}

// Tension-only strands use the original surface neighbours. They can
// outlive a severed bulk bond, but never reconnect after snapping.
export function seedFibers(links, tissue) {
  if (!tissue?.fiber) return []
  const fibers = []
  for (const { a, b, orig } of links) {
    if (!a.cap || !b.cap) continue
    const axial = Math.abs(a.u - b.u) / orig
    const seed = (a.id * 7 + b.id * 13) % 1
    if (seed > (tissue.surface === 1 ? 0.27 + 0.63 * axial ** 3 : 0.31)) continue
    fibers.push({
      a, b, rest: orig, seed: a.id, broken: false, recoil: 0,
      limit: orig + tissue.fiber * (0.53 + 0.44 * b.id + 0.18 * axial),
    })
  }
  return fibers
}

// A cut can reveal interior strands even where surface links have already
// yielded. Sample both lips *before* separating the hands. Only neighbouring
// particles in the same strip of the cut can form a bridge.
export function exposeFibers(fibers, points, tissue, cx, cy, ux, uy, project) {
  const used = new Set()
  for (const f of fibers) {
    if (f.exposed) {
      used.add(f.a)
      used.add(f.b)
    }
  }
  const lips = new Map()
  const pitch = tissue.surface === 1 ? 0.059 : 0.088
  for (const p of points) {
    if (used.has(p) || !p.loose || p.drop || p.ray) continue
    const x = p.x - cx, y = project(p) - cy
    const u = x * ux + y * uy, v = x * uy - y * ux
    if (Math.abs(u) > 0.18 || Math.abs(v) > 0.58) continue
    const key = Math.round(v / pitch)
    if (!lips.has(key)) lips.set(key, [])
    const strip = lips.get(key), side = u > 0 ? 1 : 0
    const score = p.z - 1.2 * Math.abs(u)
    if (!strip[side] || score > strip[side].score) strip[side] = { p, score }
  }
  for (const [left, right] of lips.values()) {
    if (!left || !right || fibers.length >= 320) continue
    const a = left.p, b = right.p
    const rest = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
    if (rest > 0.32) continue
    const seed = (a.id + b.id * 7) % 1
    fibers.push({
      a, b, seed, rest, broken: false, recoil: 0, exposed: true,
      limit: rest + tissue.fiber * (0.89 + 0.72 * seed),
    })
  }
}

export function tension(fibers, step) {
  for (const f of fibers) {
    if (f.broken) {
      f.recoil = Math.max(0, f.recoil - step * 0.115)
      continue
    }
    const { a, b } = f
    if (!a.loose && !b.loose) continue
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (d <= f.rest * 1.24) continue
    const fatigue = Math.min(1, (a.worked + b.worked) * 0.58)
    const snapAt = f.limit * (1 - (f.exposed ? 0.24 : 0.42) * fatigue)
    if (d > snapAt) {
      f.broken = true
      f.recoil = 1
      // A snapped strand whips back into its own root instead of
      // vanishing: each end recoils away from the break point, the
      // exposed (longer, thinner) strands snapping hardest.
      const whip = (f.exposed ? 0.016 : 0.009) / d
      if (a.loose) { a.vx -= dx * whip; a.vy -= dy * whip; a.vz += 0.004 }
      if (b.loose) { b.vx += dx * whip; b.vy += dy * whip; b.vz += 0.004 }
      continue
    }
    // Necking: the strand thins as it stretches, so its pull first
    // rises, then falls away as the waist gives up near the snap
    // point. A constant spring read as rubber, not as a food thread.
    const stretch = d / snapAt
    const neck = Math.max(0.12, 1 - stretch ** 4)
    const pull = Math.min(0.006, (d - f.rest * 1.24) * 0.023) * (0.35 + 0.65 * neck) * step / d
    const u = a.loose ? pull * (1 - a.traction) : 0
    const v = b.loose ? pull * (1 - b.traction) : 0
    a.x += dx * u
    a.y += dy * u
    a.z += dz * u
    b.x -= dx * v
    b.y -= dy * v
    b.z -= dz * v
  }
}
