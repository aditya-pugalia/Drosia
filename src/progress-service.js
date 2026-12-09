// Grading and XP are authoritative on the server; guest progress is cached locally.
import { getLevel, summarizeProgress } from './course.js'
import {
  clearLocalProgress,
  getLocalSummary,
  markLocalLessonComplete,
  readLocalProgress,
  saveLocalQuizAttempt,
} from './progress-store.js'
import { requireSupabase, supabase } from './supabase.js'

async function getCurrentUser() {
  if (!supabase) return null
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session?.user ?? null
}

async function invokeQuizFunction(body) {
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('grade-quiz', { body })
  if (error) {
    if (error.context instanceof Response) {
      const body = await error.context.clone().json().catch(() => null)
      if (body?.error) throw new Error(body.error)
    }
    throw error
  }
  if (!data || typeof data !== 'object') throw new Error('Something went wrong with the quiz service. Please try again.')
  return data
}

export async function startQuizSession(quizId, previousQuestionIds = []) {
  const result = await invokeQuizFunction({ action: 'start-quiz', quizId, previousQuestionIds, questionBankVersion: 1 })
  if (typeof result.sessionId !== 'string' || !Array.isArray(result.questions) || result.questions.length !== 5) {
    throw new Error('This quiz needs the updated quiz service. Please try again once it is available.')
  }
  return result
}

export async function checkQuizQuestion(quizId, sessionId, questionId, selectedOptions) {
  return invokeQuizFunction({
    action: 'check-question',
    quizId,
    sessionId,
    questionId,
    selectedOptions,
  })
}

export async function submitQuiz(quizId, sessionId) {
  const result = await invokeQuizFunction({ action: 'submit-quiz', quizId, sessionId })
  const user = await getCurrentUser()

  if (!user) {
    const localResult = saveLocalQuizAttempt(quizId, result, sessionId)
    const totalXp = getLocalSummary().totalXp
    return { ...result, xpAwarded: localResult.xpAwarded, totalXp, ...getLevel(totalXp) }
  }

  return result
}

export async function markLessonComplete(lessonId) {
  const user = await getCurrentUser()
  if (!user) {
    markLocalLessonComplete(lessonId)
    return
  }

  const client = requireSupabase()
  const { error } = await client
    .from('lesson_progress')
    .upsert(
      { user_id: user.id, lesson_id: lessonId, completed_at: new Date().toISOString() },
      { onConflict: 'user_id,lesson_id' },
    )
  if (error) throw error
}

async function readCloudSummary() {
  const client = requireSupabase()
  const [lessonsResult, attemptsResult, awardsResult] = await Promise.all([
    client.from('lesson_progress').select('lesson_id'),
    client.from('quiz_attempts').select('quiz_id,score,passed'),
    client.from('xp_awards').select('xp_amount'),
  ])
  for (const result of [lessonsResult, attemptsResult, awardsResult]) {
    if (result.error) throw result.error
  }

  const completedLessonIds = lessonsResult.data.map((row) => row.lesson_id)
  const bestScores = new Map()
  const passedQuizIds = new Set()
  for (const attempt of attemptsResult.data) {
    bestScores.set(attempt.quiz_id, Math.max(bestScores.get(attempt.quiz_id) ?? 0, attempt.score))
    if (attempt.passed) passedQuizIds.add(attempt.quiz_id)
  }

  return {
    completedLessonIds,
    passedQuizIds: [...passedQuizIds],
    quizzes: Object.fromEntries([...bestScores].map(([quizId, bestScore]) => [
      quizId,
      { bestScore, passed: passedQuizIds.has(quizId) },
    ])),
    totalXp: awardsResult.data.reduce((total, row) => total + row.xp_amount, 0),
  }
}

export async function getProgressSummary() {
  const user = await getCurrentUser()
  const rawProgress = user ? await readCloudSummary() : getLocalSummary()
  return summarizeProgress(rawProgress)
}

export async function syncGuestProgress() {
  const user = await getCurrentUser()
  if (!user) return

  const guestProgress = readLocalProgress()
  if (!guestProgress.completedLessons.length && !Object.keys(guestProgress.quizzes).length) return

  const client = requireSupabase()
  if (guestProgress.completedLessons.length) {
    const rows = guestProgress.completedLessons.map((lessonId) => ({
      user_id: user.id,
      lesson_id: lessonId,
      completed_at: new Date().toISOString(),
    }))
    const { error } = await client
      .from('lesson_progress')
      .upsert(rows, { onConflict: 'user_id,lesson_id' })
    if (error) throw error
  }

  const sessionIds = Object.values(guestProgress.quizzes).flatMap((quiz) => quiz.sessionIds ?? [])
  if (sessionIds.length) {
    await invokeQuizFunction({ action: 'claim-guest-sessions', sessionIds: sessionIds.slice(-60) })
  }

  clearLocalProgress()
}

