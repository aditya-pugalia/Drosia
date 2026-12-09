import assert from 'node:assert/strict'
import test from 'node:test'
import {
  HIDDEN_NEURONS,
  PASS_SCORE,
  accuracy,
  biasedData,
  createNet,
  diagnose,
  makeTestSet,
  starterData,
  trainFully,
  truthOf,
} from './lab-model.js'

const SEEDS = Array.from({ length: 12 }, (_, index) => index * 97 + 3)
const passRate = (dataFactory, hidden) => {
  let passes = 0
  for (const seed of SEEDS) {
    const net = trainFully(createNet(hidden, seed), dataFactory())
    if (accuracy(net, makeTestSet(seed + 1)) >= PASS_SCORE) passes += 1
  }
  return passes / SEEDS.length
}

test('test flights are fair: balanced, correctly labeled, and away from the rule edges', () => {
  const fruits = makeTestSet(42)
  assert.equal(fruits.length, 20)
  assert.equal(fruits.filter((fruit) => fruit.label === 1).length, 10)
  for (const fruit of fruits) {
    assert.equal(fruit.label, truthOf(fruit))
    assert.ok(Math.abs(fruit.x - 0.3) > 0.04 && Math.abs(fruit.x - 0.7) > 0.04)
  }
})

test('preset data is labeled by the real rule', () => {
  for (const point of [...starterData(), ...biasedData()]) assert.equal(point.label, truthOf(point))
})

test('mission 1: the starter data with a hidden layer passes', () => {
  assert.ok(passRate(starterData, HIDDEN_NEURONS) >= 0.9)
})

test('mission 2: a single neuron can never pass, because ripe fruit needs two boundaries', () => {
  assert.equal(passRate(starterData, 0), 0)
})

test('mission 3: the biased data fails even with a hidden layer', () => {
  assert.ok(passRate(biasedData, HIDDEN_NEURONS) <= 0.1)
})

test('mission 3: filling the gaps in the biased data fixes it', () => {
  const fixed = [
    ...biasedData(),
    { x: 0.45, y: 0.15, label: 1 }, { x: 0.55, y: 0.3, label: 1 }, { x: 0.5, y: 0.45, label: 1 },
    { x: 0.12, y: 0.8, label: 0 }, { x: 0.88, y: 0.8, label: 0 }, { x: 0.15, y: 0.55, label: 0 }, { x: 0.85, y: 0.55, label: 0 },
  ]
  assert.ok(passRate(() => fixed, HIDDEN_NEURONS) >= 0.8)
})

test('mistakes are explained by their real cause', () => {
  const single = createNet(0, 1)
  assert.equal(diagnose(single, starterData(), { x: 0.5, y: 0.5 }).cause, 'line')

  const net = createNet(HIDDEN_NEURONS, 1)
  const gap = diagnose(net, biasedData(), { x: 0.5, y: 0.15, label: 1 })
  assert.equal(gap.cause, 'gap')

  const wrongLabel = diagnose(net, [{ x: 0.9, y: 0.5, label: 1 }], { x: 0.88, y: 0.45, label: 0 })
  assert.equal(wrongLabel.cause, 'mislabel')
  assert.equal(wrongLabel.points.length, 1)
})
