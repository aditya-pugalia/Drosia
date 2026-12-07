import gsap from 'gsap'
import { Observer } from 'gsap/Observer'
gsap.registerPlugin(Observer)

// ---------- 1. SETUP ----------
const cards = [...document.querySelectorAll('#deck .card')]
const n = cards.length          // number of cards (6)
const lo = -3                   // window of distances: -3 ... up to (but not including) 3
const STEP = 50                 // px each card peeks out from behind the next
const MAX_TILT = 8              // biggest tilt in degrees, either direction
// one random angle per card, picked once when the page loads (not every frame, or they'd jitter)
const tilts = cards.map(() => (Math.random() * 2 - 1) * MAX_TILT)

let pos = 2                     // which card is in front (a decimal while moving)
let index = 2                   // the whole-number card we're heading to
const state = { pos }           // GSAP animates this object's pos, then we copy it into `pos`
let lastStep = 0                // time of the last step, used to ignore trackpad momentum spam

// ---------- 2. DRAW ----------
function render() {
    cards.forEach((el, i) => {
        // distance from the front card, wrapped so the deck loops
        let d = i - pos
        d = (((d - lo) % n) + n) % n + lo
        const a = Math.abs(d)

        // opacity: 1 in the middle, fades to 0 at both wrap edges
        el.style.opacity = Math.max(0, Math.min(1, d - lo, lo + n - d))

        // position: upcoming cards go up, previous cards go down
        const y = -d * STEP

        // size: the front card is biggest, the rest shrink a bit more the farther back they are
        const s = 1.08 - 0.1 * Math.min(a, 1) - 0.02 * Math.max(a - 1, 0)

        // tilt: the card's random angle, scaled from 0 (front card, straight) to full once it's one step back
        const r = tilts[i] * Math.min(a, 1)

        el.style.transform = `translateY(${y}px) rotate(${r}deg) scale(${s})`
        el.style.zIndex = Math.round(1000 - 10 * a)

        // shadow: f is 1 for the front card and fades to 0 one step back,
        // so the front card gets a bigger, darker shadow than the rest
        const f = 1 - Math.min(a, 1)

        // layers, strongest on the front card (f = 1):
        //  1. bottom shadow, pushed down      2. top shadow, pushed UP (darkens the cards peeking above)
        //  3. tight dark shadow all around    4. faint outline
        el.style.boxShadow = [
            `0 ${8 + 28 * f}px ${20 + 50 * f}px rgba(0, 0, 0, ${0.35 + 0.6 * f})`,
            `0 ${-6 - 22 * f}px ${16 + 40 * f}px rgba(0, 0, 0, ${0.2 + 0.7 * f})`,
            `0 0 ${6 + 14 * f}px ${2 * f}px rgba(0, 0, 0, ${0.3 + 0.5 * f})`,
            `0 0 0 1px rgba(255, 255, 255, 0.08)`
        ].join(', ')
    })
}

// ---------- 3. SMOOTH MOTION (GSAP) ----------
render()                                  // draw once at the start

function goTo(newIndex) {
    index = newIndex
    gsap.to(state, {
        pos: index,                       // animate state.pos up/down to the new card
        duration: 0.9,                    // seconds
        ease: 'power3.out',               // fast start, soft landing. try 'elastic.out(1, 0.6)' for a bounce
        overwrite: true,                  // a new move cancels the one in progress
        onUpdate: () => {
            pos = state.pos               // copy GSAP's value into the variable render() reads
            render()
        }
    })
}

// ---------- 4. INPUT ----------
function step(dir) {
    const now = performance.now()
    if (now - lastStep < 180) return      // ignore extra events fired by one trackpad flick
    lastStep = now
    goTo(index + dir)
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') step(1)
    if (e.key === 'ArrowUp')   step(-1)
})

// Observer handles mouse wheel, touch swipes and mouse drags in one place
Observer.create({
    target: window,
    type: 'wheel,touch,pointer',
    wheelSpeed: -1,                       // so scrolling down means "next card"
    tolerance: 10,                        // how far you must scroll/drag before it counts
    preventDefault: true,                 // stop the page itself from scrolling
    onUp:   () => step(1),                // wheel down / swipe or drag up -> next card
    onDown: () => step(-1)                // wheel up / swipe or drag down -> previous card
})