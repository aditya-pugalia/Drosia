import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewPrompt } from './prompt-practice-model.js'

test('prompt exercise explains mismatches and accepts a focused revision prompt', () => {
  assert.equal(reviewPrompt({}).complete, false)
  assert.equal(reviewPrompt({ audience: 'unknown', task: 'dna', format: 'steps' }).complete, false)
  const mismatch = reviewPrompt({ audience: 'researcher', task: 'biology', format: 'essay' })
  assert.equal(mismatch.matched, false)
  assert.match(mismatch.feedback, /technical detail/)
  assert.match(mismatch.feedback, /DNA replication/)
  assert.match(mismatch.feedback, /essay/)
  const correct = reviewPrompt({ audience: 'student', task: 'dna', format: 'steps' })
  assert.equal(correct.matched, true)
  assert.match(correct.prompt, /ninth-grade student/)
  assert.match(correct.prompt, /five short numbered steps/)
  assert.match(correct.feedback, /check the response/)
})
