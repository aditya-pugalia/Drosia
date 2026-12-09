// Reads the packed fly brain made by scripts/compress-brain.mjs (after gunzip)
// and builds the same point cloud three.js's OBJLoader made from the old OBJ:
// 1-pixel points with per-point colors, converted from sRGB to linear.
import { BufferAttribute, BufferGeometry, Color, Group, Points, PointsMaterial, SRGBColorSpace } from 'three'

export function decodeBrain(buffer) {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])
  if (magic !== 'DBRN' || bytes[4] !== 1) throw new Error('Unrecognized brain file. Rebuild it with scripts/compress-brain.mjs.')

  let offset = 8
  const count = view.getUint32(offset, true); offset += 4
  const min = []
  const step = []
  for (let a = 0; a < 3; a++) { min.push(view.getFloat32(offset, true)); offset += 4 }
  for (let a = 0; a < 3; a++) { step.push(view.getFloat32(offset, true)); offset += 4 }
  const runs = view.getUint32(offset, true); offset += 4

  // positions: undo the byte planes, the zigzag and the differences
  const positions = new Float32Array(count * 3)
  for (let a = 0; a < 3; a++) {
    const low = bytes.subarray(offset, offset + count); offset += count
    const high = bytes.subarray(offset, offset + count); offset += count
    let q = 0
    for (let i = 0; i < count; i++) {
      const zig = low[i] | (high[i] << 8)
      q = (q + ((zig >>> 1) ^ -(zig & 1))) & 0xffff
      positions[i * 3 + a] = min[a] + q * step[a]
    }
  }

  // colors: one per run of points, sRGB bytes -> linear, as OBJLoader does
  const colors = new Float32Array(count * 3)
  const color = new Color()
  const colorStart = offset + runs * 4
  let point = 0
  for (let r = 0; r < runs; r++) {
    const length = view.getUint32(offset + r * 4, true)
    const c = colorStart + r * 3
    color.setRGB(bytes[c] / 255, bytes[c + 1] / 255, bytes[c + 2] / 255, SRGBColorSpace)
    for (let k = 0; k < length; k++, point++) {
      colors[point * 3] = color.r
      colors[point * 3 + 1] = color.g
      colors[point * 3 + 2] = color.b
    }
  }
  if (point !== count) throw new Error('Brain file is damaged: color runs do not cover every point.')

  return { count, positions, colors }
}

export function buildBrain({ positions, colors }) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  const points = new Points(geometry, new PointsMaterial({ size: 1, sizeAttenuation: false, vertexColors: true }))
  const group = new Group()
  group.add(points)
  return group
}

// gzip bytes -> ArrayBuffer, using the browser's built-in decompressor
export async function gunzip(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}
