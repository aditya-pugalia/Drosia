// Draws badges as SVG: hexagon medals with ribbons for modules, rosettes with icons for achievements.
// Colors come from CSS variables, so badges follow the light and dark themes.

// 24×24 stroke icons.
const ICONS = {
  'first-lesson': 'M4 5.5c2.7-1.6 5.3-1.6 8 0V19c-2.7-1.6-5.3-1.6-8 0zM12 5.5c2.7-1.6 5.3-1.6 8 0V19c-2.7-1.6-5.3-1.6-8 0z',
  'ten-lessons': 'M5 4.5h4v15H5zM10 4.5h4v15h-4zM15.2 5.3l3.8-1 3.6 14.4-3.8 1z',
  'all-lessons': 'M7 3.5h10v17l-5-3.5-5 3.5zM9.5 10l2 2 3.5-3.5',
  'first-quiz': 'M5 12.5l4.5 4.5L19 7.5',
  'perfect-quiz': 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z',
  'all-quizzes': 'M2.5 9.5L12 5l9.5 4.5L12 14zM6.5 11.5v4c3.5 2.5 7.5 2.5 11 0v-4M21.5 9.5v5',
  'level-3': 'M6 13l6-6 6 6M6 19l6-6 6 6',
  'lab-first': 'M9.5 3.5h5M10.5 3.5v5.5L5.5 18a1.5 1.5 0 0 0 1.3 2.5h10.4a1.5 1.5 0 0 0 1.3-2.5l-5-9V3.5M7.6 15h8.8',
  'lab-all': 'M8 4.5h8v5a4 4 0 0 1-8 0zM8 6.5H5.5A2.5 2.5 0 0 0 8 10M16 6.5h2.5A2.5 2.5 0 0 1 16 10M12 13.5v3M9 19.5h6M10.5 16.5h3v3h-3z',
}
const LOCK = 'M8.5 11V8.5a3.5 3.5 0 0 1 7 0V11M7 11h10v8.5H7z'

const CENTER = 50
const MEDAL_Y = 46

function points(count, radius, offset = 0, inner = radius) {
  return Array.from({ length: count * 2 }, (_, index) => {
    const r = index % 2 ? inner : radius
    const angle = offset + (index * Math.PI) / count
    return `${(CENTER + r * Math.cos(angle)).toFixed(2)},${(MEDAL_Y + r * Math.sin(angle)).toFixed(2)}`
  }).join(' ')
}

const hexagon = (radius) => points(3, radius, -Math.PI / 2)
const rosette = (outer, inner) => points(16, outer, -Math.PI / 2, inner)

// Module badges are hexagons. Achievements have a scalloped rosette edge around a round face.
function shape(item, radius, attributes) {
  if (item.kind === 'badge') return `<polygon points="${hexagon(radius)}" ${attributes}/>`
  if (radius < 40) return `<circle cx="${CENTER}" cy="${MEDAL_Y}" r="${radius}" ${attributes}/>`
  return `<polygon points="${rosette(radius, radius - 4.5)}" ${attributes}/>`
}

const mix = (color, amount, other) => `color-mix(in srgb, ${color} ${amount}%, ${other})`

function ribbons(fill) {
  return `<g style="fill:${fill}">
    <path d="M34 66 L24 106 L33 99 L40 107 L46 72z"/>
    <path d="M66 66 L76 106 L67 99 L60 107 L54 72z"/>
  </g>`
}

function glyph(item, stroke, opacity = 1) {
  if (item.kind === 'badge') {
    return `<text x="${CENTER}" y="${MEDAL_Y + 9}" text-anchor="middle" opacity="${opacity}"
      style="fill:${stroke};font:700 26px var(--font-mono, ui-monospace, monospace);letter-spacing:-1px">${item.mark}</text>`
  }
  return `<g transform="translate(32 28) scale(1.5)" opacity="${opacity}" fill="none"
    style="stroke:${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="${ICONS[item.id] ?? ICONS['first-quiz']}"/>
  </g>`
}

let nextId = 0

export function badgeSvg(item) {
  const id = `ach${++nextId}`
  const c = item.color
  const open = `<svg class="ach-art" viewBox="0 0 100 112" aria-hidden="true" focusable="false">`

  if (!item.earned) {
    const share = item.target ? item.current / item.target : 0
    const ring = 2 * Math.PI * 46
    return `${open}
      ${item.kind === 'badge' ? ribbons('var(--line)') : ''}
      ${shape(item, 42, 'style="fill:var(--surface, transparent);stroke:var(--line-strong, currentColor)" stroke-width="2" stroke-dasharray="5 4"')}
      ${share > 0 ? `<circle cx="${CENTER}" cy="${MEDAL_Y}" r="46" fill="none" style="stroke:${c}" stroke-width="3"
        stroke-linecap="round" stroke-dasharray="${(ring * share).toFixed(1)} ${ring.toFixed(1)}"
        transform="rotate(-90 ${CENTER} ${MEDAL_Y})" opacity="0.85"/>` : ''}
      ${glyph(item, 'var(--muted, currentColor)', 0.55)}
      <g transform="translate(64 60)">
        <circle cx="10" cy="10" r="10" style="fill:var(--bg, #fff);stroke:var(--line-strong, currentColor)" stroke-width="1.5"/>
        <g transform="translate(1 0.5) scale(0.75)" fill="none" style="stroke:var(--muted, currentColor)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="${LOCK}"/>
        </g>
      </g>
    </svg>`
  }

  return `${open}
    <defs>
      <linearGradient id="${id}-rim" x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" style="stop-color:${mix(c, 70, 'white')}"/>
        <stop offset="0.55" style="stop-color:${c}"/>
        <stop offset="1" style="stop-color:${mix(c, 70, 'black')}"/>
      </linearGradient>
      <linearGradient id="${id}-face" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" style="stop-color:${mix(c, 12, 'white')}"/>
        <stop offset="1" style="stop-color:${mix(c, 38, 'white')}"/>
      </linearGradient>
      <clipPath id="${id}-clip">${shape(item, 42, '')}</clipPath>
    </defs>
    ${item.kind === 'badge' ? ribbons(mix(c, 78, 'black')) : ''}
    ${shape(item, 42, `fill="url(#${id}-rim)"`)}
    ${shape(item, item.kind === 'badge' ? 34 : 31, `fill="url(#${id}-face)" stroke="white" stroke-opacity="0.7" stroke-width="1.5"`)}
    ${glyph(item, mix(c, 55, 'black'))}
    <g clip-path="url(#${id}-clip)">
      <path d="M0 0 H100 V34 Q50 52 0 34z" fill="white" opacity="0.18"/>
      <g transform="rotate(20 50 46)"><rect class="ach-glint" x="-40" y="-20" width="16" height="150" fill="white" opacity="0.45"/></g>
    </g>
  </svg>`
}
