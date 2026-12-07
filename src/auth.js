import { requireSupabase, supabase } from './supabase.js'

const authForm = document.querySelector('#auth-form')
const passwordUpdateForm = document.querySelector('#password-update-form')
const passwordField = document.querySelector('#password-field')
const providerActions = document.querySelector('#provider-actions')
const submitButton = document.querySelector('#auth-submit')
const title = document.querySelector('#auth-title')
const status = document.querySelector('#auth-status')
const continueDashboard = document.querySelector('#continue-dashboard')
const toggleButton = document.querySelector('#toggle-auth')
const forgotButton = document.querySelector('#forgot-password')
const emailInput = document.querySelector('#email')
const passwordInput = document.querySelector('#password')

let mode = 'sign-in'
passwordInput.required = true

function showStatus(message, isError = false) {
  status.textContent = message
  status.dataset.error = String(isError)
}

function setMode(nextMode) {
  mode = nextMode
  const isForgot = mode === 'forgot'
  passwordField.hidden = isForgot
  providerActions.hidden = isForgot
  forgotButton.hidden = isForgot
  passwordInput.required = !isForgot
  title.textContent = isForgot ? 'Reset your password' : mode === 'sign-up' ? 'Create your account' : 'Welcome back'
  submitButton.textContent = isForgot ? 'Send reset link' : mode === 'sign-up' ? 'Create account' : 'Sign in'
  toggleButton.textContent = isForgot
    ? 'Back to sign in'
    : mode === 'sign-up'
      ? 'Already have an account? Sign in'
      : 'Create an account'
  showStatus('')
}

async function redirectToDashboard() {
  window.location.assign(new URL('d.html', window.location.href))
}

if (!supabase) {
  showStatus('Cloud sign-in is not configured. You can still use the public lessons and save progress in this browser.', true)
  for (const control of authForm.querySelectorAll('input, button')) control.disabled = true
  for (const control of providerActions.querySelectorAll('button')) control.disabled = true
  toggleButton.disabled = true
  forgotButton.disabled = true
}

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
      showStatus('If an account exists for that email, a password reset link has been sent.')
      return
    }

    const password = passwordInput.value
    if (mode === 'sign-up') {
      const emailRedirectTo = new URL('auth.html?auth=complete', window.location.href).href
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo },
      })
      if (error) throw error
      if (!data.session) {
        showStatus('Check your email to confirm your account, then sign in.')
        return
      }
    } else {
      const { error } = await client.auth.signInWithPassword({ email, password })
      if (error) throw error
    }

    await redirectToDashboard()
  } catch (error) {
    showStatus(error.message || 'Authentication failed. Please try again.', true)
  }
})

async function signInWithProvider(provider) {
  try {
    const client = requireSupabase()
    const redirectTo = new URL('auth.html?auth=complete', window.location.href).href
    const options = { redirectTo }
    if (provider === 'azure') options.scopes = 'email'
    const { error } = await client.auth.signInWithOAuth({ provider, options })
    if (error) throw error
  } catch (error) {
    showStatus(error.message || 'Could not start sign-in. Please try again.', true)
  }
}

document.querySelector('#google-sign-in').addEventListener('click', () => signInWithProvider('google'))
document.querySelector('#microsoft-sign-in').addEventListener('click', () => signInWithProvider('azure'))

passwordUpdateForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  try {
    const client = requireSupabase()
    const password = document.querySelector('#new-password').value
    const { error } = await client.auth.updateUser({ password })
    if (error) throw error
    showStatus('Password updated. You can continue to the learning portal.')
    continueDashboard.hidden = false
  } catch (error) {
    showStatus(error.message || 'Could not update your password.', true)
  }
})

async function initializeAuthPage() {
  if (!supabase) return

  const params = new URLSearchParams(window.location.search)
  if (params.get('mode') === 'recovery') {
    authForm.hidden = true
    providerActions.hidden = true
    toggleButton.hidden = true
    forgotButton.hidden = true
    passwordUpdateForm.hidden = false
    title.textContent = 'Choose a new password'
    return
  }

  const { data, error } = await supabase.auth.getSession()
  if (error) {
    showStatus(error.message, true)
    return
  }
  if (data.session) {
    showStatus('You’re signed in.')
    continueDashboard.hidden = false
  }
}

initializeAuthPage().catch((error) => showStatus(error.message, true))

if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_IN' && session) {
      showStatus('You’re signed in. Continue to the learning portal to sync your progress.')
      continueDashboard.hidden = false
    }
  })
}
