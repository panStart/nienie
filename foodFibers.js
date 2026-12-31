import { pouchVS } from './pouchSpace.js'

// A single reusable batch for the exposed strands. Both roots are material
// particles, so dragging, tearing and the bag use the same coordinates.
export function makeFibers(T, viewport, wrap, frame) {
  const segments = 9, capacity = 320
  const n = capacity * (segments + 1) * 2
  const vertices = new Float32Array(n * 3), data = new Float32Array(n * 3)
  const indices = new Uint16Array(capacity * segments * 6)
  let k = 0
  for (let i = 0; i < n; i += 2) {
    if (i % (2 * (segments + 1)) === segments * 2) continue
    indices.set([i, i + 1, i + 2, i + 2, i + 1, i + 3], k)
    k += 6
  }
  const geometry = new T.BufferGeometry()
  const attr = array => new T.BufferAttribute(array, 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', attr(vertices))
  geometry.setAttribute('detail', attr(data))
  geometry.setIndex(new T.BufferAttribute(indices, 1))
  const material = new T.ShaderMaterial({
    uniforms: { viewport, ...wrap, frame, bread: { value: 0 } },
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: pouchVS + `
      uniform vec4 frame, viewport;
      attribute vec3 detail;
      varying vec3 strand;
      void main(){
        strand=detail;
        vec2 q=vec2(position.x,frame.w-position.y*frame.y-position.z*frame.z)*frame.x;
        gl_Position=vec4(viewport.xy+enclosed(q)*viewport.zw,-.491-.18*(position.z*frame.y-position.y*frame.z),1.);
      }`,
    fragmentShader: `
      uniform float bread;
      varying vec3 strand;
      void main(){
        vec3 base=mix(vec3(1.,.63,.16),vec3(1.,.84,.54),bread);
        float edge=abs(strand.x);
        vec3 lit=base*(.82+.24*strand.y+.16*(1.-edge));
        lit+=vec3(.12,.11,.06)*(1.-smoothstep(.0,.52,abs(strand.x+.25)));
        gl_FragColor=vec4(lit,strand.z*(1.-smoothstep(.49,1.,edge)));
      }`,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 1.69
  mesh.visible = false

  function update(body, tissue) {
    mesh.visible = false
    if (!tissue?.fiber) return
    material.uniforms.bread.value = +(tissue.surface === 4)
    let count = 0
    function ribbon(a, b, f, d, reach, opacity, split = false) {
      if (count >= n) return
      const dx = b.x - a.x, dy = b.y - a.y
      const inv = 1 / Math.max(0.001, Math.hypot(dx, dy))
      const tension = Math.min(1, d / f.limit)
      const seed = split ? 1 - f.seed : f.seed
      const bow = (0.044 + 0.062 * (1 - tension)) * (seed * 2 - 1)
      const width = (0.012 + 0.021 * a.id) * (1 - 0.38 * tension) * (split ? 0.56 : 1)
      const phase = 21 * b.id
      const root = f.exposed ? 1.9 + 1.4 * seed : 0.7
      for (let j = 0; j <= segments; j++) {
        const t = j / segments, u = t * reach
        const arc = 4 * t * (1 - t)
        // Widen into irregular, fleshy roots and split a few bundles into
        // two hairs that meet again. Fine bends straighten under load.
        const wave = Math.sin(t * 9 + phase)
        const bend = arc * (bow + (0.042 - 0.027 * tension) * wave)
        const lip = Math.abs(2 * t - 1)
        const taper = f.broken ? 1 - t * 0.92 : 0.77 + root * lip * lip + 0.18 * wave
        for (let side = -1; side <= 1; side += 2) {
          const i = count++ * 3
          const w = (bend + side * width * taper) * inv
          vertices[i] = a.x + dx * u - dy * w
          vertices[i + 1] = a.y + dy * u + dx * w
          vertices[i + 2] = a.z + (b.z - a.z) * u + 0.059 + arc * (0.11 - 0.081 * tension)
          data[i] = side
          data[i + 1] = seed * 0.78 + 0.22 * arc
          data[i + 2] = opacity * (f.broken ? 1 - t : 1)
        }
      }
    }
    for (const f of body.fibers) {
      const { a, b } = f
      if (!a.loose || !b.loose || (f.broken && !f.recoil)) continue
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      const wear = (f.exposed ? 0.13 : 0.32) * (a.worked + b.worked)
      const opacity = Math.min(1, (d - f.rest * 1.07) * 11) * (1 - wear)
      if (opacity <= 0.04) continue
      if (!f.broken) {
        ribbon(a, b, f, d, 1, opacity)
        if (f.exposed && f.seed > 0.45) ribbon(a, b, f, d, 1, opacity * 0.81, true)
      } else {
        const reach = Math.min(0.47, f.limit * 0.47 * f.recoil / d)
        ribbon(a, b, f, d, reach, opacity * f.recoil)
        ribbon(b, a, f, d, reach, opacity * f.recoil)
      }
    }
    mesh.visible = count > 0
    geometry.setDrawRange(0, count / (2 * (segments + 1)) * segments * 6)
    for (const attribute of Object.values(geometry.attributes)) {
      attribute.clearUpdateRanges()
      if (count) attribute.addUpdateRange(0, count * 3)
      attribute.needsUpdate = !!count
    }
  }
  return { mesh, update }
}
