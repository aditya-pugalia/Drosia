import test from 'node:test'
import assert from 'node:assert/strict'
import { currentModuleIndex, getLevel, summarizeProgress } from './course.js'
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
  assert.equal(saveLocalQuizAttempt('quiz-1', { score: 60 }, 'session-a', storage).xpAwarded, 0)
  assert.equal(saveLocalQuizAttempt('quiz-1', { score: 80 }, 'session-b', storage).xpAwarded, 100)
  assert.equal(saveLocalQuizAttempt('quiz-1', { score: 100 }, 'session-c', storage).xpAwarded, 0)
  assert.equal(getLocalSummary(storage).totalXp, 100)
})

test('guest progress keeps attempt ids for claiming, never the answers', () => {
  const storage = createStorage()
  saveLocalQuizAttempt('quiz-2', { score: 80 }, 'session-a', storage)
  const saved = JSON.parse(storage.getItem())
  assert.deepEqual(saved.quizzes['quiz-2'].sessionIds, ['session-a'])
  assert.equal('bestAnswers' in saved.quizzes['quiz-2'], false)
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
  assert.deepEqual(summarizeProgress({}).modules.map((module) => module.unlocked), [true, false, false, false, false, false])
  assert.equal(emptyProgress().version, 1)
})

test('the current module is the first one whose quiz is not passed yet', () => {
  const at = (passedQuizIds) => currentModuleIndex(summarizeProgress({ passedQuizIds }).modules)
  assert.equal(at([]), 0)
  assert.equal(at(['quiz-1', 'quiz-2']), 2)
  assert.equal(at(['quiz-1', 'quiz-2', 'quiz-3', 'quiz-4', 'quiz-5', 'quiz-6']), 5)
})
