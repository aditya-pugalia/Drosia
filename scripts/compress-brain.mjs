// Packs the fly brain point cloud (an OBJ of colored vertices) into a small
// binary file the home page can download quickly.
//
//   node scripts/compress-brain.mjs [input.obj] [output.bin] [bits]
//   default: public/fly_brain_custom.obj -> public/fly_brain.bin, 13 bits
//
// Format, before the whole file is gzipped (all little-endian):
//   'DBRN'  u8 version  u8[3] padding
//   u32 pointCount
//   f32[3] min xyz, f32[3] step xyz   (position = min + q * step)
//   u32 runCount                      (stretches of points sharing one color)
//   for x, y, z: u8[pointCount] low bytes, u8[pointCount] high bytes
//       of zigzag(q[i] - q[i-1]) as 16-bit: neighbours are close, so the
//       differences are small and squeeze down well
//   u32[runCount] run lengths, u8[runCount * 3] run colors (sRGB 0-255)
//
// Positions are quantized to `bits` per axis (13 by default: about a tenth of
// a pixel on a high-DPI screen when the brain fills it), so nothing visible is
// lost, while the noise in the last digits stops costing download size. Within each neuron (a run of one
// color) the points are re-ordered along a Z-order curve, so each point sits
// next to its neighbours in space: the drawing is identical, the file smaller.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const input = process.argv[2] ?? 'public/fly_brain_custom.obj'
const output = process.argv[3] ?? 'public/fly_brain.bin'
const BITS = Number(process.argv[4] ?? 13)
if (!(BITS >= 8 && BITS <= 16)) throw new Error('bits must be between 8 and 16')
const LEVELS = 2 ** BITS - 1

const text = readFileSync(input, 'utf8')
const xyz = []
const rgb = []
for (const line of text.split('\n')) {
  if (!line.startsWith('v ')) continue
  const parts = line.trim().split(/\s+/)
  xyz.push(+parts[1], +parts[2], +parts[3])
  rgb.push(parts.length >= 7 ? [+parts[4], +parts[5], +parts[6]] : [1, 1, 1])
}
const count = rgb.length
if (!count) throw new Error(`No vertices found in ${input}`)

// ---- positions: quantize, delta, zigzag, split into byte planes
const min = [Infinity, Infinity, Infinity]
const max = [-Infinity, -Infinity, -Infinity]
for (let i = 0; i < count; i++) {
  for (let a = 0; a < 3; a++) {
    min[a] = Math.min(min[a], xyz[i * 3 + a])
    max[a] = Math.max(max[a], xyz[i * 3 + a])
  }
}
const step = min.map((low, a) => (max[a] - low) / LEVELS || 1)
const quantize = (i, a) => Math.round((xyz[i * 3 + a] - min[a]) / step[a])

// ---- order: Z-order curve inside each run of same-colored points
const spread = (v) => {                      // 16 bits -> every third bit of 48 (as BigInt)
  let r = 0n
  for (let b = 0n; b < 16n; b++) if ((v >> Number(b)) & 1) r |= 1n << (b * 3n)
  return r
}
const sameColor = (i, j) => rgb[i][0] === rgb[j][0] && rgb[i][1] === rgb[j][1] && rgb[i][2] === rgb[j][2]
const order = []
for (let start = 0; start < count;) {
  let end = start + 1
  while (end < count && sameColor(end, start)) end++
  const run = []
  for (let i = start; i < end; i++) {
    run.push({ i, key: spread(quantize(i, 0)) | (spread(quantize(i, 1)) << 1n) | (spread(quantize(i, 2)) << 2n) })
  }
  run.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  for (const item of run) order.push(item.i)
  start = end
}

const planes = []
let worstError = 0
for (let a = 0; a < 3; a++) {
  const low = new Uint8Array(count)
  const high = new Uint8Array(count)
  let previous = 0
  for (let n = 0; n < count; n++) {
    const i = order[n]
    const q = quantize(i, a)
    worstError = Math.max(worstError, Math.abs(min[a] + q * step[a] - xyz[i * 3 + a]))
    let delta = (q - previous) & 0xffff          // wraps, so it always fits
    if (delta >= 0x8000) delta -= 0x10000          // back to signed
    const zig = ((delta << 1) ^ (delta >> 31)) & 0xffff
    low[n] = zig & 0xff
    high[n] = zig >> 8
    previous = q
  }
  planes.push(low, high)
}

// ---- colors: runs of identical color
const runLengths = []
const runColors = []
const byte = (value) => Math.max(0, Math.min(255, Math.round(value * 255)))
for (let i = 0; i < count; i++) {
  const color = rgb[i].map(byte)
  const last = runColors.length - 3
  if (runLengths.length && runColors[last] === color[0] && runColors[last + 1] === color[1] && runColors[last + 2] === color[2]) {
    runLengths[runLengths.length - 1] += 1
  } else {
    runLengths.push(1)
    runColors.push(...color)
  }
}

// ---- write
const runs = runLengths.length
const headerBytes = 4 + 4 + 4 + 24 + 4
const size = headerBytes + count * 6 + runs * 4 + runs * 3
const buffer = new ArrayBuffer(size)
const view = new DataView(buffer)
const bytes = new Uint8Array(buffer)
let offset = 0
bytes.set([0x44, 0x42, 0x52, 0x4e, 1, 0, 0, 0], 0)            // 'DBRN', version 1
offset = 8
view.setUint32(offset, count, true); offset += 4
for (const value of [...min, ...step]) { view.setFloat32(offset, value, true); offset += 4 }
view.setUint32(offset, runs, true); offset += 4
for (const plane of planes) { bytes.set(plane, offset); offset += count }
for (const length of runLengths) { view.setUint32(offset, length, true); offset += 4 }
bytes.set(runColors, offset)

const packed = gzipSync(bytes, { level: 9 })
writeFileSync(output, packed)

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`
console.log(`${count.toLocaleString()} points, ${runs.toLocaleString()} color runs`)
console.log(`${BITS} bits per axis, largest position error: ${worstError.toExponential(2)} (the OBJ itself is rounded to 1e-4)`)
console.log(`${input}: ${mb(Buffer.byteLength(text))}  ->  ${output}: ${mb(packed.length)}`)
