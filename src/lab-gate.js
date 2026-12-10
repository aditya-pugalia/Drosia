// Fly Lab is for signed-in learners. Guests are sent to sign in and brought back afterwards.
// Imported first by lab.js: its top-level await holds the lab until the session is confirmed.
import { supabase } from './supabase.js'

const signInUrl = () => `auth.html?next=${encodeURIComponent(`lab.html${location.hash}`)}`

// Without Supabase there are no accounts at all, so the lab stays open (local development).
if (supabase) {
  const { data } = await supabase.auth.getSession().catch(() => ({ data: null }))
  if (!data?.session) {
    location.replace(signInUrl())
    await new Promise(() => {})
  }
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') location.replace(signInUrl())
  })
}

document.documentElement.classList.remove('lab-locked')
