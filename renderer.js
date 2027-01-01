import { webImages } from './platform.js'
import { setPouchScale, pouchVS } from './pouchSpace.js'
import { makeContact } from './contact.js'
import { makeMold } from './moldSurface.js'
import { makeSurface } from './volumeSurface.js'
import { makeTide } from './tide.js'
import { makeShellMap } from './shellDepth.js'
import {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  OrthographicCamera,
  CanvasTexture,
  Texture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  DoubleSide,
  Vector4,
  BufferGeometry,
  BufferAttribute,
  DynamicDrawUsage,
  DataTexture,
  RGBAFormat,
  UnsignedByteType,
} from 'three'
// 参考 vc_nienie：主体（袋 + 捏捏）整体逆时针倾斜 6°，纸面坐标同步反变换。
const TILT = (-6 * Math.PI) / 180
const spin = { value: [Math.cos(TILT), Math.sin(TILT), 1] }
function spinShader(params) {
  const vs = params.vertexShader
  if (!vs || !/\bviewport\b/.test(vs) || !/void\s+main\s*\(/.test(vs)) return params
  const wrapped =
    vs.replace(/void\s+main\s*\(/, 'void main0(') +
    `
uniform vec3 spin;
void main(){
  main0();
  vec2 d=vec2((gl_Position.x-viewport.x)*spin.z,viewport.y-gl_Position.y);
  vec2 r=vec2(d.x*spin.x-d.y*spin.y,d.x*spin.y+d.y*spin.x);
  gl_Position.xy=vec2(viewport.x+r.x/spin.z,viewport.y-r.y);
}`
  return { ...params, vertexShader: wrapped, uniforms: { ...(params.uniforms || {}), spin } }
}
// 所有使用 viewport 的 3D 材质统一注入屏幕空间旋转；纸面 UI 材质不经过这里。
class SpinMaterial extends ShaderMaterial {
  constructor(params) {
    super(spinShader(params))
  }
}
const THREE = {
  WebGLRenderer,
  WebGLRenderTarget,
  Scene,
  OrthographicCamera,
  CanvasTexture,
  Texture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial: SpinMaterial,
  DoubleSide,
  Vector4,
  BufferGeometry,
  BufferAttribute,
  DynamicDrawUsage,
  DataTexture,
  RGBAFormat,
  UnsignedByteType,
}
import { toys, firstItem } from './catalog.js'
import { season } from './season.js'
import { characters } from './characters.js'
import { bindPockets } from './pockets.js'
import { bindChunks } from './chunks.js'
import { bindFragments } from './fragments.js'
import { splitGap } from './filling.js'
import { bindFilm } from './film.js'
import { gelVS, gelFS } from './materials.js'
import { drawDust } from './syrup.js'
import { bindToppings } from './toppings.js'
import { decodeMesh } from './lattice.js'
import { thumbImages } from './toyMeta.js'
import { drawBrandLogo } from './brandLogo.js'
export function createRenderer(canvas) {
  const makePockets = bindPockets(THREE)
  const makeChunks = bindChunks(THREE)
  const makeFragments = bindFragments(THREE)
  const pouch = bindFilm(THREE)
  const makeToppings = bindToppings(THREE)

  // Finish of the molded shell in catalog order. Rough skins scatter the softbox.
  const surfaceGloss = [
    0.28,
    0.095,
    0.33,
    0.215,
    0.135,
    0.16,
    0.185,
    0.14,
    0.32,
    0.074,
    0.38,
    0.36,
    0.37,
    0.11,
    0.125,
    0.22,
    0.22,
    0.215,
    0.39,
    0.275,
    0.43,
    0.135,
    0.194,
    0.193,
    0.13,
    0.377,
    0.155,
    ...characters.map((c) => c.gloss),
    ...season.map((c) => c.gloss),
  ]
  function offscreen(w, h) {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return c
  }
  function filtered(texture, flip = false, weightByAlpha = !flip) {
    // Filter coverage-weighted colors. Undo this in the surface shader only after sampling.
    texture.premultiplyAlpha = weightByAlpha
    texture.generateMipmaps = false
    texture.minFilter = LinearFilter
    texture.magFilter = LinearFilter
    texture.flipY = flip
    texture.needsUpdate = true
    return texture
  }
  // Canvas art and the custom model shaders already output display RGB.
  // Pass those values through unchanged both on screen and in the slide buffers.
  function paperMaterial(source) {
    return new ShaderMaterial({
      uniforms: { source: { value: source }, opacity: { value: 1 } },
      depthTest: false,
      depthWrite: false,
      vertexShader:
        'varying vec2 coords; void main(){coords=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader:
        'varying vec2 coords; uniform sampler2D source; uniform float opacity; void main(){vec4 c=texture2D(source,coords);gl_FragColor=vec4(c.rgb,c.a*opacity);}',
    })
  }

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false })
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  camera.position.z = 2
  const underlay = offscreen(780, 1680)
  const context2d = underlay.getContext('2d')
  const uiTexture = filtered(new CanvasTexture(underlay), true)

  const shell = makeShellMap(THREE)
  const back = new Mesh(new PlaneGeometry(2, 2), paperMaterial(uiTexture))
  back.renderOrder = -1
  back.updateMatrix()
  back.matrixAutoUpdate = false
  scene.add(back)
  // 标志性反馈顶层：独立透明画布，renderOrder 高于袋膜(10)/贴纸，
  // 字效星光画在这里才不会被 3D 袋子盖住（纸面层在袋子下方）。
  const overlay = offscreen(780, 1680)
  const overlayContext = overlay.getContext('2d')
  const overlayTexture = filtered(new CanvasTexture(overlay), true)
  const overlayMesh = new Mesh(new PlaneGeometry(2, 2), paperMaterial(overlayTexture))
  overlayMesh.material.transparent = true
  overlayMesh.renderOrder = 20
  overlayMesh.updateMatrix()
  overlayMesh.matrixAutoUpdate = false
  overlayMesh.frustumCulled = false
  scene.add(overlayMesh)
  const viewport = { value: new Vector4(0, 0, 1, -1) }
  const models = {},
    skins = {},
    images = {}
  const newGeom = () => new BufferGeometry()
  function createObj(geometry, vertexShader, fragmentShader, values, order) {
    const uniforms = { viewport }
    for (const key in values) uniforms[key] = { value: values[key] }
    const mat = new SpinMaterial({ uniforms, vertexShader, fragmentShader, side: DoubleSide })
    const mesh = new Mesh(geometry, mat)
    mesh.renderOrder = order
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    scene.add(mesh)
    return mesh
  }
  const fragments = makeFragments(viewport)
  scene.add(fragments.mesh)
  const chunks = makeChunks(viewport)
  scene.add(chunks.mesh)
  // v41 袋膜独立 viewport：袋框统一大小，物品 viewport 按属性缩放
  const bagViewport = { value: new Vector4(0, 0, 1, -1) }
  const bag = pouch(bagViewport)
  scene.add(bag.liner, bag.mesh)

  // 袋膜右下角品牌贴纸：只放裂壳团子图标，不带字标，静态取裂壳完成态。
  const STICKER_W = 192,
    STICKER_H = 192
  function makeStickerTexture() {
    const cv = document.createElement('canvas')
    cv.width = STICKER_W
    cv.height = STICKER_H
    const g = cv.getContext('2d')
    const font = "'PingFang SC', 'HarmonyOS Sans SC', 'MiSans', 'Noto Sans SC', 'Microsoft YaHei', sans-serif"
    const linGrad = (x0, y0, x1, y1, stops) => {
      const grad = g.createLinearGradient(x0, y0, x1, y1)
      for (const [o, col] of stops) grad.addColorStop(o, col)
      return grad
    }
    const radGrad = (x0, y0, r0, x1, y1, r1, stops) => {
      const grad = g.createRadialGradient(x0, y0, r0, x1, y1, r1)
      for (const [o, col] of stops) grad.addColorStop(o, col)
      return grad
    }
    const disk = (x, y, r, color) => {
      g.fillStyle = color
      g.beginPath()
      g.arc(x, y, r, 0, 6.284)
      g.fill()
    }
    const line = (x, y, u, v, col, lw = 2) => {
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(u, v)
      g.strokeStyle = col
      g.lineWidth = lw
      g.lineCap = 'round'
      g.stroke()
    }
    const spark = (x, y, r, color, spin = 0) => {
      g.save()
      g.translate(x, y)
      g.rotate(spin)
      g.beginPath()
      g.moveTo(0, -r)
      for (let i = 0; i < 4; i++) {
        g.quadraticCurveTo(r * 0.13, -r * 0.13, r, 0)
        g.rotate(Math.PI / 2)
      }
      g.closePath()
      g.fillStyle = color
      g.fill()
      g.restore()
    }
    // 图标中心约在 logo 坐标 x=15，按 4 倍绘制并居中到 192x192 贴纸纹理
    g.save()
    g.translate(36, 87)
    g.scale(4, 4)
    drawBrandLogo(g, 0, 0, { progress: 1, font, linGrad, radGrad, disk, spark, line, iconOnly: true, print: true })
    g.restore()
    const tex = new CanvasTexture(cv)
    tex.minFilter = LinearFilter
    tex.magFilter = LinearFilter
    tex.needsUpdate = true
    return tex
  }
  const stickerTex = makeStickerTexture()
  // 袋面印刷 logo：坐标直接用袋框单位（-0.5..0.5），与袋膜共用 bend/press/cover，
  // 细分网格随膜弯曲和按压形变，片元按褶皱法线调光并叠膜面高光，像印在袋上。
  const stkOffset = { value: [0.28, 0.26] }
  const stkSize = { value: [0.085, 0.085] }
  const fu = bag.filmUniforms
  const stickerMat = new SpinMaterial({
    uniforms: {
      viewport: bagViewport,
      map: { value: stickerTex },
      stkOffset,
      stkSize,
      wrapped: fu.wrapped,
      fade: fu.fade,
      pouchK: fu.pouchK,
      gripA: fu.gripA,
      gripB: fu.gripB,
      a: fu.a,
      b: fu.b,
      drag: fu.drag,
      cover: fu.cover,
    },
    transparent: true,
    side: DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader:
      pouchVS +
      `uniform vec4 viewport; uniform vec2 stkOffset; uniform vec2 stkSize;
      uniform vec4 a, b, drag;
      varying vec2 vUv; varying vec2 vBag; varying vec2 vShift;
      vec4 press(vec2 v, float force, vec2 motion){
        float d=dot(v,v);
        float spread=exp(-d*17.)*force;
        float contact=exp(-d*102.)*force;
        return vec4((motion*.24+v*.084)*spread+v*.24*contact,-v*contact*7.4);
      }
      void main(){
        vUv=vec2(uv.x,1.0-uv.y);
        vec2 p=stkOffset+position.xy*2.0*stkSize;
        vBag=p;
        vec4 load=press(p-a.xy,a.w,drag.xy)+press(p-b.xy,b.w,drag.zw);
        float pin=1.-smoothstep(.285,.387,max(abs(p.x),abs(p.y)));
        vec2 bent=bend(p);
        vShift=pin*load.xy+bent-p;
        gl_Position=vec4(viewport.xy+(p+vShift)*viewport.zw, 0.0, 1.0);
      }`,
    fragmentShader: `precision highp float;
      uniform sampler2D map; uniform sampler2D cover; uniform float fade;
      varying vec2 vUv; varying vec2 vBag; varying vec2 vShift;
      float box(vec2 v, vec2 radius) {
        vec2 d=abs(v)/radius;
        return 1.-smoothstep(.60,1.31,max(d.x,d.y));
      }
      void main(){
        vec2 bagUv=vBag+.5;
        vec4 film=texture2D(cover,bagUv);
        vec2 fold=(film.rg-.5)*0.82;
        // 印刷图案被褶皱轻微拉偏，与膜面纹理对齐
        vec2 uv=vUv+fold*0.014+vShift*0.35;
        vec4 c=texture2D(map,uv);
        // 贴合的窄接触影：采样右下偏移的轮廓，只在图案外露出一线
        float sh=texture2D(map,uv-vec2(.010,.014)).a;
        float shadow=sh*(1.-c.a)*.16;
        if(c.a<.02 && shadow<.01) discard;
        // 与袋膜同一套光影：褶皱法线决定明暗，膜面高光盖在印刷层之上
        vec3 n=normalize(vec3(fold,1.));
        vec2 m=vec2(.862*n.x+.507*n.y,.862*n.y-.507*n.x);
        m+=.083*(bagUv-.5)+vShift*.75;
        float window=box(m-vec2(-.318,-.038),vec2(.056,.237));
        float strip=box(m-vec2(.17,-.271),vec2(.286,.028));
        float fill=box(m-vec2(.321,.105),vec2(.034,.273));
        float ridge=smoothstep(.11,.58,length(fold));
        float gloss=window*.30+strip*.26+fill*.24+ridge*.10;
        float shade=.86+.22*smoothstep(-.35,.45,fold.x+fold.y);
        vec3 ink=c.rgb*shade;
        ink=mix(ink,vec3(1.,.985,.99),gloss*.55);
        // 油墨半透明融合：不完全遮住膜面，边缘自然羽化
        float alpha=c.a*.94;
        vec3 col=mix(vec3(.62,.30,.42),ink,clamp(c.a*3.,0.,1.));
        gl_FragColor=vec4(col,max(alpha,shadow)*fade);
      }`,
  })
  const stickerGeo = new PlaneGeometry(1, 1, 28, 28)
  const stickerMesh = new Mesh(stickerGeo, stickerMat)
  stickerMesh.renderOrder = 10
  stickerMesh.matrixAutoUpdate = false
  stickerMesh.frustumCulled = false
  stickerMesh.visible = false
  scene.add(stickerMesh)
  const bits = makeToppings(viewport)
  scene.add(bits.mesh)
  function stream(max, order) {
    const geo = newGeom()
    const a = new BufferAttribute(new Float32Array(max * 3), 3).setUsage(DynamicDrawUsage)
    const b = new BufferAttribute(new Float32Array(max * 3), 3).setUsage(DynamicDrawUsage)
    geo.setAttribute('position', a)
    geo.setAttribute('surface', b)
    const mesh = createObj(geo, gelVS, gelFS, { jamColor: null }, order)
    mesh.material.transparent = true
    mesh.material.forceSinglePass = true
    return {
      mesh,
      submit(vertices, normals, tint) {
        a.array.set(vertices)
        b.array.set(normals)
        for (const attr of [a, b]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, vertices.length)
          attr.needsUpdate = true
        }
        geo.setDrawRange(0, vertices.length / 3)
        mesh.visible = true
        mesh.material.uniforms.jamColor.value = tint
      },
    }
  }
  const dust = stream(1450, 3)
  const wrapUniforms = {
    wrapped: { value: 0 },
    pouchK: { value: 1 },
    gripA: { value: null },
    gripB: { value: null },
  }
  // 袋膜用自己的 grip/wrapped uniform（坐标按袋框换算，见 film.js）
  for (const obj of [chunks.mesh, dust.mesh, fragments.mesh, bits.mesh])
    Object.assign(obj.material.uniforms, wrapUniforms)
  const mold = makeMold(THREE, viewport, wrapUniforms)
  scene.add(mold.mesh)
  const tableContact = makeContact(THREE, viewport, wrapUniforms)
  scene.add(tableContact.mesh)
  const volume = makeSurface(THREE, viewport, wrapUniforms)
  scene.add(volume.mesh, volume.fibers)
  const tide = makeTide(THREE, scene, viewport, wrapUniforms)
  const pockets = makePockets(viewport, scene, wrapUniforms)
  const addAttr = (array, dynamic = false) => {
    const attr = new BufferAttribute(array, 3)
    if (dynamic) attr.setUsage(DynamicDrawUsage)
    return attr
  }
  let disposed = false
  async function model(key, root = '') {
    if (models[key]) return
    const response = await fetch(root + 'assets/models/' + key + '.bin')
    if (!response.ok) throw Error('模型 ' + key)
    const mesh = decodeMesh(await response.arrayBuffer())
    const geo = newGeom()
    geo.setAttribute('position', addAttr(mesh.rest))
    geo.setAttribute('shift', addAttr(mesh.dyn, true))
    geo.setAttribute('lean', addAttr(mesh.tilt, true))
    geo.setIndex(new BufferAttribute(mesh.idx, 1))
    geo.computeVertexNormals()
    models[key] = { geo, mesh }
  }
  function image(key, texture = true, root = '') {
    if (images[key]) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const im = new Image()
      im.onload = () => {
        if (disposed) {
          resolve()
          return
        }
        images[key] = im
        if (texture) skins[key] = filtered(new Texture(im), false, key !== 'film')
        resolve()
      }
      const png =
        key === 'background'
          ? 'assets/ui/background.jpg'
          : root + 'assets/skins/' + key + '.png'
      let compact = webImages?.has(key)
      im.onerror = () => {
        if (!compact || disposed) return reject(Error('贴图 ' + key))
        compact = false
        im.src = png
      }
      im.src = compact ? 'web/' + key + '.webp' : png
    })
  }
  function loadKeepsakes() {
    return Promise.all([image('pockets'), pockets.load()])
  }
  async function load() {
    // The browser can start playing while the optional prize models are in flight.
    const jobs = [
      loadToy(toys[firstItem].id, ''),
      image('garnishes'),
      image('film'),
      image('liner'),
      image('background', false),
      // 当前 6 款的专属缩略图（由 toyMeta.js 注册）
      ...thumbImages.map((key) => image(key, false)),
    ]
    await Promise.all(jobs)
  }
  function loadToy(n, root) {
    const jobs = []
    for (const i of [0, 2]) jobs.push(model(n + i, root), image(n + i, true, root))
    return Promise.all(jobs)
  }

  function release(n) {
    for (const key of [n + '0', n + '2']) {
      models[key]?.geo.dispose()
      skins[key]?.dispose()
      delete images[key]
      delete models[key]
      delete skins[key]
    }
  }
  // Capture both live 3D scenes only once per drag. The two quads then move
  // together without rebuilding the meshes or uploading a UI canvas per frame.
  let cards, captured
  function clearSlide() {
    captured = null
  }
  function slide(outgoing, incoming, offset, draw, ui, t, w, h) {
    if (!cards) {
      const layer = new Scene()
      const pages = [0, 1].map((i) => {
        const target = new WebGLRenderTarget(1, 1)
        const mesh = new Mesh(new PlaneGeometry(2, 2), paperMaterial(target.texture))
        mesh.material.transparent = true
        mesh.renderOrder = i
        layer.add(mesh)
        return { target, mesh }
      })
      cards = { layer, pages }
    }
    const { layer, pages } = cards
    if (!captured || captured[0] !== outgoing || captured[1] !== incoming) {
      captured = [outgoing, incoming]
      try {
        for (const i of [1, 0]) {
          const target = pages[i].target
          target.setSize(canvas.width, canvas.height)
          renderer.setRenderTarget(target)
          const toy = captured[i]
          draw(toy)
          uiTexture.needsUpdate = true
          paint(toy, ui.loc, t, w, h)
        }
      } finally {
        renderer.setRenderTarget(null)
      }
    }
    // 只切换中间样本区：先静止画一遍当前页作底（页眉/按钮/背景/提示
    // 全程不动），再用 scissor 把过渡裁剪在中间袋子区内纯交叉淡入淡出。
    // 不做平移：整页卡片一旦移动，裁剪区内背景格纹与区外错位，肉眼
    // 就是整页在抖；两张卡片背景完全对齐时淡入淡出无边、无抖。
    const L = ui.playLayout()
    const topFrac = Math.max(0, L.areaTop / ui.H)
    const bottomFrac = Math.min(1, (L.hintY - 10) / ui.H)
    const regionH = Math.max(0.1, bottomFrac - topFrac)
    const progress = Math.min(1, Math.abs(offset))
    pages[0].mesh.position.y = 0
    pages[0].mesh.material.uniforms.opacity.value = 1
    pages[1].mesh.visible = false
    renderer.render(layer, camera)
    pages[1].mesh.visible = true
    pages[0].mesh.position.y = 0
    pages[1].mesh.position.y = 0
    // smoothstep 让淡入两端速度为零，起止都不跳
    pages[1].mesh.material.uniforms.opacity.value =
      progress * progress * (3 - 2 * progress)
    renderer.setScissorTest(true)
    renderer.setScissor(0, h * (1 - bottomFrac), w, h * regionH)
    renderer.render(layer, camera)
    renderer.setScissorTest(false)
    pages[1].mesh.material.uniforms.opacity.value = 1
  }
  function resize(w, h) {
    w = Math.max(1, Math.floor(w) || 1)
    h = Math.max(1, Math.floor(h) || 1)
    // 尽量贴近屏幕原生像素密度（上限 3x），再用总像素预算兜底高分辨率屏的填充率
    const budget = Math.sqrt(3000000 / Math.max(1, w * h))
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3, Math.max(1, budget)))
    renderer.setSize(w, h, false)
    // 纸面 UI 直接按 WebGL 实际缓冲分辨率绘制，纹理与像素 1:1，避免二次缩放发糊
    if (underlay.width !== canvas.width || underlay.height !== canvas.height) {
      // WebGL2 不可变纹理：改尺寸前先 dispose 释放旧纹理，再按新尺寸重传，避免 GL_INVALID_VALUE
      uiTexture.dispose()
      underlay.width = canvas.width
      underlay.height = canvas.height
      uiTexture.needsUpdate = true
      overlayTexture.dispose()
      overlay.width = canvas.width
      overlay.height = canvas.height
      overlayTexture.needsUpdate = true
    }
    spin.value[2] = w / Math.max(1, h)
    renderer.setClearColor(0xfce3ea)
    renderer.clear()
  }
  function paint(toy, loc, t, w, h) {
    for (const o of [dust.mesh, bits.mesh]) o.visible = false
    pockets.clear()
    tide.mesh.visible = false
    tableContact.mesh.visible = volume.mesh.visible = volume.fibers.visible = mold.mesh.visible = false
    fragments.mesh.visible = false
    chunks.mesh.visible = false
    bag.liner.visible = bag.mesh.visible = false
    stickerMesh.visible = false
    if (toy && loc) {
      const { stage, tear, wear, recipe, item, col } = toy,
        final = stage === 2
      // For off-centre bites the original shape carries the actual local fracture.
      const suffix = toy.character
          ? toy.reacting || final
            ? 2
            : 0
          : final && (toy.fruit || Math.hypot(...tear.mid) < 0.135)
            ? 2
            : 0,
        model = models[toy.base + suffix]
      const baseMap = skins[toy.skin + suffix]
      viewport.value.set(
        (2 * loc.x) / w - 1,
        1 - (2 * loc.y) / h,
        (loc.size * 2) / w,
        (-loc.size * 2) / h,
      )
      const bagSize = loc.bagSize || loc.size
      bagViewport.value.set(
        (2 * loc.x) / w - 1,
        1 - (2 * loc.y) / h,
        (bagSize * 2) / w,
        (-bagSize * 2) / h,
      )
      const bagK = loc.size / bagSize
      if (toy.bagged && skins.film) {
        // 印刷 logo 直接锚在袋框右下角（袋框单位），随袋膜形变，不随物品缩放漂移
        stickerMesh.visible = true
        stkOffset.value[0] = 0.28
        stkOffset.value[1] = 0.26
        stkSize.value[0] = 0.085
        stkSize.value[1] = 0.085 * (STICKER_H / STICKER_W)
      }
      if (!final) shell.update(toy, model, t)
      if (toy.bagged) toy.deform(model.mesh)
      const elapsed = tear ? Math.max(0, t - tear.t) / 1000 : 10
      const split = !!tear?.split && (!toy.character || item === 27),
        dir = tear?.dir || [1, 0],
        mid = tear?.mid || [0, 0]
      const impulse = final ? 1.56 * Math.exp(-elapsed * 6.7) * Math.sin(elapsed * 23) : 0
      const gap = split ? splitGap(tear, elapsed, impulse) : 0
      wrapUniforms.pouchK.value = bagK
      setPouchScale(bagK)
      wrapUniforms.gripA.value = toy.film.grips[0]
      wrapUniforms.gripB.value = toy.film.grips[1]
      // 袋膜淡入淡出进度同步给主体袋壁压缩与袋面贴纸，三者一起过渡
      const bagFade = skins.film && skins.liner
        ? bag.update(toy, skins.film, model.mesh, gap, impulse, skins.liner, bagK, t)
        : toy.bagged ? 1 : 0
      wrapUniforms.wrapped.value = bagFade
      stickerMesh.visible = bagFade > 0.01 && !!skins.film
      // Keep the original Blender mesh until its last section is removed.
      // Only the material surfacing through the broken skin needs meshing.
      if (!final) mold.update(toy, model, baseMap, shell.texture, surfaceGloss[item])
      if (final && toy.crumb) chunks.update(toy, skins[toy.skin + '0'])
      if (!toy.crumb && (final || wear.chips.length || wear.breach || wear.miles || toy.hand?.cutPulp))
        volume.update(toy, uiTexture, baseMap, shell.texture)
      if (final) tableContact.update(toy)
      fragments.update(toy, skins[toy.skin + '0'], t)
      if (wear.dust.length) drawDust(t, toy, dust.submit)
      if (!toy.material.candies || skins.trinkets)
        bits.update(toy, t, toy.material.candies ? skins.trinkets : skins.garnishes)
      if (toy.bagged && toy.material.mode === 7) tide.update(toy)
      pockets.update(toy, skins, models)
    }
    renderer.render(scene, camera)
  }

  // A row texture is touched only when that row enters the viewport.
  // Clipping the visible fraction in UV space also clips partial cards.
  const rowPool = []
  function hideRows() {
    for (const row of rowPool) if (row) row.mesh.visible = false
  }
  function getRow(index) {
    if (rowPool[index]) return rowPool[index]
    const rowSurface = offscreen(640, 416)
    const ctx = rowSurface.getContext('2d')
    const source = filtered(new CanvasTexture(rowSurface), true)
    const uvRange = new Vector4(0, 1, 0, 1)
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { source: { value: source }, uvRange: { value: uvRange } },
      vertexShader: `uniform vec4 uvRange;
        varying vec2 coords;
        void main(){
          coords=vec2(uv.x,1.-mix(uvRange.y,uvRange.x,uv.y));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `uniform sampler2D source;
        varying vec2 coords;
        void main(){gl_FragColor=texture2D(source,coords);}`,
    })
    const mesh = new Mesh(new PlaneGeometry(2, 2), mat)
    mesh.renderOrder = 5
    scene.add(mesh)
    return (rowPool[index] = {
      ctx,
      mesh,
      source,
      place(x, y, w, h, from, to, updated) {
        if (updated) source.needsUpdate = true
        mesh.position.set(2 * x + w - 1, 1 - 2 * y - h, 0)
        mesh.scale.set(w, h, 1)
        uvRange.set(from / rowSurface.height, to / rowSurface.height, 0, 1)
        mesh.visible = true
      },
    })
  }
  function dispose() {
    disposed = true
    for (const row of rowPool) row?.source.dispose()

    for (const page of cards?.pages || []) {
      page.target.dispose()
      page.mesh.geometry.dispose()
      page.mesh.material.dispose()
    }
    for (const m of Object.values(models)) m.geo.dispose()
    for (const s of Object.values(skins)) s.dispose()
    scene.traverse((o) => {
      o.material?.dispose()
      o.geometry?.dispose()
    })
    tableContact.shadow.dispose()
    volume.mesh.material.uniforms.frostMap.value.dispose()
    volume.mesh.material.uniforms.dyeMap.value?.dispose()
    pockets.dispose()
    shell.dispose()
    uiTexture.dispose()
    overlayTexture.dispose()
    stickerTex.dispose()
    stickerMat.dispose()
    stickerMesh.geometry.dispose()
    renderer.dispose()
  }
  return {
    getRow,
    hideRows,
    paper: underlay,
    overlay,
    overlayContext,
    uploadOverlay() {
      overlayTexture.needsUpdate = true
    },
    makeListSurface() {
      const surface = offscreen(640, 1344)
      return { surface, context: surface.getContext('2d') }
    },
    context2d,
    images,
    load,
    loadKeepsakes: webImages ? loadKeepsakes : null,
    loadToy,
    release,
    slide,
    clearSlide,
    resize,
    paint,
    dispose,
    upload() {
      uiTexture.needsUpdate = true
    },
  }
}
