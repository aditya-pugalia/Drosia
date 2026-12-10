import test from 'node:test'
import assert from 'node:assert/strict'
import { enableAccountNavigation } from './account-navigation.js'

test('account links follow sign-in and sign-out without a stale session overwriting them', async () => {
  let update
  let resolveSession
  const authLink = {
    textContent: 'Sign in',
    setAttribute(name, value) { this[name] = value },
    removeAttribute(name) { delete this[name] },
  }
  const startLink = { textContent: 'Get started' }
  const root = { querySelectorAll: (selector) => selector === '[data-account-start]' ? [startLink] : [authLink] }
  const client = { auth: {
    onAuthStateChange: (callback) => { update = callback },
    getSession: () => new Promise((resolve) => { resolveSession = resolve }),
  } }
  enableAccountNavigation(client, root)
  update('SIGNED_IN', { user: { id: 'student' } })
  resolveSession({ data: { session: null } })
  await Promise.resolve()
  assert.equal(authLink.textContent, 'You')
  assert.equal(authLink['aria-label'], 'Your account')
  assert.equal(startLink.textContent, 'Continue learning')
  update('SIGNED_OUT', null)
  assert.equal(authLink.textContent, 'Sign in')
  assert.equal(authLink['aria-label'], undefined)
  assert.equal(startLink.textContent, 'Get started')
})
