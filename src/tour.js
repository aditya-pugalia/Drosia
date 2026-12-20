// A small guided tour: highlights one part of the page at a time and explains it.
// Usage: createTour({ id, steps }) then tour.start(). Each step is
// { target?: selector, title, text, before?: () => void }.
import './tour.css'

const SEEN_PREFIX = 'drosia.tour.'
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

export function hasSeenTour(id) {
  try { return localStorage.getItem(SEEN_PREFIX + id) === 'done' } catch { return true }
}

function markSeen(id) {
  try { localStorage.setItem(SEEN_PREFIX + id, 'done') } catch { /* storage off */ }
}

export function createTour({ id, steps }) {
  let index = 0
  let open = false
  let returnFocus = null
  let frame = 0

  const shade = document.createElement('div')
  shade.className = 'tour-shade'
  shade.hidden = true

  const spot = document.createElement('div')
  spot.className = 'tour-spot'
  spot.hidden = true

  const card = document.createElement('div')
  card.className = 'tour-card'
  card.hidden = true
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-modal', 'false')
  card.setAttribute('aria-labelledby', `tour-${id}-title`)
  card.innerHTML = `
    <p class="tour-count" aria-hidden="true"></p>
    <h2 class="tour-title" id="tour-${id}-title" tabindex="-1"></h2>
    <p class="tour-text"></p>
    <div class="tour-dots" aria-hidden="true"></div>
    <div class="tour-actions">
      <button type="button" class="tour-skip">Skip tutorial</button>
      <span class="tour-nav">
        <button type="button" class="btn small tour-back">Back</button>
        <button type="button" class="btn small primary tour-next">Next</button>
      </span>
    </div>`
  document.body.append(shade, spot, card)

  const $ = (selector) => card.querySelector(selector)
  const parts = {
    count: $('.tour-count'),
    title: $('.tour-title'),
    text: $('.tour-text'),
    dots: $('.tour-dots'),
    back: $('.tour-back'),
    next: $('.tour-next'),
    skip: $('.tour-skip'),
  }

  const targetOf = (step) => {
    if (!step.target) return null
    const element = document.querySelector(step.target)
    if (!element) return null
    const box = element.getBoundingClientRect()
    return box.width || box.height ? element : null
  }

  function place() {
    if (!open) return
    const target = targetOf(steps[index])
    const gap = 14
    const margin = 12
    const vw = document.documentElement.clientWidth
    const vh = window.innerHeight

    if (!target) {
      spot.hidden = true
      shade.hidden = false
      card.dataset.centered = 'true'
      card.style.left = card.style.top = ''
      return
    }

    shade.hidden = true
    spot.hidden = false
    card.dataset.centered = 'false'
    const box = target.getBoundingClientRect()
    const pad = 8
    spot.style.left = `${box.left - pad}px`
    spot.style.top = `${box.top - pad}px`
    spot.style.width = `${box.width + pad * 2}px`
    spot.style.height = `${box.height + pad * 2}px`

    const cw = card.offsetWidth
    const ch = card.offsetHeight
    const below = box.bottom + pad + gap
    const above = box.top - pad - gap - ch
    const right = box.right + pad + gap
    const left = box.left - pad - gap - cw
    let x
    let y
    if (below + ch <= vh - margin) {
      y = below
      x = box.left + box.width / 2 - cw / 2
    } else if (above >= margin) {
      y = above
      x = box.left + box.width / 2 - cw / 2
    } else if (right + cw <= vw - margin) {
      x = right
      y = box.top + box.height / 2 - ch / 2
    } else if (left >= margin) {
      x = left
      y = box.top + box.height / 2 - ch / 2
    } else {
      // The target fills the screen: sit the card at the bottom, over it.
      x = vw / 2 - cw / 2
      y = vh - ch - margin
    }
    card.style.left = `${Math.round(Math.min(Math.max(x, margin), vw - cw - margin))}px`
    card.style.top = `${Math.round(Math.min(Math.max(y, margin), vh - ch - margin))}px`
  }

  const queuePlace = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(place)
  }

  function show(next) {
    index = Math.min(Math.max(next, 0), steps.length - 1)
    const step = steps[index]
    step.before?.()
    const last = index === steps.length - 1

    parts.count.textContent = `${index + 1} of ${steps.length}`
    parts.title.textContent = step.title
    parts.text.innerHTML = step.text
    parts.back.hidden = index === 0
    parts.next.textContent = last ? 'Finish' : 'Next'
    parts.skip.hidden = last
    parts.dots.replaceChildren(...steps.map((_, i) => {
      const dot = document.createElement('span')
      if (i === index) dot.className = 'on'
      return dot
    }))

    const target = targetOf(step)
    if (target) {
      const box = target.getBoundingClientRect()
      const fits = box.top >= 0 && box.bottom <= window.innerHeight
      if (!fits) target.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: box.height > window.innerHeight * 0.6 ? 'start' : 'center' })
    }
    place()
    // Smooth scrolling moves the target after this frame, so place again once it settles.
    setTimeout(place, still ? 0 : 450)
    parts.title.focus({ preventScroll: true })
  }

  function close() {
    if (!open) return
    open = false
    markSeen(id)
    shade.hidden = spot.hidden = card.hidden = true
    document.documentElement.classList.remove('tour-open')
    window.removeEventListener('resize', queuePlace)
    window.removeEventListener('scroll', queuePlace, true)
    document.removeEventListener('keydown', onKey, true)
    returnFocus?.focus?.({ preventScroll: true })
  }

  function onKey(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'ArrowRight' && !event.target.closest?.('input, textarea, canvas')) {
      event.preventDefault()
      index === steps.length - 1 ? close() : show(index + 1)
    } else if (event.key === 'ArrowLeft' && !event.target.closest?.('input, textarea, canvas')) {
      event.preventDefault()
      show(index - 1)
    }
  }

  parts.next.addEventListener('click', () => (index === steps.length - 1 ? close() : show(index + 1)))
  parts.back.addEventListener('click', () => show(index - 1))
  parts.skip.addEventListener('click', close)
  shade.addEventListener('click', close)

  return {
    start(at = 0) {
      if (open) return show(at)
      open = true
      returnFocus = document.activeElement
      card.hidden = false
      document.documentElement.classList.add('tour-open')
      window.addEventListener('resize', queuePlace)
      window.addEventListener('scroll', queuePlace, true)
      document.addEventListener('keydown', onKey, true)
      show(at)
    },
    close,
    get open() { return open },
  }
}

// Adds a "Tutorial" button to the top bar and starts the tour on a first visit.
export function setupTour({ id, steps, autoStart = true, delay = 600 }) {
  const tour = createTour({ id, steps })
  const links = document.querySelector('.app-bar .links')
  if (links) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'link-button'
    button.dataset.tourStart = ''
    button.textContent = 'Tutorial'
    button.addEventListener('click', () => {
      const bar = document.querySelector('.app-bar')
      bar?.classList.remove('open')
      bar?.querySelector('.menu-toggle')?.setAttribute('aria-expanded', 'false')
      tour.start()
    })
    links.prepend(button)
  }
  if (autoStart && !hasSeenTour(id)) setTimeout(() => tour.start(), delay)
  return tour
}
