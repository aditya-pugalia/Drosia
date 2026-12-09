import { supabase } from './supabase.js'

// On narrow screens the app bar's links fold into a "Menu" button.
// Without this script the links stay in a row, so nothing is ever unreachable.
const nav = document.querySelector('.app-bar')
const links = nav?.querySelector('.links')

if (nav && links) {
  if (!links.id) links.id = 'nav-links'
  const toggle = document.createElement('button')
  toggle.type = 'button'
  toggle.className = 'menu-toggle'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', links.id)
  toggle.innerHTML = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i></span>Menu'
  links.before(toggle)
  nav.classList.add('has-toggle')

  const setOpen = (open) => {
    nav.classList.toggle('open', open)
    toggle.setAttribute('aria-expanded', String(open))
  }

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')))
  document.addEventListener('click', (event) => {
    if (!nav.contains(event.target)) setOpen(false)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
      setOpen(false)
      toggle.focus()
    }
  })
}

// Signed in: the bar's "Sign in" link becomes "You", which opens the account page.

const authLink = document.querySelector('#nav-auth')
if (supabase && authLink) {
  const show = (session) => {
    authLink.textContent = session ? 'You' : 'Sign in'
    if (session) authLink.setAttribute('aria-label', 'Your account')
    else authLink.removeAttribute('aria-label')
  }
  supabase.auth.getSession().then(({ data }) => show(data.session)).catch(() => {})
  supabase.auth.onAuthStateChange((_event, session) => show(session))
}
