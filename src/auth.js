import { getEnabledProviders, requireSupabase, supabase } from './supabase.js'
import { navigate } from './transition.js'
import { DEMO_ACCOUNT } from './demo-account.js'
import { getProgressSummary, syncGuestProgress } from './progress-service.js'

const $ = (selector) => document.querySelector(selector)
const authForm = $('#auth-form')
const passwordUpdateForm = $('#password-update-form')
const passwordField = $('#password-field')
const nameField = $('#name-field')
const nameInput = $('#display-name')
const providerActions = $('#provider-actions')
const authLinks = $('.auth-links')
const submitButton = $('#auth-submit')
const title = $('#auth-title')
const intro = $('.auth-intro')
const status = $('#auth-status')
const continueDashboard = $('#continue-dashboard')
const guestLink = $('#guest-link')
const toggleButton = $('#toggle-auth')
const forgotButton = $('#forgot-password')
const emailInput = $('#email')
const passwordInput = $('#password')
const accountView = $('#account-view')
const profileForm = $('#profile-form')
const profileName = $('#profile-name')
const signOutButton = $('#sign-out')
const demoBox = $('#demo-account')
const demoButton = $('#use-demo-account')

demoBox.querySelector('[data-demo="email"]').textContent = DEMO_ACCOUNT.email
demoBox.querySelector('[data-demo="password"]').textContent = DEMO_ACCOUNT.password

const INTRO = intro.textContent
let mode = 'sign-in'
passwordInput.required = true

// Where to go after signing in. Only a page file name on this site is accepted, so the link can't leave Drosia.
const NEXT_PAGE = (() => {
  const next = new URLSearchParams(window.location.search).get('next')
  return next && /^[a-z0-9-]+\.html(#[a-z0-9-]+)?$/i.test(next) ? next : null
})()
const destination = NEXT_PAGE ?? 'd.html'

// An address on this page that keeps the page to return to after an email or provider link.
function returnUrl(query = '') {
  const url = new URL(`auth.html${query ? `?${query}` : ''}`, window.location.href)
  if (NEXT_PAGE) url.searchParams.set('next', NEXT_PAGE)
  return url.href
}

function showStatus(message, isError = false) {
  status.textContent = message
  status.dataset.error = String(isError)
}

function setMode(nextMode) {
  mode = nextMode
  const isForgot = mode === 'forgot'
  const isSignUp = mode === 'sign-up'
  passwordField.hidden = isForgot
  providerActions.hidden = isForgot
  demoBox.hidden = mode !== 'sign-in'
  forgotButton.hidden = isForgot
  passwordInput.required = !isForgot
  nameField.hidden = !isSignUp
  nameInput.required = isSignUp
  passwordInput.autocomplete = isSignUp ? 'new-password' : 'current-password'
  title.textContent = isForgot ? 'Reset your password' : isSignUp ? 'Create your account' : 'Welcome back'
  submitButton.textContent = isForgot ? 'Send reset link' : isSignUp ? 'Create account' : 'Sign in'
  toggleButton.textContent = isForgot
    ? 'Back to sign in'
    : isSignUp
      ? 'Already have an account? Sign in'
      : 'Create an account'
  showStatus('')
}

function nameFromUser(user) {
  const meta = user.user_metadata ?? {}
  return (meta.display_name || meta.full_name || meta.name || '').trim()
}

async function readProfileName(user) {
  const { data, error } = await supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle()
  if (error) return nameFromUser(user)
  return data?.display_name || nameFromUser(user)
}

function setStat(name, value) {
  const element = accountView.querySelector(`[data-stat="${name}"]`)
  if (element) element.textContent = value
}

let accountShownFor = null

async function showAccount(user) {
  if (accountShownFor === user.id) return
  accountShownFor = user.id
  for (const element of [authForm, providerActions, authLinks, passwordUpdateForm, continueDashboard, guestLink, demoBox]) {
    element.hidden = true
  }
  accountView.hidden = false
  title.textContent = 'Your account'
  intro.textContent = 'Your progress is saved to this account, so you can pick up where you left off on any device.'
  $('#account-email').textContent = user.email ? `Signed in as ${user.email}` : 'Signed in'

  const name = await readProfileName(user)
  if (name) title.textContent = `Hi, ${name}`
  profileName.value = name

  try {
    await syncGuestProgress()
    const summary = await getProgressSummary()
    setStat('level', summary.level)
    setStat('xp', summary.totalXp)
    setStat('lessons', `${summary.completedLessonCount}/${summary.totalLessonCount}`)
    setStat('quizzes', `${summary.passedQuizIds.length}/6`)
  } catch (error) {
    showStatus(`We couldn’t load your progress: ${error.message}`, true)
  }
}

function showSignedOut() {
  accountShownFor = null
  accountView.hidden = true
  authForm.hidden = false
  authLinks.hidden = false
  guestLink.hidden = false
  intro.textContent = INTRO
  setMode('sign-in')
}

profileForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  const name = profileName.value.trim()
  if (!name) return
  try {
    const client = requireSupabase()
    const { data: { user } } = await client.auth.getUser()
    if (!user) throw new Error('You’re signed out. Sign in again to change your name.')
    const { error } = await client.from('profiles').update({ display_name: name }).eq('id', user.id).select('id').single()
    if (error) throw error
    title.textContent = `Hi, ${name}`
    showStatus('Your name has been saved.')
  } catch (error) {
    showStatus(`We couldn’t save your name: ${error.message}`, true)
  }
})

signOutButton.addEventListener('click', async () => {
  signOutButton.disabled = true
  try {
    const { error } = await requireSupabase().auth.signOut()
    if (error) throw error
    showSignedOut()
    showStatus('You’re signed out.')
  } catch (error) {
    showStatus(`We couldn’t sign you out: ${error.message}`, true)
  } finally {
    signOutButton.disabled = false
  }
})

if (!supabase) {
  showStatus('Sign-in isn’t set up right now, but you can still use all the lessons, and your progress will be saved in this browser.', true)
  for (const control of authForm.querySelectorAll('input, button')) control.disabled = true
  for (const control of providerActions.querySelectorAll('button')) control.disabled = true
  toggleButton.disabled = true
  forgotButton.disabled = true
  demoButton.disabled = true
}

demoButton.addEventListener('click', () => {
  setMode('sign-in')
  emailInput.value = DEMO_ACCOUNT.email
  passwordInput.value = DEMO_ACCOUNT.password
  authForm.requestSubmit()
})

toggleButton.addEventListener('click', () => {
  setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
})

forgotButton.addEventListener('click', () => setMode('forgot'))

authForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  showStatus('')

  try {
    const client = requireSupabase()
    const email = emailInput.value.trim()
    if (mode === 'forgot') {
      const redirectTo = new URL('auth.html?mode=recovery', window.location.href).href
      const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo })
      if (error) throw error
      showStatus('If there’s an account with that email, a password reset link has been sent.')
      return
    }

    const password = passwordInput.value
    if (mode === 'sign-up') {
      const displayName = nameInput.value.trim().slice(0, 40)
      const emailRedirectTo = returnUrl('auth=complete')
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo, data: { display_name: displayName } },
      })
      if (error) throw error
      // Supabase hides whether an email is taken by returning a user with no identities.
      if (data.user && data.user.identities?.length === 0) {
        setMode('sign-in')
        showStatus('There’s already an account with that email. Sign in instead, or reset your password.', true)
        return
      }
      if (!data.session) {
        showStatus('Check your email to confirm your account, then sign in.')
        return
      }
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) throw error
    }

    navigate(destination)
  } catch (error) {
    showStatus(error.message || 'Something went wrong signing you in. Please try again.', true)
  }
})

const PROVIDER_NAMES = { google: 'Google', azure: 'Microsoft' }

async function signInWithProvider(provider) {
  try {
    const client = requireSupabase()
    const enabled = await getEnabledProviders()
    if (enabled && !enabled[provider]) {
      showStatus(`Signing in with ${PROVIDER_NAMES[provider]} isn’t available yet. Use your email and password instead.`, true)
      return
    }
    showStatus(`Taking you to ${PROVIDER_NAMES[provider]}…`)
    const redirectTo = returnUrl('auth=complete')
    const options = { redirectTo }
    if (provider === 'azure') options.scopes = 'email'
    const { error } = await client.auth.signInWithOAuth({ provider, options })
    if (error) throw error
  } catch (error) {
    showStatus(error.message || 'We couldn’t start sign-in. Please try again.', true)
  }
}

$('#google-sign-in').addEventListener('click', () => signInWithProvider('google'))
$('#microsoft-sign-in').addEventListener('click', () => signInWithProvider('azure'))

passwordUpdateForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  try {
    const client = requireSupabase()
    const password = $('#new-password').value
    const { error } = await client.auth.updateUser({ password })
    if (error) throw error
    showStatus('Your password has been updated. You can continue to the dashboard.')
    continueDashboard.hidden = false
  } catch (error) {
    showStatus(error.message || 'We couldn’t update your password. Please try again.', true)
  }
})

async function initializeAuthPage() {
  if (!supabase) return

  const params = new URLSearchParams(window.location.search)
  // OAuth and email links report failures in the query string or the hash.
  const hashParams = new URLSearchParams(window.location.hash.slice(1))
  const linkError = params.get('error_description') || hashParams.get('error_description')
  if (linkError) {
    showStatus(`Sign-in didn’t finish: ${linkError.replace(/\+/g, ' ')}`, true)
    history.replaceState(null, '', NEXT_PAGE ? returnUrl() : window.location.pathname)
  }
  if (params.get('mode') === 'sign-up') setMode('sign-up')
  if (params.get('mode') === 'recovery' && linkError) {
    // An expired or reused reset link has no session, so offer a new link instead of a form that can’t save.
    setMode('forgot')
    showStatus(`This reset link didn’t work: ${linkError.replace(/\+/g, ' ')}. Request a new one below.`, true)
  } else if (params.get('mode') === 'recovery') {
    authForm.hidden = true
    providerActions.hidden = true
    authLinks.hidden = true
    demoBox.hidden = true
    passwordUpdateForm.hidden = false
    title.textContent = 'Choose a new password'
    return
  }

  const { data, error } = await supabase.auth.getSession()
  if (error) {
    showStatus(error.message, true)
    return
  }
  if (data.session && (params.get('auth') === 'complete' || NEXT_PAGE)) {
    // Back from Google, Microsoft or an email confirmation link, or already signed in: go straight in.
    navigate(destination)
    return
  }
  if (NEXT_PAGE?.startsWith('lab.html') && !data.session) {
    showStatus('Fly Lab is for members. Sign in or create a free account to train Tre.')
  }
  if (data.session) await showAccount(data.session.user)
}

initializeAuthPage().catch((error) => showStatus(error.message, true))

if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    const returningFromLink = new URLSearchParams(window.location.search).get('auth') === 'complete'
    if (event === 'SIGNED_IN' && session && !returningFromLink && accountView.hidden && passwordUpdateForm.hidden) {
      setTimeout(() => showAccount(session.user).catch((error) => showStatus(error.message, true)), 0)
    }
    if (event === 'SIGNED_OUT') showSignedOut()
  })
}
