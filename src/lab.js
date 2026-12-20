import './lab-gate.js'
import {
  HIDDEN_NEURONS,
  PASS_SCORE,
  RIPE_MAX,
  RIPE_MIN,
  accuracy,
  biasedData,
  createNet,
  describeFruit,
  diagnose,
  makeTestSet,
  predict,
  starterData,
  trainEpoch,
  truthOf,
} from './lab-model.js'
import { MISSION_COUNT, completeMission, readLabProgress } from './lab-progress.js'
import { setupTour } from './tour.js'

const MAX_POINTS = 80
const MAX_UNDO = 50
const HIT_PX = 14
const MIN_EACH = 3
const MAX_EPOCHS = 600
const TARGET_LOSS = 0.02
const TEST_STEP_MS = 190
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const $ = (selector) => document.querySelector(selector)
const els = {
  missions: [...document.querySelectorAll('.mission')],
  brush: [...document.querySelectorAll('.brush [role="radio"]')],
  load: $('#load-examples'),
  undo: $('#undo'),
  clear: $('#clear-examples'),
  map: $('#map'),
  mapBox: $('.map-box'),
  tre: $('.tre'),
  kicker: $('#mission-kicker'),
  title: $('#mission-title'),
  text: $('#mission-text'),
  steps: $('#mission-steps'),
  hidden: $('#hidden-toggle'),
  hiddenNote: $('#hidden-note'),
  train: $('#train'),
  test: $('#test'),
  trainNote: $('#train-note'),
  statExamples: $('#stat-examples'),
  statEpochs: $('#stat-epochs'),
  statLoss: $('#stat-loss'),
  statAccuracy: $('#stat-accuracy'),
  lossChart: $('#loss-chart'),
  net: $('#net'),
  results: $('#results'),
  resultsKicker: $('#results-kicker'),
  resultsTitle: $('#results-title'),
  resultsSummary: $('#results-summary'),
  resultsScore: $('#results-score'),
  mistakes: $('#mistakes'),
  resultsActions: $('#results-actions'),
}

const MISSIONS = {
  1: {
    color: 'var(--m1)',
    kicker: 'Mission 1 of 3 · Training data',
    title: 'Teach Tre',
    text: 'Show Tre some examples of fruit. Pick “Safe to eat” or “Avoid,” then click the map to place a fruit. Only you know the rule, which is that ripe fruit is safe and unripe or rotten fruit isn’t. You can also choose “Load examples” to start with a prepared set.',
    data: () => [],
    hidden: true,
    steps: [
      { text: `Add at least ${MIN_EACH} Safe and ${MIN_EACH} Avoid examples`, done: (s) => countLabel(1) >= MIN_EACH && countLabel(0) >= MIN_EACH },
      { text: 'Train Tre', done: (s) => isTrained() },
      { text: 'Pass a test flight (16 out of 20 or better)', done: (s) => s.passed },
    ],
  },
  2: {
    color: 'var(--m2)',
    kicker: 'Mission 2 of 3 · Hidden layers',
    title: 'One neuron isn’t enough',
    text: 'This mission starts with prepared examples and a single neuron. Train the model, run a test flight, and review the mistakes. Then turn on the hidden layer and compare the results.',
    data: starterData,
    hidden: false,
    steps: [
      { text: 'Train and test with the hidden layer off', done: (s) => s.testedWithoutHidden },
      { text: 'Turn the hidden layer on and train again', done: (s) => state.hidden && isTrained() },
      { text: 'Pass a test flight', done: (s) => s.passed },
    ],
  },
  3: {
    color: 'var(--m5)',
    kicker: 'Mission 3 of 3 · Bias in data',
    title: 'Fix the bias',
    text: 'This dataset represents an orchard where every ripe fruit was red and every unsafe fruit was green. The labels are correct, but some combinations are missing. Test the model, review its mistakes, and add examples that fill those gaps.',
    data: biasedData,
    hidden: true,
    steps: [
      { text: 'Run a test flight on the orchard data', done: (s) => s.testedOriginal },
      { text: 'Add at least 4 examples that fill the gaps', done: (s) => s.added >= 4 },
      { text: 'Train again and pass a test flight', done: (s) => s.passed },
    ],
  },
}

const state = {
  mission: 1,
  points: [],
  hidden: true,
  brush: 1,
  dataVersion: 0,
  net: null,
  trainedKey: null,
  lossHistory: [],
  training: false,
  testing: false,
  test: null,
  highlight: null,
  flagged: new Set(),
  showRule: false,
  cursor: { x: 0.5, y: 0.5, visible: false },
  flags: {},
  undo: [],
  hover: -1,
}

const countLabel = (label) => state.points.filter((point) => point.label === label).length
const configKey = () => `${state.dataVersion}:${state.hidden}`
const isTrained = () => state.net !== null && state.trainedKey === configKey()

function startMission(number) {
  state.mission = number
  state.points = MISSIONS[number].data().map((point) => ({ ...point }))
  state.hidden = MISSIONS[number].hidden
  state.dataVersion += 1
  state.net = null
  state.trainedKey = null
  state.lossHistory = []
  state.training = false
  state.test = null
  state.highlight = null
  state.flagged = new Set()
  state.showRule = false
  state.undo = []
  state.hover = -1
  state.flags = { passed: false, testedWithoutHidden: false, testedOriginal: false, added: 0, originalVersion: state.dataVersion }
  els.results.hidden = true
  els.trainNote.textContent = ''
  if (location.hash !== `#mission-${number}`) history.replaceState(null, '', `#mission-${number}`)
  render()
}

function dataChanged() {
  state.dataVersion += 1
  state.test = null
  state.highlight = null
  render()
}

function palette() {
  const style = getComputedStyle(document.documentElement)
  const read = (name, fallback) => style.getPropertyValue(name).trim() || fallback
  return {
    safe: read('--m1', '#3d6bff'),
    avoid: read('--m4', '#ff9433'),
    ink: read('--tx', '#0e0e0d'),
    paper: read('--bg', '#efeee9'),
    bad: read('--bad', '#ff4f3f'),
    ok: read('--ok', '#2ec27e'),
  }
}

const hexToRgb = (hex) => {
  const value = hex.replace('#', '')
  const full = value.length === 3 ? [...value].map((c) => c + c).join('') : value
  const number = parseInt(full, 16)
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255]
}
const fade = (hex, alpha) => `rgba(${hexToRgb(hex).join(', ')}, ${alpha})`

const mapCtx = els.map.getContext('2d')
let mapSize = 0
const heat = document.createElement('canvas')
const HEAT = 48
heat.width = HEAT
heat.height = HEAT
const heatCtx = heat.getContext('2d')

function sizeCanvas(canvas, ctx, width, height) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * ratio)
  canvas.height = Math.round(height * ratio)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
}

function resize() {
  mapSize = els.mapBox.clientWidth
  sizeCanvas(els.map, mapCtx, mapSize, mapSize)
  const chartWidth = els.lossChart.clientWidth
  sizeCanvas(els.lossChart, lossCtx, chartWidth, 64)
  drawMap()
  drawLoss()
}

const toCanvas = (x, y) => [x * mapSize, (1 - y) * mapSize]
const fromCanvas = (cx, cy) => [Math.min(Math.max(cx / mapSize, 0.01), 0.99), Math.min(Math.max(1 - cy / mapSize, 0.01), 0.99)]

function drawHeat(colors) {
  const image = heatCtx.createImageData(HEAT, HEAT)
  const safe = hexToRgb(colors.safe)
  const avoid = hexToRgb(colors.avoid)
  for (let row = 0; row < HEAT; row++) {
    for (let col = 0; col < HEAT; col++) {
      const p = predict(state.net, (col + 0.5) / HEAT, 1 - (row + 0.5) / HEAT)
      const tint = p >= 0.5 ? safe : avoid
      const i = (row * HEAT + col) * 4
      image.data[i] = tint[0]
      image.data[i + 1] = tint[1]
      image.data[i + 2] = tint[2]
      image.data[i + 3] = Math.round((0.1 + Math.abs(p - 0.5) * 0.5) * 255)
    }
  }
  heatCtx.putImageData(image, 0, 0)
  mapCtx.imageSmoothingEnabled = true
  mapCtx.drawImage(heat, 0, 0, mapSize, mapSize)
}

function drawBoundary(colors) {
  const cells = 64
  const step = mapSize / cells
  mapCtx.fillStyle = colors.ink
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = (col + 0.5) / cells
      const y = 1 - (row + 0.5) / cells
      const here = predict(state.net, x, y) >= 0.5
      const right = col + 1 < cells && (predict(state.net, x + 1 / cells, y) >= 0.5) !== here
      const below = row + 1 < cells && (predict(state.net, x, y - 1 / cells) >= 0.5) !== here
      if (right || below) mapCtx.fillRect(col * step + step / 2 - 1, row * step + step / 2 - 1, 2, 2)
    }
  }
}

function drawSafe(x, y, colors, radius = 7) {
  mapCtx.beginPath()
  mapCtx.arc(x, y, radius, 0, Math.PI * 2)
  mapCtx.fillStyle = colors.safe
  mapCtx.fill()
  mapCtx.lineWidth = 2
  mapCtx.strokeStyle = colors.paper
  mapCtx.stroke()
}

function drawAvoid(x, y, colors, size = 6) {
  mapCtx.lineCap = 'round'
  for (const [width, color] of [[6, colors.paper], [3.2, colors.avoid]]) {
    mapCtx.lineWidth = width
    mapCtx.strokeStyle = color
    mapCtx.beginPath()
    mapCtx.moveTo(x - size, y - size)
    mapCtx.lineTo(x + size, y + size)
    mapCtx.moveTo(x + size, y - size)
    mapCtx.lineTo(x - size, y + size)
    mapCtx.stroke()
  }
}

function drawMap(time = performance.now()) {
  if (!mapSize) return
  const colors = palette()
  mapCtx.clearRect(0, 0, mapSize, mapSize)

  if (state.net) drawHeat(colors)
  else {
    mapCtx.fillStyle = fade(colors.ink, 0.04)
    mapCtx.fillRect(0, 0, mapSize, mapSize)
  }

  mapCtx.strokeStyle = fade(colors.ink, 0.08)
  mapCtx.lineWidth = 1
  for (let i = 1; i < 4; i++) {
    const at = (i / 4) * mapSize
    mapCtx.beginPath()
    mapCtx.moveTo(at, 0)
    mapCtx.lineTo(at, mapSize)
    mapCtx.moveTo(0, at)
    mapCtx.lineTo(mapSize, at)
    mapCtx.stroke()
  }

  if (state.net) drawBoundary(colors)

  if (state.showRule) {
    mapCtx.save()
    mapCtx.setLineDash([6, 6])
    mapCtx.lineWidth = 2
    mapCtx.strokeStyle = colors.ink
    for (const edge of [RIPE_MIN, RIPE_MAX]) {
      mapCtx.beginPath()
      mapCtx.moveTo(edge * mapSize, 0)
      mapCtx.lineTo(edge * mapSize, mapSize)
      mapCtx.stroke()
    }
    mapCtx.restore()
    mapCtx.fillStyle = colors.ink
    mapCtx.font = `600 12px 'Hanken Grotesk', system-ui, sans-serif`
    mapCtx.textAlign = 'center'
    mapCtx.fillText('Only ripe fruit is labeled safe', mapSize / 2, 18)
  }

  for (const point of state.points) {
    const [x, y] = toCanvas(point.x, point.y)
    if (point.label === 1) drawSafe(x, y, colors)
    else drawAvoid(x, y, colors)
    if (state.flagged.has(point)) {
      mapCtx.beginPath()
      mapCtx.arc(x + 9, y - 9, 7, 0, Math.PI * 2)
      mapCtx.fillStyle = colors.bad
      mapCtx.fill()
      mapCtx.fillStyle = '#fff'
      mapCtx.font = `700 10px 'Hanken Grotesk', system-ui, sans-serif`
      mapCtx.textAlign = 'center'
      mapCtx.fillText('?', x + 9, y - 5.5)
    }
  }

  const hovered = state.points[state.hover]
  if (hovered && !state.training && !state.testing) {
    const [x, y] = toCanvas(hovered.x, hovered.y)
    mapCtx.save()
    mapCtx.setLineDash([3, 3])
    mapCtx.lineWidth = 2
    mapCtx.strokeStyle = colors.bad
    mapCtx.beginPath()
    mapCtx.arc(x, y, 13, 0, Math.PI * 2)
    mapCtx.stroke()
    mapCtx.restore()
  }

  if (state.test) {
    const pulse = 0.5 + 0.5 * Math.sin(time / 180)
    for (const [index, fruit] of state.test.fruits.entries()) {
      if (index >= state.test.shown) break
      const [x, y] = toCanvas(fruit.x, fruit.y)
      const right = state.test.guesses[index] === fruit.label
      const lit = state.highlight?.includes(index)
      mapCtx.beginPath()
      mapCtx.arc(x, y, lit ? 13 + pulse * 4 : right ? 10 : 12, 0, Math.PI * 2)
      mapCtx.lineWidth = right ? 2 : 3.5
      mapCtx.strokeStyle = right ? colors.ink : colors.bad
      mapCtx.stroke()
      mapCtx.fillStyle = right ? colors.ink : colors.bad
      mapCtx.font = `700 11px 'Hanken Grotesk', system-ui, sans-serif`
      mapCtx.textAlign = 'center'
      mapCtx.fillText(right ? '✓' : '✗', x, y + 4)
    }
  }

  if (state.cursor.visible) {
    const [x, y] = toCanvas(state.cursor.x, state.cursor.y)
    mapCtx.strokeStyle = colors.ink
    mapCtx.lineWidth = 1.5
    mapCtx.beginPath()
    mapCtx.moveTo(x - 12, y)
    mapCtx.lineTo(x + 12, y)
    mapCtx.moveTo(x, y - 12)
    mapCtx.lineTo(x, y + 12)
    mapCtx.stroke()
  }
}

let pulseFrame = 0
function pulse() {
  cancelAnimationFrame(pulseFrame)
  if (!state.highlight || still) return drawMap()
  const loop = (time) => {
    drawMap(time)
    if (state.highlight) pulseFrame = requestAnimationFrame(loop)
  }
  pulseFrame = requestAnimationFrame(loop)
}

// The nearest fruit within reach of (x, y), or -1.
function hitPoint(x, y) {
  const radius = HIT_PX / mapSize
  let best = -1
  let bestDistance = radius
  state.points.forEach((point, index) => {
    const distance = Math.hypot(point.x - x, point.y - y)
    if (distance < bestDistance) {
      best = index
      bestDistance = distance
    }
  })
  return best
}

// Saves the examples as they are now, so Undo can bring them back.
function remember() {
  state.undo.push({ points: [...state.points], added: state.flags.added, testedOriginal: state.flags.testedOriginal })
  if (state.undo.length > MAX_UNDO) state.undo.shift()
}

function undo() {
  if (state.training || state.testing || !state.undo.length) return
  const last = state.undo.pop()
  state.points = last.points
  state.flags.added = last.added
  state.flags.testedOriginal = last.testedOriginal
  state.hover = -1
  speak('Undid your last change.')
  dataChanged()
}

function removeAt(index) {
  if (state.training || state.testing || index < 0) return
  remember()
  const [point] = state.points.splice(index, 1)
  state.flagged.delete(point)
  if (state.mission === 3) state.flags.added = Math.max(0, state.flags.added - 1)
  const fruit = describeFruit(point)
  speak(`Removed a ${fruit.color}, ${fruit.ripeness} fruit labeled ${point.label ? 'Safe' : 'Avoid'}.`)
  state.hover = -1
  dataChanged()
}

function toggleAt(x, y) {
  if (state.training || state.testing) return
  const hit = hitPoint(x, y)
  if (hit >= 0) {
    removeAt(hit)
    return
  }
  if (state.brush === 'erase') {
    speak('There’s no fruit there to erase.')
    return
  }
  if (state.points.length >= MAX_POINTS) {
    announce(`You’ve hit the limit of ${MAX_POINTS} examples, so remove some first.`)
    return
  }
  remember()
  state.points.push({ x, y, label: state.brush })
  if (state.mission === 3) state.flags.added += 1
  const fruit = describeFruit({ x, y })
  speak(`Added a ${fruit.color}, ${fruit.ripeness} fruit labeled ${state.brush ? 'Safe' : 'Avoid'}.`)
  dataChanged()
}

let pressAt = null
els.map.addEventListener('pointerdown', (event) => { pressAt = event.button === 0 ? [event.offsetX, event.offsetY] : null })
els.map.addEventListener('pointerup', (event) => {
  if (event.button !== 0) return
  const moved = !pressAt || Math.hypot(event.offsetX - pressAt[0], event.offsetY - pressAt[1]) > 8
  pressAt = null
  if (moved) return
  state.cursor.visible = false
  toggleAt(...fromCanvas(event.offsetX, event.offsetY))
})

function setHover(index) {
  if (state.training || state.testing) index = -1
  els.map.classList.toggle('over-fruit', index >= 0)
  if (index === state.hover) return
  state.hover = index
  drawMap()
}
els.map.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return
  setHover(hitPoint(...fromCanvas(event.offsetX, event.offsetY)))
})
els.map.addEventListener('pointerleave', () => setHover(-1))
// Right-click a fruit to remove it, whatever tool is picked.
els.map.addEventListener('contextmenu', (event) => {
  const hit = hitPoint(...fromCanvas(event.offsetX, event.offsetY))
  if (hit < 0 || state.training || state.testing) return
  event.preventDefault()
  removeAt(hit)
})

els.map.addEventListener('focus', () => { if (!pressAt) { state.cursor.visible = true; drawMap() } })
els.map.addEventListener('blur', () => { state.cursor.visible = false; drawMap() })
els.map.addEventListener('keydown', (event) => {
  const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
  if (moves[event.key]) {
    event.preventDefault()
    const [dx, dy] = moves[event.key]
    state.cursor.x = Math.min(0.97, Math.max(0.03, state.cursor.x + dx * 0.04))
    state.cursor.y = Math.min(0.97, Math.max(0.03, state.cursor.y + dy * 0.04))
    state.cursor.visible = true
    const fruit = describeFruit(state.cursor)
    const hit = hitPoint(state.cursor.x, state.cursor.y)
    state.hover = state.training || state.testing ? -1 : hit
    speak(`Cursor on a ${fruit.color}, ${fruit.ripeness} fruit.${hit >= 0 ? ' There’s an example here: press Delete to remove it.' : ''}`)
    drawMap()
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    toggleAt(state.cursor.x, state.cursor.y)
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    const hit = hitPoint(state.cursor.x, state.cursor.y)
    if (hit >= 0) removeAt(hit)
    else speak('There’s no fruit under the cursor to remove.')
  }
})

document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return
  if (event.target.closest?.('input, textarea, [contenteditable]')) return
  if (!state.undo.length) return
  event.preventDefault()
  undo()
})
els.undo.addEventListener('click', undo)

for (const button of els.brush) {
  button.addEventListener('click', () => {
    state.brush = button.dataset.label === 'erase' ? 'erase' : Number(button.dataset.label)
    for (const other of els.brush) other.setAttribute('aria-checked', String(other === button))
    els.map.classList.toggle('is-erasing', state.brush === 'erase')
  })
}

els.load.addEventListener('click', () => {
  if (state.training || state.testing) return
  const extra = state.mission === 3 ? biasedData() : starterData()
  remember()
  state.points = extra.map((point) => ({ ...point }))
  if (state.mission === 3) {
    state.flags.added = 0
    state.flags.testedOriginal = false
  }
  dataChanged()
  announce(state.mission === 3 ? 'Loaded the orchard data again.' : 'Loaded 24 example fruits.')
})

els.clear.addEventListener('click', () => {
  if (state.training || state.testing || !state.points.length) return
  remember()
  state.points = []
  state.net = null
  state.lossHistory = []
  state.showRule = false
  if (state.mission === 3) state.flags.added = 0
  dataChanged()
  announce('Cleared all the examples. Press Undo to bring them back.')
})

els.hidden.addEventListener('change', () => {
  state.hidden = els.hidden.checked
  state.test = null
  state.highlight = null
  render()
  announce(state.hidden ? 'Hidden layer on. Train Tre again to use it.' : 'Hidden layer off. The model now uses a single neuron.')
})

let trainFrame = 0
function train() {
  if (state.testing) return
  const safe = countLabel(1)
  const avoid = countLabel(0)
  if (safe < MIN_EACH || avoid < MIN_EACH) {
    announce(`Tre needs examples of both kinds to learn the difference. Right now you have ${safe} Safe and ${avoid} Avoid, so add at least ${MIN_EACH} of each or press “Load examples.”`, true)
    return
  }

  cancelAnimationFrame(trainFrame)
  state.net = createNet(state.hidden ? HIDDEN_NEURONS : 0, Math.floor(Math.random() * 1e9))
  state.trainedKey = null
  state.lossHistory = []
  state.training = true
  state.test = null
  state.highlight = null
  state.flagged = new Set()
  els.results.hidden = true
  announce('Training… Tre is guessing every example, measuring its error, and adjusting its weights.')
  render()

  const finish = () => {
    state.training = false
    state.trainedKey = configKey()
    const right = Math.round(accuracy(state.net, state.points) * 100)
    announce(`Training finished after ${state.net.epochs} rounds, and Tre gets ${right}% of your examples right. Now send it on a test flight to see how it does with fruit it’s never seen.`)
    render()
  }

  const step = () => {
    const rounds = Math.min(30, 2 + Math.floor(state.net.epochs / 25))
    for (let i = 0; i < rounds; i++) {
      state.lossHistory.push(trainEpoch(state.net, state.points))
      if (state.net.loss < TARGET_LOSS || state.net.epochs >= MAX_EPOCHS) break
    }
    renderLive()
    if (state.net.loss < TARGET_LOSS || state.net.epochs >= MAX_EPOCHS) return finish()
    trainFrame = requestAnimationFrame(step)
  }

  if (still) {
    while (state.net.epochs < MAX_EPOCHS) {
      state.lossHistory.push(trainEpoch(state.net, state.points))
      if (state.net.loss < TARGET_LOSS) break
    }
    finish()
  } else {
    trainFrame = requestAnimationFrame(step)
  }
}
els.train.addEventListener('click', train)

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function testFlight() {
  if (!isTrained() || state.training || state.testing) return
  const fruits = makeTestSet(Math.floor(Math.random() * 1e9))
  const guesses = fruits.map((fruit) => (predict(state.net, fruit.x, fruit.y) >= 0.5 ? 1 : 0))
  const right = guesses.filter((guess, index) => guess === fruits[index].label).length
  state.test = { fruits, guesses, score: right / fruits.length, passed: right / fruits.length >= PASS_SCORE, shown: 0 }
  state.highlight = null
  state.flagged = new Set()
  state.testing = true
  els.results.hidden = true
  announce('Test flight in progress. Tre is visiting 20 fruits it’s never seen…')
  render()

  if (!still) {
    els.tre.hidden = false
    for (let i = 0; i < fruits.length; i++) {
      const [x, y] = toCanvas(fruits[i].x, fruits[i].y)
      els.tre.style.translate = `${x}px ${y}px`
      await wait(TEST_STEP_MS)
      state.test.shown = i + 1
      drawMap()
    }
    await wait(250)
    els.tre.hidden = true
  }
  state.test.shown = fruits.length
  state.testing = false
  state.showRule = true

  if (!state.hidden) state.flags.testedWithoutHidden = true
  if (state.mission === 3 && state.flags.added === 0) state.flags.testedOriginal = true
  const passedMission = state.test.passed && (state.mission !== 2 || state.hidden)
  if (passedMission) {
    state.flags.passed = true
    completeMission(state.mission)
  }

  showResults()
  render()
  announce(`Test flight done. Tre got ${right} out of 20 right. ${state.test.passed ? '' : 'The cards below explain each mistake.'}`)
}
els.test.addEventListener('click', testFlight)

const labelName = (label) => (label ? 'Safe' : 'Avoid')

function whatHappened(fruit) {
  const { ripeness } = describeFruit(fruit)
  if (fruit.label === 1) return { headline: 'Tre skipped good fruit', detail: 'It was ripe and safe, but Tre stayed away.' }
  if (ripeness === 'rotten') return { headline: 'Tre ate rotten fruit', detail: 'It had mold, but Tre thought it was safe.' }
  return { headline: 'Tre ate unripe fruit', detail: 'It was too sour, but Tre thought it was safe.' }
}

function explain(group) {
  const { cause, fruit, nearestLabel, mislabeled } = group
  const { ripeness, color } = describeFruit(fruit)
  const truth = labelName(fruit.label)
  if (cause === 'line') {
    return {
      why: 'Without a hidden layer, this model uses one neuron and a single straight boundary. Ripe fruit lies between unripe and rotten fruit, so separating that band requires more than one straight boundary.',
      fix: 'Turn on the hidden layer, then press Train Tre again.',
    }
  }
  if (cause === 'mislabel') {
    const count = mislabeled.length
    const wrong = labelName(mislabeled[0].label)
    const right = labelName(truthOf(mislabeled[0]))
    return {
      why: `${count === 1 ? 'One of your examples' : `${count} of your examples`} near here ${count === 1 ? 'is' : 'are'} labeled “${wrong},” but ${describeFruit(mislabeled[0]).ripeness} fruit should be “${right}.” Incorrect labels can lead the model to learn the wrong pattern.`,
      fix: 'Click the examples marked with a red ? on the map to remove them, then train again.',
    }
  }
  if (cause === 'gap') {
    const bias = state.mission === 3
      ? ' This is an example of bias caused by missing cases. The labels were correct, but this kind of fruit was not represented.'
      : ''
    const nearest = nearestLabel === null ? '' : ` The closest examples it had were labeled “${labelName(nearestLabel)}”, so it guessed that.`
    return {
      why: `Tre never saw a ${color}, ${ripeness} fruit during training.${nearest}${bias}`,
      fix: `Pick “${truth === 'Safe' ? 'Safe to eat' : 'Avoid'}” and add a few ${color}, ${ripeness} fruits to that part of the map, then train again.`,
    }
  }
  return {
    why: 'These fruits are close to the edge of what Tre learned, and its boundary (the dotted line) ended up on the wrong side of them.',
    fix: 'Add a few more examples near that edge, then train again.',
  }
}

function groupMistakes() {
  const groups = new Map()
  const { fruits, guesses } = state.test
  for (const [index, fruit] of fruits.entries()) {
    if (guesses[index] === fruit.label) continue
    const diagnosis = diagnose(state.net, state.points, fruit)
    const what = whatHappened(fruit)
    const { ripeness, color } = describeFruit(fruit)
    const key = diagnosis.cause === 'line' || diagnosis.cause === 'edge'
      ? `${diagnosis.cause}|${what.headline}`
      : `${diagnosis.cause}|${what.headline}|${color}|${ripeness}`
    if (!groups.has(key)) {
      groups.set(key, { ...diagnosis, mislabeled: [], fruit, what, indexes: [] })
    }
    const group = groups.get(key)
    group.indexes.push(index)
    if (diagnosis.cause === 'mislabel') {
      for (const point of diagnosis.points) {
        state.flagged.add(point)
        if (!group.mislabeled.includes(point)) group.mislabeled.push(point)
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.indexes.length - a.indexes.length)
}

function showResults() {
  const { fruits, guesses, score, passed } = state.test
  const right = Math.round(score * fruits.length)
  const skipped = fruits.filter((fruit, i) => fruit.label === 1 && guesses[i] === 0).length
  const ate = fruits.filter((fruit, i) => fruit.label === 0 && guesses[i] === 1).length
  const missionDone = passed && (state.mission !== 2 || state.hidden)

  els.results.hidden = false
  els.results.dataset.passed = String(missionDone)
  els.resultsScore.textContent = `${right}/${fruits.length}`
  els.resultsKicker.textContent = missionDone ? `Mission ${state.mission} complete` : 'Test flight'

  if (missionDone) {
    els.resultsTitle.textContent = right === fruits.length
      ? 'Perfect flight! Tre got all 20 right.'
      : `Passed! Tre got ${right} of 20 right.`
  } else if (passed) {
    els.resultsTitle.textContent = `Tre got ${right} of 20 right, but the mission isn’t done yet.`
  } else {
    els.resultsTitle.textContent = `Not yet. Tre got ${right} out of 20 right, but it needs 16 to pass.`
  }

  const parts = []
  if (skipped) parts.push(`skipped ${skipped} good fruit${skipped > 1 ? 's' : ''}`)
  if (ate) parts.push(`ate ${ate} bad one${ate > 1 ? 's' : ''}`)
  els.resultsSummary.textContent = parts.length
    ? `Tre ${parts.join(' and ')}. ${groupHint(missionDone)} The dashed lines on the map now show the real rule.`
    : 'No mistakes at all. The dashed lines on the map show the real rule, and Tre’s shading lines up with it.'

  els.mistakes.replaceChildren()
  for (const group of groupMistakes()) {
    const { why, fix } = explain(group)
    const { icon, color, ripeness } = describeFruit(group.fruit)
    const item = document.createElement('li')
    item.className = 'mistake'
    const count = group.indexes.length
    item.innerHTML = `
      <div class="mistake-head">
        <span class="mistake-icon" aria-hidden="true">${icon}</span>
        <div>
          <h3>${group.what.headline} <span class="mistake-count">× ${count}</span></h3>
          <p class="mistake-detail">${group.cause === 'line' || group.cause === 'edge' ? group.what.detail : `${capitalize(color)}, ${ripeness} fruit. ${group.what.detail}`}</p>
        </div>
      </div>
      <dl>
        <div><dt>Why</dt><dd></dd></div>
        <div><dt>How to fix it</dt><dd></dd></div>
      </dl>
      <button type="button" class="btn small ghost show-on-map">Show on map</button>`
    const [whyEl, fixEl] = item.querySelectorAll('dd')
    whyEl.textContent = why
    fixEl.textContent = fix
    item.querySelector('.show-on-map').addEventListener('click', () => {
      state.highlight = group.indexes
      for (const other of els.mistakes.querySelectorAll('.mistake')) other.classList.toggle('is-lit', other === item)
      els.map.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' })
      pulse()
    })
    els.mistakes.append(item)
  }

  els.resultsActions.replaceChildren()
  const progress = readLabProgress()
  if (missionDone && progress.completed.length === MISSION_COUNT) {
    const badge = document.createElement('p')
    badge.className = 'badge'
    badge.innerHTML = 'You finished all three missions and earned the <strong>Fly Lab badge</strong>!'
    els.resultsActions.append(badge)
  }
  if (missionDone && state.mission < MISSION_COUNT) {
    const next = document.createElement('button')
    next.type = 'button'
    next.className = 'btn primary'
    next.textContent = `Start mission ${state.mission + 1} →`
    next.addEventListener('click', () => {
      startMission(state.mission + 1)
      els.missions[state.mission - 1].scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
    })
    els.resultsActions.append(next)
  } else if (missionDone) {
    const back = document.createElement('a')
    back.className = 'btn primary'
    back.href = 'd.html'
    back.textContent = 'Back to the dashboard'
    els.resultsActions.append(back)
  }

  els.resultsTitle.focus({ preventScroll: true })
  els.results.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
}

function groupHint(missionDone) {
  if (missionDone) return 'Each mistake below says why it happened.'
  if (state.mission === 2 && state.test.passed && !state.hidden) return ''
  return 'Each card below says why Tre made that mistake and how to fix it.'
}

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1)

const SVG = 'http://www.w3.org/2000/svg'
function svg(tag, attributes, parent) {
  const element = document.createElementNS(SVG, tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value)
  parent.append(element)
  return element
}

function drawNet() {
  const root = els.net
  root.replaceChildren()
  const colors = palette()
  const H = state.hidden ? HIDDEN_NEURONS : 0
  const inputs = [{ x: 62, y: 70, name: 'Ripeness' }, { x: 62, y: 120, name: 'Color' }]
  const output = { x: 270, y: 95 }
  const hidden = Array.from({ length: H }, (_, j) => ({ x: 168, y: 20 + j * (150 / Math.max(H - 1, 1)) }))
  const p = state.net && state.net.hidden === H ? state.net.params : null

  const line = (a, b, weight) => {
    const strength = p ? Math.min(Math.abs(weight), 4) : 0.6
    svg('line', {
      x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      stroke: p ? (weight >= 0 ? colors.safe : colors.avoid) : colors.ink,
      'stroke-width': (0.6 + strength * 1.1).toFixed(2),
      'stroke-opacity': p ? (0.3 + strength / 6).toFixed(2) : 0.18,
      'stroke-linecap': 'round',
    }, root)
  }

  if (H) {
    for (const [j, node] of hidden.entries()) {
      inputs.forEach((input, k) => line(input, node, p ? p[2 * j + k] : 0))
      line(node, output, p ? p[3 * H + j] : 0)
    }
  } else {
    inputs.forEach((input, k) => line(input, output, p ? p[k] : 0))
  }

  const node = (at, radius) => svg('circle', { cx: at.x, cy: at.y, r: radius, fill: colors.paper, stroke: colors.ink, 'stroke-width': 1.5 }, root)
  for (const input of inputs) {
    node(input, 9)
    svg('text', { x: input.x - 16, y: input.y + 4, 'text-anchor': 'end', fill: colors.ink, 'font-size': 11, 'font-weight': 500 }, root).textContent = input.name
  }
  for (const h of hidden) node(h, 7)
  node(output, 11)
  svg('text', { x: output.x, y: output.y + 30, 'text-anchor': 'middle', fill: colors.ink, 'font-size': 11, 'font-weight': 500 }, root).textContent = 'Safe?'
  if (!H) {
    svg('text', { x: 168, y: 180, 'text-anchor': 'middle', fill: colors.ink, 'font-size': 10, opacity: 0.6 }, root).textContent = 'Without a hidden layer: one straight boundary'
  }
  root.setAttribute('aria-label', H
    ? `Tre's neural network: 2 inputs, a hidden layer of ${H} neurons, and 1 output.`
    : "Tre's neural network: 2 inputs connected straight to 1 output neuron.")
}

const lossCtx = els.lossChart.getContext('2d')
function drawLoss() {
  const width = els.lossChart.clientWidth
  const height = 64
  lossCtx.clearRect(0, 0, width, height)
  const colors = palette()
  lossCtx.strokeStyle = fade(colors.ink, 0.12)
  lossCtx.lineWidth = 1
  lossCtx.beginPath()
  lossCtx.moveTo(0, height - 0.5)
  lossCtx.lineTo(width, height - 0.5)
  lossCtx.stroke()
  const history = state.lossHistory
  if (history.length < 2) return
  const top = Math.max(0.75, history[0])
  lossCtx.strokeStyle = colors.safe
  lossCtx.lineWidth = 2
  lossCtx.lineJoin = 'round'
  lossCtx.beginPath()
  history.forEach((loss, index) => {
    const x = (index / (history.length - 1)) * width
    const y = 4 + (1 - Math.min(loss, top) / top) * (height - 8)
    if (index) lossCtx.lineTo(x, y)
    else lossCtx.moveTo(x, y)
  })
  lossCtx.stroke()
}

function renderLive() {
  els.statEpochs.textContent = state.net ? state.net.epochs : 0
  els.statLoss.textContent = state.net?.loss != null ? state.net.loss.toFixed(3) : '–'
  els.statAccuracy.textContent = state.net ? `${Math.round(accuracy(state.net, state.points) * 100)}%` : '–'
  drawMap()
  drawNet()
  drawLoss()
}

function render() {
  const mission = MISSIONS[state.mission]
  const progress = readLabProgress()

  for (const button of els.missions) {
    const number = Number(button.dataset.mission)
    const done = progress.completed.includes(number)
    button.setAttribute('aria-pressed', String(number === state.mission))
    button.classList.toggle('is-done', done)
    button.querySelector('.mission-state').textContent = done ? '✓ Complete' : number === state.mission ? 'In progress' : 'Not done'
  }

  els.kicker.textContent = mission.kicker
  els.title.closest('.brief').style.setProperty('--brief-c', mission.color)
  els.title.textContent = mission.title
  els.text.textContent = mission.text
  els.steps.replaceChildren(...mission.steps.map((step) => {
    const item = document.createElement('li')
    const done = step.done(state.flags)
    item.classList.toggle('done', done)
    item.innerHTML = `<span class="tick" aria-hidden="true">${done ? '✓' : ''}</span><span></span>`
    item.lastChild.textContent = step.text
    if (done) item.lastChild.append(Object.assign(document.createElement('span'), { className: 'sr-only', textContent: ' (done)' }))
    return item
  }))

  const locked = state.mission === 2 && !state.flags.testedWithoutHidden
  els.hidden.checked = state.hidden
  els.hidden.disabled = locked || state.training || state.testing
  els.hiddenNote.textContent = locked
    ? 'Locked until you’ve tested Tre without it.'
    : state.hidden
      ? 'Lets Tre bend its boundary into curves and bands.'
      : 'It’s off, so Tre is a single neuron and can only draw a straight line.'

  els.train.disabled = state.training || state.testing
  els.train.textContent = state.training ? 'Training…' : isTrained() ? 'Train again' : 'Train Tre'
  els.test.disabled = !isTrained() || state.training || state.testing
  els.load.disabled = els.clear.disabled = state.training || state.testing
  els.undo.disabled = !state.undo.length || state.training || state.testing
  if (state.net && !isTrained() && !state.training) {
    announce('You changed the examples or the network, so train Tre again to let it learn from the change.')
  }

  els.statExamples.textContent = `${state.points.length} (${countLabel(1)} safe · ${countLabel(0)} avoid)`
  renderLive()
}

function announce(message, isError = false) {
  els.trainNote.textContent = message
  els.trainNote.dataset.error = String(isError)
}

const mapLive = document.querySelector('#map-live')
function speak(message) {
  mapLive.textContent = message
}

for (const button of els.missions) {
  button.addEventListener('click', () => {
    if (state.training || state.testing) return
    startMission(Number(button.dataset.mission))
  })
}

new ResizeObserver(resize).observe(els.mapBox)
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { drawMap(); drawNet(); drawLoss() })

const fromHash = Number(location.hash.match(/^#mission-(\d)$/)?.[1])
startMission(MISSIONS[fromHash] ? fromHash : 1)
resize()

setupTour({
  id: 'lab',
  delay: 900,
  steps: [
    {
      title: 'Welcome to Fly Lab',
      text: 'You’ll train a real neural network, right in your browser, to help Tre the fruit fly tell safe fruit from bad fruit. This quick tour shows you the controls. It takes about a minute.',
    },
    {
      target: '.missions',
      title: 'Three missions',
      text: 'Each mission teaches one idea: <strong>training data</strong>, <strong>hidden layers</strong>, and <strong>bias</strong>. Do them in order. A mission is marked complete when Tre passes its test flight.',
    },
    {
      target: '.brief',
      title: 'Your checklist',
      text: 'This card explains the current mission and lists its steps. Each step gets a tick as you finish it.',
    },
    {
      target: '.brush',
      title: 'Pick a tool',
      text: 'Choose <strong>Safe to eat</strong> or <strong>Avoid</strong> to label the fruit you place next. Choose <strong>Erase</strong> to remove fruit one at a time.',
    },
    {
      target: '.map-box',
      title: 'The fruit map',
      text: 'Left to right goes from unripe to rotten. Bottom to top goes from green to red skin. <strong>Click</strong> to place a fruit. Hovering over a fruit outlines it in red, and clicking it (or right-clicking it) removes just that one.',
    },
    {
      target: '.tool-actions',
      title: 'Quick actions',
      text: '<strong>Load examples</strong> gives you a ready-made set. <strong>Undo</strong> reverses your last change (Ctrl+Z works too). <strong>Clear all</strong> wipes the map, and Undo can bring it back.',
    },
    {
      target: '.controls',
      title: 'Train, then test',
      text: 'Press <strong>Train Tre</strong> and watch the error line drop as it learns. Then run a <strong>Test flight</strong>: Tre visits 20 fruits it has never seen, and needs 16 right to pass. The hidden-layer switch changes how much the network can learn.',
    },
    {
      target: '.network',
      title: 'Inside Tre’s brain',
      text: 'This diagram shows the network’s connections. Blue ones push toward “safe” and orange ones toward “avoid.” They change as Tre trains.',
    },
    {
      title: 'You’re ready',
      text: 'Start with Mission 1 and place a few fruits of each kind. You can replay this tour any time from <strong>Tutorial</strong> in the top bar.',
    },
  ],
})
