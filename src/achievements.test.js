import test from 'node:test'
import assert from 'node:assert/strict'
import { SEEN_STORAGE_KEY, evaluateAchievements, takeNewlyEarned } from './achievements.js'
import { summarizeProgress } from './course.js'
import { badgeSvg } from './badge-art.js'

const byId = (list) => Object.fromEntries(list.map((item) => [item.id, item]))

test('a new learner has every badge locked with progress at zero', () => {
  const list = evaluateAchievements(summarizeProgress({}))
  assert.equal(list.length, 15)
  assert.equal(list.filter((item) => item.earned).length, 0)
  assert.equal(new Set(list.map((item) => item.id)).size, list.length)
  assert.deepEqual(byId(list)['module-1'], { ...byId(list)['module-1'], current: 0, target: 5 })
})

test('badges follow lessons, quizzes, best scores, levels and Fly Lab missions', () => {
  const summary = summarizeProgress({
    completedLessonIds: ['m1l1', 'm1l2', 'm1l3', 'm1l4', 'm6l1', 'm6l2'],
    passedQuizIds: ['quiz-1', 'quiz-2', 'quiz-3', 'quiz-4'],
    quizzes: { 'quiz-1': { bestScore: 100 }, 'quiz-2': { bestScore: 80 } },
    totalXp: 400,
  })
  const list = byId(evaluateAchievements(summary, { completed: [1, 2] }))
  assert.equal(list['module-1'].earned, true)
  assert.equal(list['module-6'].earned, false)
  assert.equal(list['module-6'].current, 2)
  assert.equal(list['first-lesson'].earned, true)
  assert.equal(list['ten-lessons'].current, 6)
  assert.equal(list['first-quiz'].earned, true)
  assert.equal(list['perfect-quiz'].earned, true)
  assert.equal(list['all-quizzes'].current, 4)
  assert.equal(list['level-3'].earned, true)
  assert.equal(list['lab-first'].earned, true)
  assert.equal(list['lab-all'].earned, false)
})

test('badge art gives every achievement its own icon and never reuses gradient ids', () => {
  const list = evaluateAchievements(summarizeProgress({}))
  const earned = list.map((item) => badgeSvg({ ...item, earned: true }))
  const icons = earned.filter((_, index) => list[index].kind === 'achievement').map((svg) => svg.match(/<path d="([^"]+)"\/>\s*<\/g>/)[1])
  assert.equal(new Set(icons).size, icons.length)
  const ids = earned.flatMap((svg) => [...svg.matchAll(/id="([^"]+)"/g)].map((match) => match[1]))
  assert.equal(new Set(ids).size, ids.length)
  for (const svg of earned) assert.match(svg, /url\(#ach\d+-rim\)/)
  const locked = badgeSvg({ ...list[0], current: 2, target: 5 })
  assert.doesNotMatch(locked, /linearGradient/)
  assert.match(locked, /stroke-dasharray="[\d.]+ [\d.]+"/)
})

test('each newly earned badge is announced once', () => {
  const store = new Map()
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) }
  const earned = [{ id: 'a', earned: true }, { id: 'b', earned: false }]
  assert.deepEqual(takeNewlyEarned(earned, storage).map((item) => item.id), ['a'])
  assert.deepEqual(takeNewlyEarned(earned, storage), [])
  assert.deepEqual(JSON.parse(store.get(SEEN_STORAGE_KEY)), ['a'])
  assert.deepEqual(takeNewlyEarned([...earned, { id: 'c', earned: true }], storage).map((item) => item.id), ['c'])
})
