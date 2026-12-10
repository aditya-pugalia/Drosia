import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  || import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  })
  : null

let providerSettings = null

// Reads which sign-in providers (google, azure, email…) are switched on for the project.
export function getEnabledProviders() {
  if (!supabase) return Promise.resolve({})
  providerSettings ??= fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey } })
    .then((response) => (response.ok ? response.json() : {}))
    .then((settings) => settings.external ?? {})
    .catch(() => {
      providerSettings = null
      return null
    })
  return providerSettings
}

export function requireSupabase() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in .env.local.')
  }
  return supabase
}
