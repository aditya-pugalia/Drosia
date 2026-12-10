// Badges and achievements are worked out from progress Drosia already records, so they need no storage of their own.
import { MODULES } from './course.js'

const MODULE_TITLES = [
  'Introduction to AI',
  'How AI Actually Works',
  'Exploring AI Tools',
  'Mastering AI Techniques',
  'Ethics, Safety and Responsibility',
  'The Future of AI',
]

export const SEEN_STORAGE_KEY = 'drosia.achievements.seen'

// Lessons in blues and greens, quizzes in purple and red, top honors in gold.
const ACHIEVEMENT_COLORS = {
  'first-lesson': 'var(--m5)',
  'ten-lessons': 'var(--m1)',
  'all-lessons': 'var(--m2)',
  'first-quiz': 'var(--m4)',
  'perfect-quiz': 'var(--m6)',
  'all-quizzes': 'var(--m3)',
  'level-3': 'var(--m4)',
  'lab-first': 'var(--m5)',
  'lab-all': 'var(--m6)',
}

function entry(fields, current, target) {
  return { ...fields, current: Math.min(current, target), target, earned: current >= target }
}

// summary comes from getProgressSummary(); lab from readLabProgress().
export function evaluateAchievements(summary, lab = { completed: [] }) {
  const lessons = summary.completedLessonCount ?? 0
  const totalLessons = summary.totalLessonCount ?? 0
  const passed = summary.passedQuizIds?.length ?? 0
  const perfect = Object.values(summary.quizzes ?? {}).filter((quiz) => quiz?.bestScore >= 100).length
  const missions = lab.completed?.length ?? 0

  const badges = MODULES.map((module, index) => {
    const progress = summary.modules?.[index]
    const done = (progress?.completedLessons ?? 0) + (progress?.quizPassed ? 1 : 0)
    return entry({
      id: `module-${module.number}`,
      kind: 'badge',
      title: MODULE_TITLES[index],
      description: `Finish every Module ${module.number} lesson and pass its quiz.`,
      mark: String(module.number).padStart(2, '0'),
      color: `var(--m${module.number})`,
      unit: 'steps',
    }, done, module.lessonIds.length + 1)
  })

  const achievements = [
    entry({ id: 'first-lesson', title: 'First steps', description: 'Complete your first lesson.', mark: '1', unit: 'lesson' }, lessons, 1),
    entry({ id: 'ten-lessons', title: 'Bookworm', description: 'Complete 10 lessons.', mark: '10', unit: 'lessons' }, lessons, 10),
    entry({ id: 'all-lessons', title: 'Every lesson', description: `Complete all ${totalLessons} lessons.`, mark: 'All', unit: 'lessons' }, lessons, totalLessons || 1),
    entry({ id: 'first-quiz', title: 'Quiz ready', description: 'Pass your first module quiz.', mark: '✓', unit: 'quiz' }, passed, 1),
    entry({ id: 'perfect-quiz', title: 'Perfect score', description: 'Score 100% on a module quiz.', mark: '100', unit: 'quiz' }, perfect, 1),
    entry({ id: 'all-quizzes', title: 'Graduate', description: `Pass all ${MODULES.length} module quizzes.`, mark: '6/6', unit: 'quizzes' }, passed, MODULES.length),
    entry({ id: 'level-3', title: 'Rising star', description: 'Reach level 3.', mark: 'L3', unit: 'levels' }, summary.level ?? 0, 3),
    entry({ id: 'lab-first', title: 'Lab rookie', description: 'Complete a Fly Lab mission.', mark: 'Lab', unit: 'mission' }, missions, 1),
    entry({ id: 'lab-all', title: 'Fly Lab badge', description: 'Complete all three Fly Lab missions.', mark: '★', unit: 'missions' }, missions, 3),
  ].map((achievement) => ({ ...achievement, kind: 'achievement', color: ACHIEVEMENT_COLORS[achievement.id] }))

  return [...badges, ...achievements]
}

// Returns badges earned since the last call on this device, and remembers them so each is announced once.
export function takeNewlyEarned(list, storage = globalThis.localStorage) {
  const earned = list.filter((item) => item.earned)
  let seen = []
  try {
    const saved = JSON.parse(storage?.getItem(SEEN_STORAGE_KEY))
    if (Array.isArray(saved)) seen = saved
  } catch {}
  const fresh = earned.filter((item) => !seen.includes(item.id))
  try {
    storage?.setItem(SEEN_STORAGE_KEY, JSON.stringify([...new Set([...seen, ...earned.map((item) => item.id)])]))
  } catch {}
  return fresh
}
