import { MISSION_COUNT, readLabProgress } from './lab-progress.js'
import { getProgressSummary, syncGuestProgress } from './progress-service.js'
import { currentModuleIndex } from './course.js'
import { supabase } from './supabase.js'
import { addGuestAccountPrompt } from './guest-account.js'
import './guest-account.css'
import { setupTour } from './tour.js'
import { evaluateAchievements, takeNewlyEarned } from './achievements.js'
import { openAchievementsDialog, renderBadgeStrip, showAchievementToast } from './achievements-view.js'

addGuestAccountPrompt(document.querySelector('.left'), supabase)

const status = document.querySelector('#dashboard-status')
const cards = [...document.querySelectorAll('#deck .card')]

function setStatus(message, isError = false) {
  status.textContent = message
  status.dataset.error = String(isError)
}

function addLessonStatus(link, complete) {
  const item = link.closest('li')
  if (!item) return
  item.classList.toggle('lesson-complete', complete)

  let state = item.querySelector('.lesson-state')
  if (!state) {
    state = document.createElement('span')
    state.className = 'lesson-state'
    state.setAttribute('aria-hidden', 'true')
    item.append(state)
  }
  state.textContent = complete ? 'Complete' : 'Not started'
}

let achievements = []
const badgesButton = document.querySelector('#badges-all')
badgesButton?.addEventListener('click', () => openAchievementsDialog(achievements))

function renderAchievements(summary) {
  const strip = document.querySelector('#badge-strip')
  if (!strip) return
  achievements = evaluateAchievements(summary, readLabProgress())
  renderBadgeStrip(achievements, strip)
  const earned = achievements.filter((item) => item.earned).length
  document.querySelector('[data-figure="badges"]').textContent = `${earned}/${achievements.length}`
  badgesButton.disabled = false
  showAchievementToast(takeNewlyEarned(achievements))
}

function renderDashboard(summary) {
  renderAchievements(summary)
  const figure = (name, value) => {
    const element = document.querySelector(`[data-figure="${name}"]`)
    if (element) element.textContent = value
  }
  const xpNeeded = summary.xpForNextLevel - summary.xpIntoLevel
  figure('level', summary.level)
  figure('xp', summary.totalXp)
  figure('lessons', `${summary.completedLessonCount}/${summary.totalLessonCount}`)
  figure('quizzes', `${summary.passedQuizIds.length}/6`)
  figure('next', `${xpNeeded} XP to level ${summary.level + 1}`)
  const share = summary.xpForNextLevel ? summary.xpIntoLevel / summary.xpForNextLevel : 0
  document.querySelector('.meter')?.style.setProperty('--p', Math.min(Math.max(share, 0), 1))

  const current = currentModuleIndex(summary.modules)
  for (const [index, card] of cards.entries()) card.classList.toggle('is-current', index === current)
  document.dispatchEvent(new CustomEvent('deck:focus', { detail: { index: current } }))

  for (const [index, card] of cards.entries()) {
    const module = summary.modules[index]
    if (!module) continue

    const completed = new Set(summary.completedLessonIds)
    const lessonLinks = [...card.querySelectorAll('a[href^="lessons.html#m"]')]
    for (const link of lessonLinks) {
      const lessonId = link.getAttribute('href').match(/#(m\d+l\d+)s\d+$/)?.[1]
      addLessonStatus(link, completed.has(lessonId))
    }

    let progress = card.querySelector('.module-progress')
    if (!progress) {
      progress = document.createElement('p')
      progress.className = 'module-progress'
      card.querySelector('p')?.after(progress)
    }
    progress.textContent = `Lessons ${module.completedLessons}/${module.lessonIds.length} complete · Module quiz ${module.quizPassed ? 'passed' : 'not passed'}`

    card.classList.toggle('module-locked', !module.unlocked)
    if (module.unlocked) continue

    const message = `Get at least 80% on the Module ${module.number - 1} quiz to unlock this module.`
    let lockMessage = card.querySelector('.module-lock-message')
    if (!lockMessage) {
      lockMessage = document.createElement('p')
      lockMessage.className = 'module-lock-message'
      lockMessage.setAttribute('role', 'status')
      card.append(lockMessage)
    }
    lockMessage.textContent = message
    for (const link of card.querySelectorAll('a')) {
      link.setAttribute('aria-disabled', 'true')
      link.addEventListener('click', (event) => {
        event.preventDefault()
        setStatus(message)
      })
    }
  }
}

async function initialize() {
  try {
    await syncGuestProgress()
    renderDashboard(await getProgressSummary())
  } catch (error) {
    setStatus(`We couldn’t sync your progress: ${error.message}`, true)
    try {
      renderDashboard(await getProgressSummary())
    } catch (progressError) {
      setStatus(`We couldn’t load your progress: ${progressError.message}`, true)
    }
  }
}

initialize()

const labProgress = document.querySelector('#lab-progress')
if (labProgress) {
  const done = readLabProgress().completed.length
  if (done === MISSION_COUNT) labProgress.textContent = 'Badge earned · all missions complete'
  else if (done) labProgress.textContent = `${done} of ${MISSION_COUNT} missions complete · keep going`
  // Fly Lab is for signed-in learners only.
  supabase?.auth.getSession().then(({ data }) => {
    if (!data.session) labProgress.textContent = `Sign in to start · ${MISSION_COUNT} missions`
  }).catch(() => {})
}


setupTour({
  id: 'site',
  delay: 1200,
  steps: [
    {
      title: 'Welcome to Drosia',
      text: 'Drosia teaches you how AI works through short lessons, quizzes and a hands-on lab. Here’s a quick look around your dashboard.',
    },
    {
      target: '#deck',
      title: 'Six modules',
      text: 'Each card is a module. Scroll or swipe on the cards to move between them. Open a lesson to read it, then score at least 80% on the <strong>module quiz</strong> to unlock the next module.',
    },
    {
      target: '.lab-card',
      title: 'Fly Lab',
      text: 'Train a real neural network to teach Tre the fruit fly which fruit is safe, then find and fix the bias in its data. It has three missions and takes about 10 minutes.',
    },
    {
      target: '.stats',
      title: 'Your progress',
      text: 'Lessons and quizzes earn XP. Your level, XP and progress toward the next level show up here.',
    },
    {
      target: '.badges',
      title: 'Badges',
      text: 'You earn badges for milestones like your first lesson, passing quizzes and finishing Fly Lab missions. Press <strong>See all</strong> to see every badge and how to get it.',
    },
    {
      target: '[data-tour-start]',
      title: 'Need a refresher?',
      text: 'Press <strong>Tutorial</strong> any time to replay this tour. Fly Lab has its own tutorial too.',
    },
  ],
})
