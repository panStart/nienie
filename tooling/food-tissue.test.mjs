// Run from the repository root with Node 22.7+:
// node --test tooling/food-tissue.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { bagFrac, subjectFrac } from '../catalog.js'
import { seal } from '../pouchSpace.js'
import { createToy } from '../toy.js'
import { defaults, resolve } from '../feel.js'
import { tension } from '../foodTissue.js'

const noop = () => {}
const sound = new Proxy({}, { get: () => noop })
const cases = [
  // Item, taps to full break in the original build, liquid jets, fibres.
  [100, 13, false, true],
  [16, 12, true, false],
  [12, 12, true, false],
  [80, 12, false, true],
  [101, 15, false, false],
]

for (const [item, taps, wet, fibrous] of cases) {
  for (const wrapped of [false, true]) {
    test('item ' + item + (wrapped ? ' in bag' : ' unwrapped'), () => {
      let now = 0, finished = 0
      const toy = createToy(item, null, 0, {
        clock: () => now, sound, shake: noop, discover: noop, collect: noop,
        finish: () => finished++, speech: () => false, wrapped: () => wrapped,
      })
      const body = toy.pulp
      const step = (n = 1) => {
        for (let j = 0; j < n; j++) toy.tick(now += 1000 / 60, 1 / 60)
      }
      assert.equal(body.fibers.length > 0, fibrous)
      for (let i = 0; i < taps; i++) {
        toy.single(i ? 0 : 0.02, i ? 0 : -0.06, 0.09)
        step(2)
        assert.equal(toy.stage, i + 1 === taps ? 2 : 1)
      }
      assert.equal(finished, 1)
      assert.equal(body.plume.length > 0, wet)
      assert.equal(toy.core.jets.length > 0, wet)
      step(50)
      assert.ok(toy.down(1, -0.06, 0, 0.04))
      assert.ok(toy.down(2, 0.06, 0, 0.04))
      let bridges = 0
      for (let j = 1; j <= 23; j++) {
        toy.move(1, -0.06 - 0.012 * j, 0)
        toy.move(2, 0.06 + 0.012 * j, 0)
        step()
        bridges = Math.max(bridges, body.fibers.filter(f => !f.broken && f.a.side * f.b.side < 0).length)
      }
      assert.equal(bridges > 0, fibrous)
      toy.up(1)
      toy.up(2)
      const worked = () => body.points.reduce((s, p) => s + p.worked, 0)
      const before = worked()
      const root = body.points.find(p => p.loose && p.z > 0.12)
      const x = root.x * body.size()
      const y = (0.097 - root.y * Math.cos(0.305) - root.z * Math.sin(0.305)) * body.size()
      toy.down(3, x, y, 0.04)
      for (let j = 1; j <= 18; j++) {
        toy.move(3, x * (1 - j / 18), y * (1 - j / 18))
        step()
      }
      toy.up(3)
      step(15)
      assert.ok(worked() > before)
      assert.ok(body.points.every(p => [p.x, p.y, p.z].every(Number.isFinite)))
      assert.equal(body.grip.size, 0)
      assert.equal(toy.bagged, wrapped)
      assert.equal(finished, 1)
    })
  }
}

test('severed fibers retract and do not reconnect', () => {
  const point = x => ({ x, y: 0, z: 0, worked: 0, loose: true, traction: 0 })
  const f = { a: point(0), b: point(1), rest: 0.1, limit: 0.5 }
  tension([f], 1)
  assert.ok(f.broken && f.recoil === 1)
  f.b.x = 0.2
  for (let i = 0; i < 10; i++) tension([f], 1)
  assert.equal(f.recoil, 0)
  assert.equal(f.a.x, 0)
})

test('stock profiles do not override custom fillings or unrelated toys', () => {
  for (const [item] of cases) {
    const settings = { ...defaults(item), flavor: 11 }
    assert.equal(resolve(item, null, settings, [1, 1, 1]).tissue, undefined)
  }
  assert.equal(resolve(0, null, defaults(0), [1, 1, 1]).tissue, undefined)
})

for (const [item, taps] of cases) {
  test('released filling reaches the four seals and remains draggable for ' + item, () => {
    let now = 0
    const toy = createToy(item, null, 0, {
      clock: () => now, sound, shake: noop, discover: noop, collect: noop,
      finish: noop, speech: () => false, wrapped: () => true,
    })
    const body = toy.pulp
    const step = (n) => {
      for (let j = 0; j < n; j++) toy.tick(now += 1000 / 60, 1 / 60)
    }
    const initial = body.size()
    for (let i = 0; i < taps; i++) {
      assert.equal(body.size(), initial)
      toy.single(i ? 0 : 0.02, i ? 0 : -0.06, 0.09)
      step(2)
    }
    const edge = seal * bagFrac / subjectFrac(item)
    assert.ok(body.size() > initial && body.size() < edge)
    step(78)
    assert.ok(Math.abs(body.size() - edge) < 1e-6)
    for (const x of [-0.88, 0, 0.88]) {
      for (const y of [-0.88, 0, 0.88]) {
        assert.ok(body.hit(x * edge, y * edge), 'empty area at ' + [x, y])
      }
    }
    assert.ok(toy.down(1, -edge * 0.83, -edge * 0.83, 0.04))
    toy.move(1, -edge, -edge)
    step(3)
    assert.equal(body.grip.get(1)?.x, -edge)
    assert.equal(body.grip.get(1)?.y, -edge)
    toy.up(1)
    toy.toggleWrap()
    step(1)
    assert.ok(body.size() <= initial)
    toy.toggleWrap()
    step(1)
    assert.ok(Math.abs(body.size() - edge) < 1e-6)
  })
}
