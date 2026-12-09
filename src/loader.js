// Home page loading screen. main.js reports how much of the fly brain has
// downloaded; this counts up to it, then lifts the curtain.
//
// Events (all on window):
//   drosia:start    main.js is running, so progress is coming
//   drosia:progress detail = 0..1
//   drosia:ready    the brain is built (or failed: the page works either way)
//   drosia:reveal   sent here when the curtain starts to lift
import gsap from 'gsap'

const loader = document.querySelector('.loader')
const root = document.documentElement

if (loader) {
  const num = loader.querySelector('.loader-num')
  const bar = loader.querySelector('.loader-bar')
  const caption = loader.querySelector('.loader-caption')
  const status = loader.querySelector('.loader-status')
  const skip = loader.querySelector('.loader-skip')
  const curve = loader.querySelector('.loader-curve')
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  // never just flash; shorter when a page transition already showed the brand
  const MIN_MS = root.classList.contains('pt-arriving') ? 700 : 1400
  const SKIP_AFTER_MS = 5000 // slow connection: offer a way in
  const CAPTIONS = ['Growing neurons', 'Wiring synapses', 'Mapping Tre’s brain', 'Waking Tre up']
  const startedAt = performance.now()

  let started = false
  let ready = false
  let target = 0
  let shown = 0
  let leaving = false

  addEventListener('drosia:start', () => { started = true })
  addEventListener('drosia:progress', (event) => { target = Math.max(target, Math.min(event.detail, 0.99) * 100) })
  addEventListener('drosia:ready', () => { ready = true })
  // main.js never started (no WebGL, or it failed): don't trap the page
  addEventListener('load', () => { if (!started) ready = true })

  const skipTimer = setTimeout(() => { skip.hidden = false }, SKIP_AFTER_MS)
  skip.addEventListener('click', () => reveal())

  let lastCaption = ''
  let lastTime = performance.now()
  function tick(now = performance.now()) {
    if (leaving) return
    const goal = ready ? 100 : target
    // ease toward the real number, so it counts instead of jumping; timed by
    // the clock, not the frame rate, so a slow machine counts just as fast
    const frames = Math.min((now - lastTime) / 16.7, 30)
    lastTime = now
    const rate = ready ? 0.16 : 0.07
    shown += (goal - shown) * (1 - Math.pow(1 - rate, frames))
    if (goal - shown < 0.3) shown = goal
    num.textContent = String(Math.floor(shown)).padStart(2, '0')
    bar.style.setProperty('--p', shown / 100)
    const words = CAPTIONS[Math.min(CAPTIONS.length - 1, Math.floor((shown / 100) * CAPTIONS.length))]
    if (words !== lastCaption) {
      caption.textContent = words
      lastCaption = words
    }
    if (ready && shown >= 100 && performance.now() - startedAt >= MIN_MS) return reveal()
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)

  function reveal() {
    if (leaving) return
    leaving = true
    clearTimeout(skipTimer)
    status.textContent = 'Drosia has loaded.'
    loader.setAttribute('aria-busy', 'false')

    const finish = () => {
      root.classList.remove('is-loading', 'pt-arriving')
      loader.remove()
    }

    if (calm) {
      root.classList.remove('is-loading', 'pt-arriving')
      dispatchEvent(new Event('drosia:reveal'))
      gsap.to(loader, { opacity: 0, duration: 0.3, onComplete: finish })
      return
    }

    gsap.timeline({ onComplete: finish })
      .to(skip, { autoAlpha: 0, duration: 0.25 })
      .to(loader.querySelectorAll('.loader-mask > *'), { yPercent: -110, duration: 0.6, ease: 'power3.in', stagger: 0.04 }, 0)
      .to(bar, { scaleY: 0, duration: 0.4, ease: 'power2.in' }, '<')
      .add(() => {
        root.classList.remove('is-loading', 'pt-arriving')
        dispatchEvent(new Event('drosia:reveal'))
      })
      // the panel lifts; its curved edge swells, then flattens as it leaves
      .to(loader, { yPercent: -100, duration: 1.15, ease: 'power4.inOut' })
      .fromTo(curve, { scaleY: 0 }, { scaleY: 1, duration: 0.55, ease: 'power2.out' }, '<')
      .to(curve, { scaleY: 0, duration: 0.6, ease: 'power2.in' }, '>-0.05')
  }
}
