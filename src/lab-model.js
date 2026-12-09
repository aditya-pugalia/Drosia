// Fly Lab's brain: a tiny neural network that runs entirely in the browser.
//
// Two inputs (ripeness, skin color) -> an optional hidden layer of tanh neurons
// -> one sigmoid output, "how sure Tre is that this fruit is safe".
// Trained with full-batch gradient descent (Adam) on binary cross-entropy.
// No AI service and no network calls: everything here is plain math.

// The hidden rule Tre has to discover: fruit is safe only when it is ripe,
// whatever its color. Unripe fruit is too sour; rotten fruit grows mold.
export const RIPE_MIN = 0.3
export const RIPE_MAX = 0.7
export const HIDDEN_NEURONS = 6
export const PASS_SCORE = 0.8

export const isSafe = (x) => x >= RIPE_MIN && x <= RIPE_MAX
export const truthOf = (point) => (isSafe(point.x) ? 1 : 0)

// small seeded generator, so a preset dataset is the same on every visit
export function random(seed) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}
const between = (next, low, high) => low + next() * (high - low)
const spread = (next, index, count, low, high) => low + ((index + next()) / count) * (high - low)

// ---------- datasets ----------

// A balanced set: ripe, unripe and rotten fruit in every color.
export function starterData() {
  const next = random(7)
  const points = []
  for (let i = 0; i < 8; i++) points.push({ x: between(next, 0.36, 0.64), y: spread(next, i, 8, 0.05, 0.95), label: 1 })
  for (let i = 0; i < 8; i++) points.push({ x: between(next, 0.03, 0.24), y: spread(next, i, 8, 0.05, 0.95), label: 0 })
  for (let i = 0; i < 8; i++) points.push({ x: between(next, 0.76, 0.97), y: spread(next, i, 8, 0.05, 0.95), label: 0 })
  return points
}

// Every label is correct, but the data is lopsided: all the ripe fruit is red
// and all the bad fruit is green, so "red means safe" fits it perfectly.
export function biasedData() {
  const next = random(11)
  const points = []
  for (let i = 0; i < 9; i++) points.push({ x: between(next, 0.36, 0.64), y: spread(next, i, 9, 0.7, 0.95), label: 1 })
  for (let i = 0; i < 5; i++) points.push({ x: between(next, 0.03, 0.24), y: spread(next, i, 5, 0.05, 0.3), label: 0 })
  for (let i = 0; i < 5; i++) points.push({ x: between(next, 0.76, 0.97), y: spread(next, i, 5, 0.05, 0.3), label: 0 })
  return points
}

// Twenty new fruits Tre has never seen: five of each kind
// (green ripe, red ripe, green bad, red bad), half the bad ones unripe and
// half rotten. Nothing sits right on the rule's edge, so every one is fair.
// A single straight line can get at most 15 of these right (75%).
export function makeTestSet(seed) {
  const next = random(seed)
  const green = () => between(next, 0.05, 0.42)
  const red = () => between(next, 0.58, 0.95)
  const ripe = () => between(next, 0.36, 0.64)
  const bad = (index) => (index % 2 ? between(next, 0.76, 0.97) : between(next, 0.03, 0.24))

  const points = []
  for (let i = 0; i < 5; i++) points.push({ x: ripe(), y: green() })
  for (let i = 0; i < 5; i++) points.push({ x: ripe(), y: red() })
  for (let i = 0; i < 5; i++) points.push({ x: bad(i), y: green() })
  for (let i = 0; i < 5; i++) points.push({ x: bad(i + 1), y: red() })

  for (let i = points.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[points[i], points[j]] = [points[j], points[i]]
  }
  return points.map((point) => ({ ...point, label: truthOf(point) }))
}

// ---------- the network ----------
// Parameters live in one flat array.
// With a hidden layer of H neurons: [W1 (2H) | b1 (H) | W2 (H) | b2 (1)]
// Without one (a single neuron):      [wRipeness, wColor, bias]

const sigmoid = (z) => 1 / (1 + Math.exp(-z))

export function createNet(hidden, seed = Date.now()) {
  const next = random(seed)
  const size = hidden ? hidden * 4 + 1 : 3
  const params = new Float64Array(size)
  for (let i = 0; i < size; i++) params[i] = (next() * 2 - 1) * (hidden ? 1.5 : 0.5)
  return {
    hidden,
    params,
    m: new Float64Array(size),
    v: new Float64Array(size),
    step: 0,
    epochs: 0,
    loss: null,
  }
}

// inputs are centred on 0, so -1..1 instead of 0..1
export function predict(net, x, y, activations) {
  const ix = x * 2 - 1
  const iy = y * 2 - 1
  const p = net.params
  const H = net.hidden
  if (!H) return sigmoid(p[0] * ix + p[1] * iy + p[2])

  let z = p[4 * H]
  for (let j = 0; j < H; j++) {
    const a = Math.tanh(p[2 * j] * ix + p[2 * j + 1] * iy + p[2 * H + j])
    if (activations) activations[j] = a
    z += p[3 * H + j] * a
  }
  return sigmoid(z)
}

// One pass over every example: guess, measure the error, nudge each weight.
// Returns the average error (loss) before the nudge.
export function trainEpoch(net, points, learningRate = 0.05) {
  const p = net.params
  const H = net.hidden
  const gradient = new Float64Array(p.length)
  const activations = new Float64Array(H)
  let loss = 0

  for (const point of points) {
    const out = predict(net, point.x, point.y, activations)
    const target = point.label
    const clipped = Math.min(Math.max(out, 1e-7), 1 - 1e-7)
    loss -= target * Math.log(clipped) + (1 - target) * Math.log(1 - clipped)

    const dz = out - target
    const ix = point.x * 2 - 1
    const iy = point.y * 2 - 1
    if (!H) {
      gradient[0] += dz * ix
      gradient[1] += dz * iy
      gradient[2] += dz
      continue
    }
    gradient[4 * H] += dz
    for (let j = 0; j < H; j++) {
      const a = activations[j]
      gradient[3 * H + j] += dz * a
      const dPre = dz * p[3 * H + j] * (1 - a * a)
      gradient[2 * j] += dPre * ix
      gradient[2 * j + 1] += dPre * iy
      gradient[2 * H + j] += dPre
    }
  }

  const n = points.length
  net.step += 1
  const fix1 = 1 - 0.9 ** net.step
  const fix2 = 1 - 0.999 ** net.step
  for (let i = 0; i < p.length; i++) {
    const g = gradient[i] / n
    net.m[i] = 0.9 * net.m[i] + 0.1 * g
    net.v[i] = 0.999 * net.v[i] + 0.001 * g * g
    p[i] -= (learningRate * (net.m[i] / fix1)) / (Math.sqrt(net.v[i] / fix2) + 1e-8)
  }

  net.epochs += 1
  net.loss = loss / n
  return net.loss
}

export function accuracy(net, points) {
  if (!points.length) return 0
  const right = points.filter((point) => (predict(net, point.x, point.y) >= 0.5 ? 1 : 0) === point.label).length
  return right / points.length
}

// Trains until the error is tiny or the round limit is reached.
export function trainFully(net, points, { maxEpochs = 1500, targetLoss = 0.02 } = {}) {
  while (net.epochs < maxEpochs) {
    if (trainEpoch(net, points) < targetLoss) break
  }
  return net
}

// ---------- explaining mistakes ----------

export function describeFruit({ x, y }) {
  const ripeness = x < RIPE_MIN ? 'unripe' : x > RIPE_MAX ? 'rotten' : 'ripe'
  const color = y < 0.4 ? 'green' : y > 0.6 ? 'red' : 'yellow'
  const icon = color === 'green' ? '🍏' : color === 'red' ? '🍎' : '🍋'
  return { ripeness, color, icon }
}

const NEAR = 0.15

// Why did Tre get this test fruit wrong? Checked in order of how clearly we
// can tell: the network's shape, wrong labels, missing data, then the edge.
export function diagnose(net, points, fruit) {
  if (!net.hidden) return { cause: 'line' }

  const distance = (point) => Math.hypot(point.x - fruit.x, point.y - fruit.y)
  const near = points.filter((point) => distance(point) < NEAR)
  const mislabeled = near.filter((point) => point.label !== truthOf(point))
  if (mislabeled.length) return { cause: 'mislabel', points: mislabeled }

  if (!near.length) {
    const nearest = points.reduce((best, point) => (distance(point) < distance(best) ? point : best), points[0])
    return { cause: 'gap', nearestLabel: nearest?.label ?? null }
  }
  return { cause: 'edge' }
}
