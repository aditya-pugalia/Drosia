import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { questionBank } from '../supabase/functions/grade-quiz/question-bank.js'
import { selectQuestions, publicQuestion, scoreQuestions } from '../supabase/functions/grade-quiz/question-selection.js'
import { validateQuestions } from './quiz-questions.js'

test('all six banks contain 15 valid questions with lesson links and answer keys', () => {
  const lessons = readFileSync(new URL('../lessons.html', import.meta.url), 'utf8')
  assert.equal(Object.keys(questionBank).length, 6)
  for (const bank of Object.values(questionBank)) {
    assert.equal(bank.length, 15)
    assert.equal(new Set(bank.map((q) => q.id)).size, 15)
    assert.equal(new Set(bank.map((q) => q.prompt)).size, 15)
    for (let group = 0; group < 5; group++) assert.equal(bank.filter((q) => q.group === group).length, 3)
    for (const question of bank) {
      assert.equal(question.options.length, 4)
      assert.equal(new Set(question.options.map((option) => option.text)).size, 4)
      assert.ok(question.correct.length > 0)
      assert.equal(new Set(question.correct).size, question.correct.length)
      assert.ok(question.correct.every((id) => question.options.some((option) => option.id === id)))
      assert.ok(question.explanation.length > 25)
      assert.ok(lessons.includes(`id="${question.lessonId}s1"`))
    }
  }
})

test('each draw covers five topic groups, avoids the prior draw, and excludes answers from its public payload', () => {
  for (const bank of Object.values(questionBank)) {
    let previous = []
    for (let attempt = 0; attempt < 30; attempt++) {
      const selected = selectQuestions(bank, previous)
      assert.equal(selected.length, 5)
      assert.equal(new Set(selected.map((q) => q.group)).size, 5)
      assert.ok(selected.every((q) => !previous.includes(q.id)))
      const visible = selected.map(publicQuestion)
      validateQuestions(visible)
      assert.ok(visible.every((q) => !('correct' in q) && !('explanation' in q)))
      previous = selected.map((q) => q.id)
    }
  }
  assert.equal(selectQuestions(questionBank['quiz-1'], 'invalid').length, 5)
  const malformed = selectQuestions(questionBank['quiz-1']).map(publicQuestion)
  malformed[1].id = malformed[0].id
  assert.throws(() => validateQuestions(malformed))
})

test('scoring uses assigned questions and requires exact multi-select answers', () => {
  const selected = selectQuestions(questionBank['quiz-1'])
  const answers = Object.fromEntries(selected.map((q) => [q.id, [...q.correct].reverse()]))
  assert.equal(scoreQuestions(selected, answers).score, 100)
  answers[selected[0].id] = ['invalid']
  answers.unassigned = ['A']
  assert.equal(scoreQuestions(selected, answers).score, 80)
  const multi = questionBank['quiz-1'].find((q) => q.correct.length > 1)
  assert.equal(scoreQuestions([multi], { [multi.id]: multi.correct.slice(1) }).score, 0)
  assert.equal(scoreQuestions([multi], { [multi.id]: [...multi.correct, multi.correct[0]] }).score, 0)
})

function quizService() {
  const sessions = new Map()
  let pending
  let lookup
  const table = {
    insert(row) { pending = { ...row, id: crypto.randomUUID(), answers: {}, submitted_at: null, started_at: new Date().toISOString() }; sessions.set(pending.id, pending); return this },
    select() { return this },
    eq(column, value) { if (column === 'id') lookup = value; return this },
    async single() { return { data: { id: pending.id }, error: null } },
    async maybeSingle() { return { data: sessions.get(lookup) ?? null, error: null } },
  }
  const admin = {
    from: () => table,
    async rpc(name, args) {
      const session = sessions.get(args.p_session_id)
      if (session.submitted_at) return { error: { message: 'quiz_session_submitted' } }
      if (name === 'save_quiz_answer') {
        session.answers[args.p_question_id] ??= args.p_options
        return { data: session.answers[args.p_question_id], error: null }
      }
      if (name === 'complete_quiz_session') {
        session.submitted_at = new Date().toISOString()
        session.score = args.p_score
        return { data: { totalXp: null }, error: null }
      }
      throw new Error(`Unexpected RPC ${name}`)
    },
  }
  let handler
  const source = readFileSync(new URL('../supabase/functions/grade-quiz/index.ts', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '')
  const code = stripTypeScriptTypes(source)
  Function('createClient', 'questionBank', 'selectQuestions', 'publicQuestion', 'scoreQuestions', 'Deno', code)(
    () => admin, questionBank, selectQuestions, publicQuestion, scoreQuestions,
    { env: { get: () => 'test' }, serve: (callback) => { handler = callback } },
  )
  return {
    sessions,
    async call(body) {
      const response = await handler(new Request('https://example.test/grade-quiz', { method: 'POST', body: JSON.stringify(body) }))
      return { status: response.status, data: await response.json() }
    },
  }
}

test('quiz endpoint assigns, locks, and grades a randomized attempt', async () => {
  const service = quizService()
  const start = await service.call({ action: 'start-quiz', quizId: 'quiz-2', questionBankVersion: 1 })
  assert.equal(start.status, 200)
  validateQuestions(start.data.questions)
  const sessionId = start.data.sessionId
  const session = service.sessions.get(sessionId)
  const call = (body) => service.call({ quizId: 'quiz-2', sessionId, ...body })
  const outside = questionBank['quiz-2'].find((q) => !session.questions.some((assigned) => assigned.id === q.id))
  assert.equal((await call({ action: 'check-question', questionId: outside.id, selectedOptions: ['A'] })).status, 400)
  assert.equal((await call({ action: 'submit-quiz' })).status, 400)
  const first = session.questions[0]
  const wrong = first.correct.includes('A') && first.correct.length === 1 ? ['B'] : ['A']
  await call({ action: 'check-question', questionId: first.id, selectedOptions: wrong })
  const retry = await call({ action: 'check-question', questionId: first.id, selectedOptions: first.correct })
  assert.deepEqual(retry.data.selectedOptions, wrong)
  assert.equal(retry.data.correct, false)
  for (const question of session.questions.slice(1)) {
    const checked = await call({ action: 'check-question', questionId: question.id, selectedOptions: question.correct })
    assert.equal(checked.data.correct, true)
    assert.equal(checked.data.explanation, question.explanation)
  }
  const result = await call({ action: 'submit-quiz' })
  assert.equal(result.data.score, 80)
  assert.equal(result.data.passed, true)
  assert.equal((await call({ action: 'submit-quiz' })).status, 409)
  const another = await service.call({ action: 'start-quiz', quizId: 'quiz-2', questionBankVersion: 1, previousQuestionIds: session.questions.map((q) => q.id) })
  assert.ok(another.data.questions.every((q) => !session.questions.some((old) => old.id === q.id)))
  service.sessions.get(another.data.sessionId).started_at = '2000-01-01T00:00:00Z'
  assert.equal((await service.call({ action: 'submit-quiz', quizId: 'quiz-2', sessionId: another.data.sessionId })).status, 410)
  assert.equal((await service.call({ action: 'start-quiz', quizId: '__proto__' })).status, 400)
  assert.equal((await service.call(null)).status, 400)
  const legacy = await service.call({ action: 'start-quiz', quizId: 'quiz-2' })
  assert.deepEqual(legacy.data.questions.map((q) => q.id), ['q1', 'q2', 'q3', 'q4', 'q5'])
})
