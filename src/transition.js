// Page transitions, in the style of the home loading screen.
//
// Leaving: a dark panel with a curved lower edge drops down over the page, naming
// the page you're going to, and the browser navigates once it covers the screen.
// Arriving: a one-line script in each page's <head> sees the note left in
// sessionStorage and covers the first paint (html.pt-arriving, see
// transition.css); this module swaps that cover for the panel, which carries on down and away.
// On the home page the loading screen is already a cover, so it takes over.
//
// Other scripts that navigate (after saving progress, after signing in) call
// navigate(url) so they get the same transition.
const KEY = 'drosia-pt'
const root = document.documentElement
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const EASE = 'cubic-bezier(0.76, 0, 0.24, 1)'       // strong ease in and out
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)'
const EASE_IN = 'cubic-bezier(0.55, 0, 1, 0.45)'

const LABELS = {
  '': 'Drosia',
  'index.html': 'Drosia',
  'd.html': 'Dashboard',
  'lessons.html': 'Lessons',
  'lab.html': 'Fly Lab',
  'references.html': 'References',
  'auth.html': 'Sign in',
}

function labelFor(url) {
  const file = url.pathname.split('/').pop()
  const quiz = file.match(/^quiz-(\d+)\.html$/)
  return quiz ? `Quiz ${quiz[1]}` : LABELS[file] ?? 'Drosia'
}

// a link to another page of this site (not a file, not a jump within this page)
function pageUrl(link) {
  if ((link.target && link.target !== '_self') || link.hasAttribute('download') || 'noTransition' in link.dataset) return null
  const url = new URL(link.href, location.href)
  if (url.origin !== location.origin) return null
  if (!/(\/|\.html)$/.test(url.pathname)) return null
  if (url.pathname === location.pathname && url.search === location.search) return null
  return url
}

function makePanel(label) {
  const panel = document.createElement('div')
  panel.className = 'pt'
  panel.setAttribute('aria-hidden', 'true')
  panel.innerHTML = '<div class="pt-curve pt-curve-top"></div><span class="pt-mask"><span class="pt-label"></span></span><div class="pt-bar"></div><div class="pt-curve pt-curve-bottom"></div>'
  panel.querySelector('.pt-label').textContent = label
  document.body.append(panel)
  return panel
}

const play = (element, keyframes, options) => element.animate(keyframes, { fill: 'both', ...options }).finished

// ---------- leaving ----------
let leaving = false

export async function navigate(href) {
  const url = new URL(href, location.href)
  if (leaving) return
  leaving = true
  prefetch(url)
  const label = labelFor(url)
  try { sessionStorage.setItem(KEY, JSON.stringify({ label, at: Date.now() })) } catch { /* private mode: no arrival cover */ }

  const panel = makePanel(label)
  try {
    if (calm) {
      await play(panel, [{ opacity: 0 }, { opacity: 1 }], { duration: 200 })
    } else {
      await Promise.all([
        play(panel, [{ transform: 'translateY(-100%)' }, { transform: 'translateY(0)' }], { duration: 800, easing: EASE }),
        // the leading edge bulges as it drops, then flattens as it lands
        play(panel.querySelector('.pt-curve-bottom'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.45 }, { transform: 'scaleY(0)' }], { duration: 800, easing: 'ease-in-out' }),
        play(panel.querySelector('.pt-label'), [{ transform: 'translateY(-110%)' }, { transform: 'translateY(0)' }], { duration: 520, delay: 280, easing: EASE_OUT }),
      ])
    }
  } finally {
    location.assign(url.href)
  }
}

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = event.target.closest?.('a[href]')
  const url = link && pageUrl(link)
  if (!url) return
  event.preventDefault()
  navigate(url)
})

// start fetching a page as soon as the pointer or focus is on its link
const prefetched = new Set([location.href])
function prefetch(url) {
  const href = url.href.split('#')[0]
  if (prefetched.has(href)) return
  prefetched.add(href)
  const hint = document.createElement('link')
  hint.rel = 'prefetch'
  hint.href = href
  document.head.append(hint)
}
for (const type of ['pointerover', 'focusin']) {
  document.addEventListener(type, (event) => {
    const link = event.target.closest?.('a[href]')
    const url = link && pageUrl(link)
    if (url) prefetch(url)
  }, { passive: true })
}

// back/forward can restore this page from memory with the panel still over it
addEventListener('pageshow', (event) => {
  if (!event.persisted) return
  leaving = false
  for (const panel of document.querySelectorAll('.pt')) panel.remove()
})

// ---------- arriving ----------
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function arrive() {
  if (!root.classList.contains('pt-arriving')) return
  if (document.querySelector('.loader')) return   // home: the loading screen lifts instead (loader.js)

  const panel = makePanel(root.dataset.ptLabel || 'Drosia')
  root.classList.remove('pt-arriving')
  delete root.dataset.ptLabel

  // give fonts and the first layout a moment, but never hold the page long
  await Promise.race([Promise.all([document.fonts?.ready, wait(150)]), wait(700)])

  if (calm) {
    await play(panel, [{ opacity: 1 }, { opacity: 0 }], { duration: 250 })
  } else {
    play(panel.querySelector('.pt-label'), [{ transform: 'translateY(0)' }, { transform: 'translateY(110%)' }], { duration: 450, easing: EASE_IN })
    play(panel.querySelector('.pt-bar'), [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], { duration: 350, easing: EASE_IN })
    await Promise.all([
      play(panel, [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }], { duration: 1000, delay: 250, easing: EASE }),
      // the trailing edge swells into a curve, then flattens as it leaves
      play(panel.querySelector('.pt-curve-top'), [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.5 }, { transform: 'scaleY(0)' }], { duration: 1000, delay: 250, easing: 'ease-in-out' }),
    ])
  }
  panel.remove()
}

arrive()
