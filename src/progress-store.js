import { PASSING_SCORE, XP_PER_FIRST_PASS } from './course.js'

export const PROGRESS_STORAGE_KEY = 'drosia.learning-progress.v1'

export function emptyProgress() {
  return { version: 1, completedLessons: [], quizzes: {} }
}

function isProgress(value) {
  return value
    && value.version === 1
    && Array.isArray(value.completedLessons)
    && value.quizzes
    && typeof value.quizzes === 'object'
    && !Array.isArray(value.quizzes)
}

export function readLocalProgress(storage = globalThis.localStorage) {
  if (!storage) throw new Error('Local progress storage is not available in this browser.')
  const raw = storage.getItem(PROGRESS_STORAGE_KEY)
  if (!raw) return emptyProgress()

  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new Error('Saved progress could not be read. Clear this site’s local storage and try again.')
  }

  if (!isProgress(parsed)) {
    throw new Error('Saved progress has an unsupported format. Clear this site’s local storage and try again.')
  }

  return parsed
}

function writeLocalProgress(progress, storage = globalThis.localStorage) {
  if (!storage) throw new Error('Local progress storage is not available in this browser.')
  storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress))
}

export function markLocalLessonComplete(lessonId, storage = globalThis.localStorage) {
  const progress = readLocalProgress(storage)
  if (!progress.completedLessons.includes(lessonId)) {
    progress.completedLessons.push(lessonId)
    writeLocalProgress(progress, storage)
  }
  return progress
}

export function saveLocalQuizAttempt(quizId, result, answers, storage = globalThis.localStorage) {
  const progress = readLocalProgress(storage)
  const previous = progress.quizzes[quizId]
  const passed = result.score >= PASSING_SCORE
  const improved = !previous || result.score > previous.bestScore

  progress.quizzes[quizId] = {
    bestScore: improved ? result.score : previous.bestScore,
    passed: Boolean(previous?.passed || passed),
    bestAnswers: improved || (!previous?.passed && passed) ? answers : previous?.bestAnswers,
  }
  writeLocalProgress(progress, storage)

  return {
    xpAwarded: passed && !previous?.passed ? XP_PER_FIRST_PASS : 0,
    progress,
  }
}

export function clearLocalProgress(storage = globalThis.localStorage) {
  if (!storage) throw new Error('Local progress storage is not available in this browser.')
  storage.removeItem(PROGRESS_STORAGE_KEY)
}

export function getLocalSummary(storage = globalThis.localStorage) {
  const progress = readLocalProgress(storage)
  const passedQuizIds = Object.entries(progress.quizzes)
    .filter(([, quiz]) => quiz.passed)
    .map(([quizId]) => quizId)
  const totalXp = Object.values(progress.quizzes)
    .filter((quiz) => quiz.passed)
    .length * XP_PER_FIRST_PASS

  return {
    completedLessonIds: progress.completedLessons,
    passedQuizIds,
    totalXp,
    quizzes: progress.quizzes,
  }
}
