export function addGuestAccountPrompt(container, client) {
  if (!container || !client) return

  const prompt = document.createElement('aside')
  prompt.className = 'guest-account'
  prompt.hidden = true
  prompt.setAttribute('aria-label', 'Save your progress')
  prompt.innerHTML = '<p>You’re learning as a guest. Create an account to save your lesson and quiz progress and continue on another device. You can also keep learning without one.</p><a href="auth.html?mode=sign-up">Create an account</a>'
  container.append(prompt)

  let authChanged = false
  client.auth.onAuthStateChange((_event, session) => {
    authChanged = true
    prompt.hidden = Boolean(session)
  })
  client.auth.getSession().then(({ data, error }) => {
    if (!authChanged && !error) prompt.hidden = Boolean(data.session)
  }).catch(() => {})
}
