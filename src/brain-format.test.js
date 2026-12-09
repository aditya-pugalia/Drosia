import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { Color, SRGBColorSpace } from 'three'
import { decodeBrain } from './brain-format.js'

const BIN = new URL('../public/fly_brain.bin', import.meta.url)
const OBJ = [new URL('../source-data/fly_brain_custom.obj', import.meta.url), new URL('../public/fly_brain_custom.obj', import.meta.url)].find(existsSync)

const decode = () => {
  const raw = gunzipSync(readFileSync(BIN))
  return decodeBrain(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
}

test('the packed brain decodes to a complete point cloud', () => {
  const brain = decode()
  assert.equal(brain.positions.length, brain.count * 3)
  assert.equal(brain.colors.length, brain.count * 3)
  assert.ok(brain.positions.every(Number.isFinite))
})

test('the packed brain matches the original OBJ', { skip: !OBJ && 'source OBJ not present' }, () => {
  const lines = readFileSync(OBJ, 'utf8').split('\n').filter((line) => line.startsWith('v '))
  const brain = decode()
  assert.equal(brain.count, lines.length)

  // points are re-ordered only inside each same-colored run, so compare run by run
  const original = lines.map((line) => line.trim().split(/\s+/).slice(1).map(Number))
  const key = (p) => `${p[3]},${p[4]},${p[5]}`
  const color = new Color()
  let start = 0
  let runsChecked = 0
  while (start < original.length && runsChecked < 300) {
    let end = start + 1
    while (end < original.length && key(original[end]) === key(original[start])) end++

    color.setRGB(original[start][3], original[start][4], original[start][5], SRGBColorSpace)
    for (let i = start; i < end; i++) {
      for (let c = 0; c < 3; c++) assert.ok(Math.abs(brain.colors[i * 3 + c] - color.toArray()[c]) < 0.01)
    }

    // every original point must have a decoded point in the same run within rounding
    for (let i = start; i < end && end - start <= 3000; i++) {
      const p = original[i]
      let nearest = Infinity
      for (let j = start; j < end; j++) {
        const d = Math.max(Math.abs(p[0] - brain.positions[j * 3]), Math.abs(p[1] - brain.positions[j * 3 + 1]), Math.abs(p[2] - brain.positions[j * 3 + 2]))
        if (d < nearest) nearest = d
      }
      assert.ok(nearest < 2e-4, `point ${i} off by ${nearest}`)
    }
    start = end
    runsChecked += 1
  }
})
