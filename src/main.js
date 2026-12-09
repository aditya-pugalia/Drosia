import './style.css'
import gsap from 'gsap'
import LocomotiveScroll from 'locomotive-scroll'

import * as THREE from 'three'
import { buildBrain, decodeBrain, gunzip } from './brain-format.js'
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// ---------- CAMERA PATH (tweak these) ----------
const START_Z = 6        // where the camera begins
const STEP = 6           // how far it pulls back for each passage
const READ = 8           // distance between the camera and the passage it's showing
const FOV = 35

const canvas = document.querySelector('.brain')
// each passage after the opening is paired with one milestone model; its note sits under the model
const panels = [...document.querySelectorAll('.panel:not(.milestone-panel)')]
panels.slice(1).forEach((panel, k) => { panel.dataset.milestone = k })
const notes = [...document.querySelectorAll('.milestone-panel')]
const title = document.querySelector('.title')
const pill = document.querySelector('.pill')
const last = panels.length - 1
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// if WebGL is unavailable this throws, and the page stays a normal scrolling page
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
document.body.classList.add('scene-on')
// the loading screen (loader.js) now knows progress is on its way
dispatchEvent(new Event('drosia:start'))

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200)

// ---------- LIGHTS ----------
scene.add(new THREE.AmbientLight(0xffffff, 1.2))
const sun = new THREE.DirectionalLight(0xffffff, 2)
sun.position.set(3, 4, 5)
scene.add(sun)

// ---------- STARS: give the pull-back a sense of depth ----------
const starPositions = new Float32Array(1500 * 3)
for (let i = 0; i < starPositions.length; i += 3) {
  starPositions[i] = (Math.random() - 0.5) * 60
  starPositions[i + 1] = (Math.random() - 0.5) * 40
  starPositions[i + 2] = Math.random() * 55 - 15
}
const starGeometry = new THREE.BufferGeometry()
starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({
  color: getComputedStyle(document.body).color, size: 0.05, transparent: true, opacity: 0.55
}))
scene.add(stars)

// ---------- SIX CHROME ORBS, one per AI milestone ----------
const MILESTONES = [
  { year: 1997, title: 'Deep Blue beats Kasparov', model: 'king' },
  { year: 2016, title: 'AlphaGo masters Go', model: 'go' },
  { year: 2020, title: 'AlphaFold folds proteins', model: 'protein' },
  { year: 2022, title: 'ChatGPT goes public', model: 'chat' },
  { year: 2024, title: 'Fruit fly brain mapped', model: 'connectome' },
  { year: 2024, title: 'AlphaGeometry solves Olympiad geometry', model: 'geometry' },
]

const pmrem = new THREE.PMREMGenerator(renderer)
const room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture

// ---------- MILESTONE MODELS: built from simple shapes, all chrome ----------
const MODELS = {
  // chess king: a turned body with a cross on top
  king(metal) {
    const g = new THREE.Group()
    const profile = [[0, -0.5], [0.3, -0.5], [0.3, -0.42], [0.2, -0.36], [0.12, -0.1], [0.1, 0.15], [0.18, 0.2], [0.1, 0.25], [0.15, 0.34], [0, 0.36]]
    g.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32), metal))
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), metal)
    bar.position.y = 0.45
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.05, 0.05), metal)
    arm.position.y = 0.47
    g.add(bar, arm)
    return g
  },
  // a corner of a Go board with three stones
  go(metal) {
    const g = new THREE.Group()
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.8), metal)
    g.add(board)
    const stone = new THREE.SphereGeometry(0.12, 24, 12)
    ;[[-0.2, -0.2], [0.2, 0], [0, 0.2]].forEach(([x, z], i) => {
      const s = new THREE.Mesh(stone, i === 1 ? new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.2, envMap: room }) : metal)
      s.scale.y = 0.45
      s.position.set(x, 0.08, z)
      g.add(s)
    })
    g.rotation.x = 0.5
    return g
  },
  // a folded protein: a coil that loops back on itself
  protein(metal) {
    const points = []
    for (let i = 0; i <= 200; i++) {
      const t = i / 200
      const a = t * Math.PI * 14
      const center = new THREE.Vector3(Math.sin(t * Math.PI * 2) * 0.25, (t - 0.5) * 0.8, Math.cos(t * Math.PI * 3) * 0.15)
      points.push(center.add(new THREE.Vector3(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1)))
    }
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 300, 0.03, 8), metal)
  },
  // chat bubble with typing dots
  chat(metal) {
    const s = new THREE.Shape()
    const w = 0.4, h = 0.26, r = 0.12
    s.moveTo(-w + r, -h); s.lineTo(-0.15, -h); s.lineTo(-0.3, -h - 0.16); s.lineTo(-0.25, -h)
    s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h)
    s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h)
    const g = new THREE.Group()
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4 }), metal)
    body.position.z = -0.05
    g.add(body)
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.2, envMap: room })
    ;[-0.15, 0, 0.15].forEach((x) => {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), white)
      dot.position.set(x, 0, 0.1)
      g.add(dot)
    })
    return g
  },
  // neurons and their connections
  connectome(metal) {
    const g = new THREE.Group()
    const shape = new THREE.IcosahedronGeometry(0.4, 1)
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(shape), new THREE.LineBasicMaterial({ color: metal.color, transparent: true, opacity: 0.8 })))
    const node = new THREE.SphereGeometry(0.045, 12, 8)
    const pos = shape.getAttribute('position'), seen = new Set()
    for (let i = 0; i < pos.count; i++) {
      const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => v.toFixed(3)).join()
      if (seen.has(key)) continue
      seen.add(key)
      const n = new THREE.Mesh(node, metal)
      n.position.fromBufferAttribute(pos, i)
      g.add(n)
    }
    return g
  },
  // a triangle inside its circumscribed circle
  geometry(metal) {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 12, 64), metal))
    const corners = [0, 1, 2, 0].map((k) => {
      const a = Math.PI / 2 + (k * Math.PI * 2) / 3
      return new THREE.Vector3(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0)
    })
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(corners, false, 'catmullrom', 0), 64, 0.025, 8), metal))
    corners.slice(0, 3).forEach((c) => {
      const v = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), metal)
      v.position.copy(c)
      g.add(v)
    })
    return g
  },
}

const orbs = new THREE.Group()
;[0x3d6bff, 0x9d5cff, 0xff4f3f, 0xff9433, 0x2ec27e, 0xf5c518].forEach((color, i) => {
  const metal = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.16, envMap: room })
  const model = MODELS[MILESTONES[i].model](metal)
  model.userData.color = color
  model.scale.setScalar(1.7)
  const angle = (i / 6) * Math.PI * 2
  model.position.set(Math.cos(angle) * 4.6, Math.sin(angle) * 3.2, Math.sin(angle * 2) - 1)
  orbs.add(model)
})

// ---------- MILESTONE LABELS: year and name under each model ----------
const labels = MILESTONES.map((m, i) => {
  const tag = document.createElement('span')
  tag.className = 'milestone'
  tag.style.setProperty('--c', '#' + new THREE.Color(orbs.children[i].userData.color).getHexString())
  tag.innerHTML = `<b>${m.year}</b> ${m.title}`
  const object = new CSS3DObject(tag)
  scene.add(object)
  return object
})
const orbSpot = new THREE.Vector3()
scene.add(orbs)

// ---------- FLY BRAIN ----------
const brain = new THREE.Group()
scene.add(brain)
const brainDots = []
let flyBrain

let revealed = false   // has the loading screen lifted yet?
const riseBrain = () => { if (!calm) gsap.from(brain.position, { y: -1.2, duration: 1, ease: 'power2.out' }) }

// The brain (1.5 million points) is packed by scripts/compress-brain.mjs into
// a ~5 MB file. It's read in chunks so the loading screen can show how far
// along it is: download fills 0-90%, unpacking and building the rest.
const BRAIN_BYTES = 5015179   // used when the server hides the file's size
const report = (share) => dispatchEvent(new CustomEvent('drosia:progress', { detail: share }))
async function loadBytes(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`)
  if (!response.body) return new Uint8Array(await response.arrayBuffer())
  const sized = !response.headers.get('content-encoding') && Number(response.headers.get('content-length'))
  const total = sized || BRAIN_BYTES
  const reader = response.body.getReader()
  const parts = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.length
    parts.push(value)
    report(Math.min(received / total, 1) * 0.9)
  }
  const bytes = new Uint8Array(received)
  let at = 0
  for (const part of parts) { bytes.set(part, at); at += part.length }
  return bytes
}
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

loadBytes('./fly_brain.bin')
  .then(async (bytes) => {
    report(0.93)
    // a server that gzips it again on the way has already been undone by the browser
    const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b
    const raw = gzipped ? await gunzip(bytes) : bytes.buffer
    report(0.96)
    await nextFrame()   // let the loading screen show it before decoding holds the page
    flyBrain = buildBrain(decodeBrain(raw))
    flyBrain.scale.setScalar(3.5)
    flyBrain.traverse((o) => { if (o.isPoints) brainDots.push(o.material) })
    brain.add(flyBrain)
    document.body.dataset.brain = 'ready'
    if (revealed) riseBrain()
  })
  .catch((error) => console.error(error))
  .finally(() => dispatchEvent(new Event('drosia:ready')))

// ---------- PASSAGES: real HTML placed in the 3D scene ----------
const html = new CSS3DRenderer()
html.domElement.classList.add('scene-layer')
document.querySelector('.passages').after(html.domElement)

const objects = panels.map((panel) => {
  const object = new CSS3DObject(panel)
  panel.style.userSelect = 'text'
  scene.add(object)
  return object
})

const noteObjects = notes.map((note) => {
  const object = new CSS3DObject(note)
  scene.add(object)
  return object
})

// where the model sits on screen at a milestone stop, as a share of the window
const modelX = () => (wide ? width * 0.22 : 0)
const modelY = () => (wide ? height * 0.1 : height * 0.28)
let noteScale = 1

let width, height, wide
let side = []      // -1 left, 0 middle, 1 right
let stops = []     // where the camera sits for each passage
let tour = []      // 1 for milestone stops, where the brain steps back
let offsets = []   // each passage, relative to its camera stop
let narrowLift = 0
const spot = new THREE.Vector3()

function layout() {
  width = innerWidth
  height = innerHeight
  wide = width >= 800
  renderer.setSize(width, height, false)
  html.setSize(width, height)
  camera.aspect = width / height
  camera.updateProjectionMatrix()


  // size of one screen pixel, in world units, at reading distance (so text is sharp when you arrive)
  const unit = 2 * READ * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / height

  orbs.updateMatrixWorld(true)

  let passage = 0
  objects.forEach((object, i) => {
    const m = panels[i].dataset.milestone
    if (m !== undefined) {
      // face the milestone model: it sits on the left, its description on the right
      orbs.children[+m].getWorldPosition(spot)
      side[i] = wide ? 1 : 0
      tour[i] = 1
      stops[i] = new THREE.Vector3(
        spot.x + modelX() * unit,
        spot.y - modelY() * unit,
        spot.z + READ)
    } else {
      side[i] = (!wide || i === 0 || i === last) ? 0 : (passage % 2 ? -1 : 1)
      tour[i] = 0
      stops[i] = new THREE.Vector3(0, 0, START_Z + passage * STEP)
      passage++
    }
    const x = side[i] * Math.min(width * 0.25, 420)
    let y = wide ? 0 : -height * 0.18
    if (i === 0) y = -height * 0.27
    if (i === last) y = -height * 0.16
    if (tour[i]) y = wide ? 0 : -height * 0.27
    // keep tall passages on screen in short windows
    const fit = Math.min(1, (height - 110) / (panels[i].offsetHeight || 1))
    offsets[i] = new THREE.Vector3(x * unit, y * unit * fit, -READ)
    object.position.copy(stops[i]).add(offsets[i])
    object.scale.setScalar(unit * fit)
  })
}
layout()
addEventListener('resize', layout)
document.fonts.ready.then(layout)

const pixelAt = (d) => 2 * d * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / height

// ---------- SCROLLING ----------
const track = document.querySelector('.track')
track.style.height = `${panels.length * 100}vh`

let settle, snapping = false
// smooth scrolling that settles on the nearest passage once the user stops
// Created when the loading screen lifts: until then there is nothing to scroll,
// and the page's own scrolling is held by the is-loading class.
let loco = null
function startSmoothScroll() {
  if (calm || loco) return
  loco = new LocomotiveScroll({
    lenisOptions: { lerp: 0.08, wheelMultiplier: 0.9, smoothWheel: true },
    scrollCallback: () => {
      clearTimeout(settle)
      if (!snapping) settle = setTimeout(snapToNearest, 140)
    },
  })
}
function goTo(i) {
  const top = THREE.MathUtils.clamp(i, 0, last) * innerHeight
  if (!loco) return scrollTo({ top, behavior: 'auto' })
  snapping = true
  loco.scrollTo(top, {
    duration: 1.1,
    easing: (t) => 1 - Math.pow(1 - t, 4),
    onComplete: () => { snapping = false },
  })
}
function snapToNearest() {
  const p = scrollY / innerHeight
  if (p > last) return // past the last passage, in the footer: let it rest
  if (Math.abs(p - Math.round(p)) > 0.01) goTo(Math.round(p))
}

const dots = document.querySelector('.dots')
const buttons = panels.map((panel, i) => {
  const button = document.createElement('button')
  button.setAttribute('aria-label', panel.querySelector('h2')?.textContent || 'Top')
  button.onclick = () => goTo(i)
  dots.append(button)
  return button
})

const mouse = { x: 0, y: 0 }
addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / innerWidth) * 2 - 1
  mouse.y = (e.clientY / innerHeight) * 2 - 1
})

// the camera lingers at each passage and moves quicker between them
function target() {
  const p = THREE.MathUtils.clamp(scrollY / innerHeight, 0, last)
  const i = Math.floor(p)
  return i + THREE.MathUtils.smoothstep(p - i, 0.15, 0.85)
}

let current = target()

let lastHiddenFrame = -Infinity
renderer.setAnimationLoop((ms) => {
  // behind the loading screen, draw only now and then: enough to warm the
  // scene up, light enough that the loader's counter stays smooth
  if (!revealed) {
    if (ms - lastHiddenFrame < 600) return
    lastHiddenFrame = ms
  }
  current = calm ? target() : current + (target() - current) * 0.08

  // milestone stops follow their model wherever it is right now
  panels.forEach((panel, i) => {
    if (!tour[i]) return
    orbs.children[+panel.dataset.milestone].getWorldPosition(spot)
    stops[i].set(spot.x + modelX() * pixelAt(READ), spot.y - modelY() * pixelAt(READ), spot.z + READ)
    objects[i].position.copy(stops[i]).add(offsets[i])
    // the milestone note hangs just under its model
    const note = noteObjects[+panel.dataset.milestone]
    noteScale = (wide ? 0.8 : 0.6) * pixelAt(READ)
    note.scale.setScalar(noteScale)
    note.position.set(spot.x, spot.y - 0.95 * orbs.scale.y - note.element.offsetHeight * noteScale / 2, spot.z)
  })

  const from = Math.floor(current), to = Math.min(from + 1, last), mix = current - from
  camera.position.lerpVectors(stops[from], stops[to], mix)
  const away = THREE.MathUtils.lerp(tour[from], tour[to], mix)

  // passages fade in as the camera reaches them and out as it leaves
  panels.forEach((panel, i) => {
    const opacity = 1 - THREE.MathUtils.smoothstep(Math.abs(current - i), 0.3, 0.65)
    panel.style.opacity = opacity
    panel.inert = opacity < 0.5
    objects[i].visible = opacity > 0.01
    if (tour[i]) {
      const note = noteObjects[+panel.dataset.milestone]
      note.element.style.opacity = opacity
      note.visible = opacity > 0.01
    }
  })

  // slide the brain to the empty side of the screen
  // the brain steps far back while the camera tours the milestones
  brain.position.z += (-16 * away - brain.position.z) * 0.08
  brainDots.forEach((material) => { material.transparent = true; material.opacity = 1 - away * 0.9 })
  const brainSide = (i) => tour[i] ? 0 : side[i]
  const shift = -THREE.MathUtils.lerp(brainSide(from), brainSide(to), mix) * width * 0.2
  const pixel = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / height
  brain.position.x += (shift * pixel - brain.position.x) * 0.1
  const lift = wide ? 0 : Math.min(current, 1) * height * 0.22 * pixel
  if (flyBrain) flyBrain.position.y = lift
  brain.scale.setScalar(Math.min(1, camera.aspect / 1.5 + 0.15))
  orbs.scale.setScalar(Math.min(1, camera.aspect / 1.5 + 0.25))

  // smaller dots when far away, so the brain doesn't turn into a solid blob
  const dotSize = 1.7 * THREE.MathUtils.clamp(Math.sqrt(START_Z / camera.position.z), 0.45, 1)
  brainDots.forEach((material) => { material.size = dotSize })

  if (!calm) {
    // turns a little between stops and ends facing forward again
    const turn = Math.sin(current / last * Math.PI * 2) * 0.5
    brain.rotation.y += (mouse.x * 0.3 + turn - brain.rotation.y) * 0.03
    brain.rotation.x += (mouse.y * 0.1 - brain.rotation.x) * 0.03
    orbs.children.forEach((orb, i) => { orb.rotation.y = ms * 0.0004 + i })
  }

  // labels follow their orb but stay upright and readable
  const labelOpacity = THREE.MathUtils.smoothstep(current, 0.6, 1.4) * (1 - away)
  labels.forEach((label, i) => {
    orbs.children[i].getWorldPosition(orbSpot)
    label.position.copy(orbSpot)
    label.position.y -= 0.95 * orbs.scale.y
    label.scale.setScalar(0.009 * Math.max(1, (camera.position.z - orbSpot.z) / 12))
    label.element.style.opacity = labelOpacity
        label.visible = labelOpacity > 0.01
  })

  const hero = THREE.MathUtils.smoothstep(current, 0, 0.7)
  title.style.opacity = 1 - hero
  title.style.translate = `0 ${-hero * 60}px`
  pill.style.opacity = hero
  pill.style.pointerEvents = hero > 0.5 ? 'auto' : 'none'

  buttons.forEach((button, i) => button.setAttribute('aria-current', i === Math.round(current)))

  renderer.render(scene, camera)
  html.render(scene, camera)
})

// the opening moves wait for the loading screen to lift
function intro() {
  revealed = true
  startSmoothScroll()
  if (flyBrain) riseBrain()
  if (!calm) {
    gsap.from(title, { yPercent: 30, duration: 1.2, scale: 0.75, filter: 'blur(50px)', ease: 'power3.out', delay: 0.35, clearProps: 'filter,scale,transform' })
  }
}
if (document.querySelector('.loader')) addEventListener('drosia:reveal', intro, { once: true })
else intro()
