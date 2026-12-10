export const XP_PER_FIRST_PASS = 100
export const PASSING_SCORE = 80

export const MODULES = [
  { number: 1, quizId: 'quiz-1', lessonIds: ['m1l1', 'm1l2', 'm1l3', 'm1l4'], firstScreen: 'm1l1s1' },
  { number: 2, quizId: 'quiz-2', lessonIds: ['m2l1', 'm2l2', 'm2l3', 'm2l4'], firstScreen: 'm2l1s1' },
  { number: 3, quizId: 'quiz-3', lessonIds: ['m3l1', 'm3l2', 'm3l3', 'm3l4'], firstScreen: 'm3l1s1' },
  { number: 4, quizId: 'quiz-4', lessonIds: ['m4l1', 'm4l2', 'm4l3', 'm4l4'], firstScreen: 'm4l1s1' },
  { number: 5, quizId: 'quiz-5', lessonIds: ['m5l1', 'm5l2', 'm5l3', 'm5l4', 'm5l5'], firstScreen: 'm5l1s1' },
  { number: 6, quizId: 'quiz-6', lessonIds: ['m6l1', 'm6l2'], firstScreen: 'm6l1s1' },
]

export function getLevel(totalXp) {
  let level = 0
  let remainingXp = Math.max(0, Math.floor(totalXp))
  let nextLevelCost = 100
  let xpAtNextLevel = nextLevelCost

  while (remainingXp >= nextLevelCost) {
    remainingXp -= nextLevelCost
    level += 1
    nextLevelCost = Math.ceil(nextLevelCost * 1.25)
    xpAtNextLevel += nextLevelCost
  }

  const previousLevelThreshold = xpAtNextLevel - nextLevelCost
  return {
    level,
    xpIntoLevel: Math.max(0, Math.floor(totalXp) - previousLevelThreshold),
    xpForNextLevel: nextLevelCost,
    xpAtNextLevel,
  }
}

export function currentModuleIndex(modules) {
  const index = modules.findIndex((module) => !module.quizPassed)
  return index === -1 ? modules.length - 1 : index
}

export function summarizeProgress({ completedLessonIds = [], passedQuizIds = [], totalXp = 0, quizzes = {} }) {
  const completed = new Set(completedLessonIds)
  const passed = new Set(passedQuizIds)
  const modules = MODULES.map((module) => {
    const completedLessons = module.lessonIds.filter((lessonId) => completed.has(lessonId)).length
    return {
      ...module,
      completedLessons,
      progress: Math.round((completedLessons / module.lessonIds.length) * 100),
      unlocked: module.number === 1 || passed.has(`quiz-${module.number - 1}`),
      quizPassed: passed.has(module.quizId),
    }
  })

  return {
    modules,
    completedLessonIds: [...completed],
    passedQuizIds: [...passed],
    // Best score per quiz id, for achievements such as a perfect score.
    quizzes: Object.fromEntries(Object.entries(quizzes).map(([quizId, quiz]) => [quizId, { bestScore: quiz?.bestScore ?? 0 }])),
    completedLessonCount: completed.size,
    totalLessonCount: MODULES.reduce((total, module) => total + module.lessonIds.length, 0),
    totalXp,
    ...getLevel(totalXp),
  }
}
