import test from 'node:test'
import assert from 'node:assert/strict'
import { addGuestAccountPrompt } from './guest-account.js'

test('account prompt follows session changes without a stale guest flash', async () => {
  const previousDocument = globalThis.document
  globalThis.document = { createElement: () => ({ setAttribute() {} }) }
  try {
    const children = []
    const container = { append: (node) => children.push(node) }
    let onChange
    let resolveSession
    const client = { auth: {
      onAuthStateChange: (callback) => { onChange = callback },
      getSession: () => new Promise((resolve) => { resolveSession = resolve }),
    } }

    addGuestAccountPrompt(container, null)
    assert.equal(children.length, 0)
    addGuestAccountPrompt(container, client)
    const prompt = children[0]
    assert.equal(prompt.hidden, true)
    assert.match(prompt.innerHTML, /auth\.html\?mode=sign-up/)

    onChange('SIGNED_IN', { user: { id: 'student' } })
    resolveSession({ data: { session: null }, error: null })
    await Promise.resolve()
    assert.equal(prompt.hidden, true)

    onChange('SIGNED_OUT', null)
    assert.equal(prompt.hidden, false)
    onChange('SIGNED_IN', { user: { id: 'student' } })
    assert.equal(prompt.hidden, true)

    addGuestAccountPrompt(container, client)
    resolveSession({ data: { session: null }, error: null })
    await Promise.resolve()
    assert.equal(children[1].hidden, false)
  } finally {
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
  }
})
