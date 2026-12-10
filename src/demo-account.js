// The shared admin account shown on the sign-in page so judges and visitors can try every feature.
// It is a normal learner account with no extra permissions. Anyone who opens the sign-in page can use it.
// If you change the email, also change it in supabase/migrations/20261209000000_protect_demo_account.sql.
export const DEMO_ACCOUNT = {
  email: 'admin@drosia.app',
  password: 'Drosia-Admin-2026',
  name: 'Admin',
}
