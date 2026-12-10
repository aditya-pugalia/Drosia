import { MODULES } from './course.js'
import { navigate } from './transition.js'
import { getProgressSummary, markLessonComplete, syncGuestProgress } from './progress-service.js'

const screens = [...document.querySelectorAll('.screen[id^="m"]')]
const statusMessage = document.createElement('p')
statusMessage.className = 'progress-message'
statusMessage.setAttribute('role', 'status')
statusMessage.setAttribute('aria-live', 'polite')
document.body.append(statusMessage)

function topicIdFromScreen(screenId) {
  return screenId.match(/^(m\d+l\d+)s\d+$/)?.[1] ?? null
}

function setStatus(message, isError = false) {
  statusMessage.textContent = message
  statusMessage.dataset.error = String(isError)
}

function renderCompletedTopics(summary) {
  const completed = new Set(summary.completedLessonIds)
  for (const dot of document.querySelectorAll('.progress .dot[href^="#m"]')) {
    const topicId = topicIdFromScreen(dot.getAttribute('href').slice(1))
    dot.classList.toggle('done', completed.has(topicId))
  }
}

async function initialize() {
  try {
    await syncGuestProgress()
    renderCompletedTopics(await getProgressSummary())
  } catch (error) {
    setStatus(`We couldn’t sync your progress: ${error.message}`, true)
    try {
      renderCompletedTopics(await getProgressSummary())
    } catch (progressError) {
      setStatus(`We couldn’t load your progress: ${progressError.message}`, true)
    }
  }
}

function shouldCompleteTopic(currentScreenId, targetHref) {
  const currentTopicId = topicIdFromScreen(currentScreenId)
  if (!currentTopicId) return null

  if (targetHref.startsWith('#')) {
    const nextTopicId = topicIdFromScreen(targetHref.slice(1))
    return nextTopicId && nextTopicId !== currentTopicId ? currentTopicId : null
  }

  const quizMatch = targetHref.match(/quiz-(\d+)\.html$/)
  if (!quizMatch) return null
  const moduleNumber = Number(quizMatch[1])
  const module = MODULES.find((item) => item.number === moduleNumber)
  return module?.lessonIds.at(-1) === currentTopicId ? currentTopicId : null
}

for (const link of document.querySelectorAll('a.continue[href]')) {
  link.addEventListener('click', async (event) => {
    const targetHref = link.getAttribute('href')
    if (!targetHref.startsWith('#') && !/^quiz-\d+\.html$/.test(targetHref)) return

    event.preventDefault()
    const currentScreen = document.querySelector('.screen:target') ?? screens[0]
    const lessonId = shouldCompleteTopic(currentScreen?.id ?? '', targetHref)
    try {
      if (lessonId) await markLessonComplete(lessonId)
    } catch (error) {
      // A failed save must not trap the learner on this screen.
      setStatus(`We couldn’t save your progress on this lesson: ${error.message}`, true)
    }
    if (targetHref.startsWith('#')) {
      window.location.hash = targetHref.slice(1)
    } else {
      navigate(targetHref)
    }
  })
}

initialize()
