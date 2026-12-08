import { getProgressSummary, syncGuestProgress } from './progress-service.js'
import { supabase } from './supabase.js'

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

function renderDashboard(summary) {
  // write into the inner span: chrome.js keeps its canvas as a sibling, and
  // setting textContent on the bar itself would throw that canvas away
  const textOf = (selector) => {
    const bar = document.querySelector(selector)
    return bar.querySelector('.stat-text') ?? bar
  }
  const level = textOf('.level')
  const achievements = textOf('.achievements')
  const xpNeeded = summary.xpForNextLevel - summary.xpIntoLevel
  level.textContent = `Level ${summary.level} · ${summary.totalXp} XP · ${xpNeeded} XP to next level`
  achievements.textContent = `Lessons completed: ${summary.completedLessonCount}/${summary.totalLessonCount} · Quizzes passed: ${summary.passedQuizIds.length}/6`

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

    const message = `Pass Module ${module.number - 1}'s quiz with at least 80% to unlock this module.`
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
    setStatus(`Progress could not be synchronized: ${error.message}`, true)
    try {
      renderDashboard(await getProgressSummary())
    } catch (progressError) {
      setStatus(`Progress could not be loaded: ${progressError.message}`, true)
    }
  }
}

initialize()

const signOutButton = document.querySelector('#sign-out')
if (supabase && signOutButton) {
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) {
      setStatus(`Could not check sign-in status: ${error.message}`, true)
      return
    }
    signOutButton.hidden = !data.session
  }).catch((error) => setStatus(`Could not check sign-in status: ${error.message}`, true))

  signOutButton.addEventListener('click', async () => {
    signOutButton.disabled = true
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      window.location.reload()
    } catch (error) {
      signOutButton.disabled = false
      setStatus(`Could not sign out: ${error.message}`, true)
    }
  })
}
