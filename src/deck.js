import gsap from 'gsap'
import { Observer } from 'gsap/Observer'
gsap.registerPlugin(Observer)

const cards = [...document.querySelectorAll('#deck .card')]
const deck = document.querySelector('#deck')
const picker = document.querySelector('#module-choice')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const n = cards.length
const lo = -3
const STEP = 50
const MAX_TILT = 8
const tilts = cards.map(() => (Math.random() * 2 - 1) * MAX_TILT)

const SAVED_KEY = 'drosia.current-module'
let saved = 0
try { saved = Number(localStorage.getItem(SAVED_KEY)) } catch {   }
let pos = Number.isInteger(saved) && saved >= 0 && saved < n ? saved : 0
let index = pos
const state = { pos }
let lastStep = 0

function render() {
    const active = ((Math.round(pos) % n) + n) % n
    picker.value = String(active)
    cards.forEach((el, i) => {
        el.inert = i !== active
        el.setAttribute('aria-hidden', String(i !== active))
        let d = i - pos
        d = (((d - lo) % n) + n) % n + lo
        const a = Math.abs(d)

        el.style.opacity = Math.max(0, Math.min(1, d - lo, lo + n - d))

        const y = d * STEP

        const s = 1.08 - 0.1 * Math.min(a, 1) - 0.02 * Math.max(a - 1, 0)

        const r = tilts[i] * Math.min(a, 1)

        el.style.transform = `translateY(${y}px) rotate(${r}deg) scale(${s})`
        el.style.zIndex = Math.round(1000 - 10 * a)

        const f = 1 - Math.min(a, 1)
        el.style.boxShadow = [
            `0 0 0 1px rgba(0, 0, 0, ${0.12 + 0.08 * f})`,
            `0 ${2 + 10 * f}px ${6 + 18 * f}px -8px rgba(0, 0, 0, ${0.25 + 0.2 * f})`
        ].join(', ')
    })
}

render()

function goTo(newIndex) {
    index = newIndex
    gsap.to(state, {
        pos: index,
        duration: calm ? 0 : 0.9,
        ease: 'power3.out',
        overwrite: true,
        onUpdate: () => {
            pos = state.pos
            render()
        }
    })
}

document.addEventListener('deck:focus', (event) => {
    const target = event.detail?.index
    if (!Number.isInteger(target) || target < 0 || target >= n) return
    try { localStorage.setItem(SAVED_KEY, String(target)) } catch {   }
    const offset = ((((target - index) % n) + n) % n + n / 2) % n - n / 2
    if (offset) goTo(index + Math.round(offset))
})

function step(dir) {
    const now = performance.now()
    if (now - lastStep < 180) return
    lastStep = now
    goTo(index + dir)
}

document.addEventListener('keydown', (e) => {
    if (!deck.contains(e.target) || e.target.closest('a, button, input, select, textarea')) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        step(e.key === 'ArrowDown' ? 1 : -1)
    }
})

Observer.create({
    target: deck,
    ignore: 'a, button, select, ol',
    type: 'wheel,touch,pointer',
    wheelSpeed: -1,
    tolerance: 10,
    preventDefault: true,
    onUp:   () => step(1),
    onDown: () => step(-1)
})

picker.addEventListener('change', () => {
    document.dispatchEvent(new CustomEvent('deck:focus', { detail: { index: Number(picker.value) } }))
})
document.querySelector('#previous-module').addEventListener('click', () => step(-1))
document.querySelector('#next-module').addEventListener('click', () => step(1))
