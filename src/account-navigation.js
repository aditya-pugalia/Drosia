export function enableAccountNavigation(client, root = document) {
  if (!client) return
  let updated = false
  const show = (session) => {
    for (const link of root.querySelectorAll('#nav-auth, .site-header a[href="auth.html"], .site-footer a[href="auth.html"]')) {
      link.textContent = session ? 'You' : 'Sign in'
      if (session) link.setAttribute('aria-label', 'Your account')
      else link.removeAttribute('aria-label')
    }
    for (const link of root.querySelectorAll('[data-account-start]')) {
      link.textContent = session ? 'Continue learning' : 'Get started'
    }
  }
  client.auth.onAuthStateChange((_event, session) => {
    updated = true
    show(session)
  })
  client.auth.getSession().then(({ data }) => {
    if (!updated) show(data.session)
  }).catch(() => {})
}
