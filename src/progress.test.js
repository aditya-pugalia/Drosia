import test from 'node:test'
import assert from 'node:assert/strict'
import { getLevel, summarizeProgress } from './course.js'
import { emptyProgress, getLocalSummary, saveLocalQuizAttempt } from './progress-store.js'

function createStorage() {
  let value = null
  return {
    getItem() { return value },
    setItem(_key, nextValue) { value = nextValue },
    removeItem() { value = null },
  }
}

test('a guest earns quiz XP only on the first passing attempt', () => {
  const storage = createStorage()
  const answers = { q1: ['A'], q2: ['B'], q3: ['C'], q4: ['D'], q5: ['A'] }

  assert.equal(saveLocalQuizAttempt('quiz-1', { score: 60 }, answers, storage).xpAwarded, 0)
  assert.equal(saveLocalQuizAttempt('quiz-1', { score: 80 }, answers, storage).xpAwarded, 100)
  assert.equal(saveLocalQuizAttempt('quiz-1', { score: 100 }, answers, storage).xpAwarded, 0)
  assert.equal(getLocalSummary(storage).totalXp, 100)
})

test('level costs grow by 1.25x and cumulative thresholds are consistent', () => {
  assert.deepEqual(getLevel(99), {
    level: 0,
    xpIntoLevel: 99,
    xpForNextLevel: 100,
    xpAtNextLevel: 100,
  })
  assert.deepEqual(getLevel(225), {
    level: 2,
    xpIntoLevel: 0,
    xpForNextLevel: 157,
    xpAtNextLevel: 382,
  })
})

test('module progress counts topics evenly and unlocks after the prior quiz passes', () => {
  const summary = summarizeProgress({
    completedLessonIds: ['m1l1', 'm1l2'],
    passedQuizIds: ['quiz-1'],
    totalXp: 100,
  })

  assert.equal(summary.modules[0].progress, 50)
  assert.equal(summary.modules[1].unlocked, true)
  assert.equal(summary.modules[2].unlocked, false)
  assert.equal(emptyProgress().version, 1)
})
