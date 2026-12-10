// Creates (or resets) the shared admin account listed in src/demo-account.js, already confirmed.
// Usage (PowerShell):
//   $env:SUPABASE_SERVICE_ROLE_KEY = '<service_role key from Supabase → Project Settings → API Keys>'
//   node --env-file=.env scripts/create-demo-account.mjs
// The service role key bypasses every security rule: never put it in .env, the code, or the site.
import { createClient } from '@supabase/supabase-js'
import { DEMO_ACCOUNT } from '../src/demo-account.js'

const url = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error('Set VITE_SUPABASE_URL (in .env) and SUPABASE_SERVICE_ROLE_KEY (in this terminal only), then run again.')
  process.exitCode = 1
}

// Exit codes are set instead of calling process.exit(), which can crash Node on Windows while connections close.
async function main() {
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const attributes = {
    email: DEMO_ACCOUNT.email,
    password: DEMO_ACCOUNT.password,
    email_confirm: true,
    user_metadata: { display_name: DEMO_ACCOUNT.name },
  }

  const { data: created, error } = await admin.auth.admin.createUser(attributes)
  if (!error) {
    console.log(`Created ${DEMO_ACCOUNT.email} (user ${created.user.id}).`)
    return 0
  }
  if (!/already (been )?registered|already exists/i.test(error.message)) {
    console.error(`Could not create the account: ${error.message}`)
    return 1
  }

  // The account exists already: find it and put the password back to the one shown on the sign-in page.
  for (let page = 1; ; page++) {
    const { data, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (listError) {
      console.error(`Could not look up the account: ${listError.message}`)
      return 1
    }
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === DEMO_ACCOUNT.email)
    if (user) {
      const { error: updateError } = await admin.auth.admin.updateUserById(user.id, attributes)
      if (updateError) {
        console.error(`The account exists but could not be reset: ${updateError.message}`)
        console.error('If the protection migration is installed, drop its trigger first, then run this again.')
        return 1
      }
      console.log(`Reset ${DEMO_ACCOUNT.email} (user ${user.id}).`)
      return 0
    }
    if (data.users.length < 200) break
  }
  console.error('Supabase says the account exists, but it could not be found to reset it.')
  return 1
}

if (url && serviceKey) process.exitCode = await main()
