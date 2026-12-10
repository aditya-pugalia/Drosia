import { populateQuestions } from './quiz-questions.js'
import { LESSONS } from './quiz-content.js'
import { supabase } from './supabase.js'
import { addGuestAccountPrompt } from './guest-account.js'
import './guest-account.css'
import { shuffle } from './shuffle.js'
import { checkQuizQuestion, getProgressSummary, startQuizSession, submitQuiz } from './progress-service.js'
import { evaluateAchievements, takeNewlyEarned } from './achievements.js'
import { renderUnlocked } from './achievements-view.js'
import { readLabProgress } from './lab-progress.js'

async function initializeQuiz() {
  const quizId = location.pathname.match(/quiz-(\d+)\.html$/)?.[0]?.replace('.html', '')
  const questions = [...document.querySelectorAll('.question')]
  const resultScreen = document.querySelector('#result')
  addGuestAccountPrompt(resultScreen?.querySelector('.content'), supabase)
  const checked = {}

  function reviewLink(question) {
    const lessonId = question.dataset.lessonId
    if (!lessonId) return null
    const link = document.createElement('a')
    link.className = 'review-link'
    link.href = `lessons.html#${lessonId}s1`
    link.textContent = `Review lesson ${LESSONS[lessonId]}`
    return link
  }

  if (!quizId || !resultScreen || questions.length !== 5) {
    throw new Error('Quiz markup is incomplete or has an invalid quiz URL.')
  }

  document.body.classList.add('quiz-loading')
  questions[0].querySelector('h1').textContent = 'Loading your questions...'
  if (location.hash) location.replace('#q1')
  let previous = []
  try { previous = JSON.parse(localStorage.getItem('drosia.quiz-questions.' + quizId)) ?? [] } catch {}
  const session = await startQuizSession(quizId, previous)
  populateQuestions(questions, session.questions)
  try { localStorage.setItem('drosia.quiz-questions.' + quizId, JSON.stringify(session.questions.map((question) => question.id))) } catch {}
  const sessionReady = Promise.resolve(session.sessionId)
  document.body.classList.remove('quiz-loading')
  const retryLink = document.createElement('a')
  retryLink.className = 'quiz-retry'
  retryLink.href = quizId + '.html'
  retryLink.textContent = 'Try another set of questions'
  resultScreen.querySelector('.content').append(retryLink)

  // Preserve grading IDs when changing the display order.
  questions.forEach((question) => {
    const fieldset = question.querySelector('fieldset')
    const options = [...fieldset.querySelectorAll('.option')]
    for (const option of options) option.dataset.option = option.querySelector('kbd').textContent.trim()
    shuffle(options).forEach((option, position) => {
      option.querySelector('kbd').textContent = String.fromCharCode(65 + position)
      fieldset.append(option)
    })
  })

  questions.splice(0, questions.length, ...shuffle(questions))
  questions.forEach((question, position) => {
    resultScreen.before(question)
    question.id = `q${position + 1}`
    question.querySelector('.count').textContent = `${position + 1}/${questions.length}`
    const fill = question.querySelector('.bar span')
    fill.style.setProperty('--from', `${(position / questions.length) * 100}%`)
    fill.style.setProperty('--to', `${((position + 1) / questions.length) * 100}%`)
  })
  questions.forEach((question, position) => {
    question.querySelector('.next').setAttribute('href', `#${questions[position + 1]?.id ?? 'result'}`)
  })

  if (location.hash) location.replace(`#${questions[0].id}`)

  const optionId = (option) => option.dataset.option
  const optionLetter = (option) => option.querySelector('kbd').textContent.trim()

  function selectedOptions(question) {
    return [...question.querySelectorAll('fieldset input:checked')].map((input) => optionId(input.closest('.option')))
  }

  function showQuestionError(question, message) {
    const idleMessage = question.querySelector('.guide .idle')
    idleMessage.textContent = message
    idleMessage.classList.add('error-message')
  }

  for (const question of questions) {
    const checkInput = question.querySelector('.check input')
    const fields = [...question.querySelectorAll('fieldset input')]

    checkInput.addEventListener('change', async () => {
      if (!checkInput.checked || question.classList.contains('is-checked')) return

      const options = selectedOptions(question)
      if (!options.length) {
        checkInput.checked = false
        showQuestionError(question, 'Choose an answer before checking it.')
        return
      }

      const questionId = fields[0]?.name
      if (!questionId) {
        checkInput.checked = false
        showQuestionError(question, 'Something is wrong with this question. Try reloading the page.')
        return
      }

      question.classList.add('is-checking')
      checkInput.disabled = true

      try {
        const sessionId = await sessionReady
        const result = await checkQuizQuestion(quizId, sessionId, questionId, options)
        if (typeof result.correct !== 'boolean' || !Array.isArray(result.correctOptionIds)) {
          throw new Error('Something went wrong while checking your answer. Please try again.')
        }

        const locked = Array.isArray(result.selectedOptions) ? result.selectedOptions : options
        for (const input of fields) {
          input.checked = locked.includes(optionId(input.closest('.option')))
          input.disabled = true
          const label = input.closest('.option')
          const isRight = result.correctOptionIds.includes(optionId(label))
          if (isRight) label.classList.add('is-correct')
          if (input.checked && !isRight) label.classList.add('is-wrong')
          if (!input.checked && isRight) label.classList.add('is-missed')
          const tag = document.createElement('span')
          tag.className = 'tag'
          if (input.checked && isRight) tag.textContent = '✓ Your pick'
          else if (input.checked) tag.textContent = '✗ Your pick'
          else if (isRight) tag.textContent = '✓ Missed'
          if (tag.textContent) label.append(tag)
        }

        checked[questionId] = result.correct
        question.classList.toggle('is-correct', result.correct)
        question.classList.add('is-checked')
        renderFeedback(question, result, locked)
        const noMessage = question.querySelector('.guide .no')
        if (!result.correct) noMessage.textContent = 'Review the explanation before continuing.'
      } catch (error) {
        checkInput.checked = false
        checkInput.disabled = false
        showQuestionError(question, error.message || 'We couldn’t check this answer. Please try again.')
      } finally {
        question.classList.remove('is-checking')
      }
    })

    for (const field of fields) {
      field.addEventListener('change', () => {
        const idleMessage = question.querySelector('.guide .idle')
        idleMessage.classList.remove('error-message')
        idleMessage.textContent = question.querySelector('.hint').textContent
      })
    }
  }

  function renderFeedback(question, result, picked) {
    const options = [...question.querySelectorAll('.option')]
    const idOf = optionId
    const textOf = (option) => option.querySelector('span').textContent.trim()
    const correct = new Set(result.correctOptionIds)
    const multi = question.querySelector('fieldset input[type="checkbox"]') !== null
    const wrongPicks = options.filter((option) => picked.includes(idOf(option)) && !correct.has(idOf(option)))
    const missed = options.filter((option) => !picked.includes(idOf(option)) && correct.has(idOf(option)))

    const box = document.createElement('div')
    box.className = `feedback ${result.correct ? 'is-right' : 'is-wrong'}`
    box.setAttribute('role', 'status')

    const title = document.createElement('p')
    title.className = 'feedback-title'
    if (result.correct) {
      title.textContent = '✓ Correct!'
    } else if (multi) {
      const rightPicks = picked.filter((id) => correct.has(id)).length
      title.textContent = `✗ Not quite. You found ${rightPicks} of ${correct.size} correct answers`
    } else {
      title.textContent = '✗ Not quite'
    }
    box.append(title)

    if (!result.correct) {
      const list = document.createElement('ul')
      list.className = 'feedback-list'
      const line = (option, kind, text) => {
        const item = document.createElement('li')
        item.className = kind
        item.innerHTML = '<kbd></kbd><span><strong></strong> </span>'
        item.querySelector('kbd').textContent = optionLetter(option)
        item.querySelector('strong').textContent = kind === 'wrong' ? 'You picked' : multi ? 'You missed' : 'The right answer is'
        item.querySelector('span').append(`“${textOf(option)}”. ${text}`)
        list.append(item)
      }
      for (const option of wrongPicks) line(option, 'wrong', multi ? 'This option is incorrect and should be left unchecked.' : 'This isn’t the best answer.')
      for (const option of missed) line(option, 'missed', multi ? 'This option is also correct.' : '')
      box.append(list)

      if (multi) {
        const rule = document.createElement('p')
        rule.className = 'feedback-rule'
        rule.textContent = 'On “select all that apply” questions, select every correct answer and leave the incorrect options unchecked.'
        box.append(rule)
      }
    }

    if (result.explanation) {
      const why = document.createElement('p')
      why.className = 'feedback-why'
      why.innerHTML = '<strong>Why: </strong>'
      why.append(result.explanation)
      box.append(why)
    }

    const link = reviewLink(question)
    if (link && !result.correct) box.append(link)

    question.querySelector('fieldset').after(box)
    box.scrollIntoView({ block: 'nearest' })
  }

  function renderReview() {
    resultScreen.querySelector('.review')?.remove()
    const missed = questions.filter((question) => {
      const id = question.querySelector('fieldset input')?.name
      return checked[id] === false
    })
    if (!missed.length) return

    const box = document.createElement('div')
    box.className = 'review'
    const heading = document.createElement('p')
    heading.className = 'review-title'
    heading.textContent = missed.length === 1 ? 'Review this question' : `Review these ${missed.length}`
    const list = document.createElement('ol')
    for (const question of missed) {
      const item = document.createElement('li')
      const label = document.createElement('span')
      label.className = 'review-q'
      label.textContent = `Q${questions.indexOf(question) + 1}`
      const text = document.createElement('span')
      text.className = 'review-text'
      text.textContent = question.querySelector('h1').textContent
      item.append(label, text)
      const link = reviewLink(question)
      if (link) {
        link.textContent = `Lesson ${LESSONS[question.dataset.lessonId].split(" ")[0]}`
        link.setAttribute('aria-label', `Review lesson ${LESSONS[question.dataset.lessonId]}`)
        item.append(link)
      }
      list.append(item)
    }
    box.append(heading, list)
    resultScreen.querySelector('.content h1').after(box)
  }

  function showResult(result) {
    const correctCount = Array.isArray(result.correctQuestionIds)
      ? result.correctQuestionIds.length
      : Math.round((result.score / 100) * questions.length)
    resultScreen.querySelector('.score').textContent = `${correctCount} / ${questions.length}`
    const passed = result.passed
    resultScreen.querySelector('.content h1').textContent = passed ? 'Quiz passed!' : 'Keep practicing'
    resultScreen.querySelector('.count').textContent = passed ? '✓' : '↺'

    const message = resultScreen.querySelector('.guide p')
    if (passed) {
      const earned = result.xpAwarded ?? 0
      message.textContent = earned
        ? `You passed with ${result.score}%. You earned ${earned} XP!`
        : `You passed with ${result.score}%. You have already earned the XP for this quiz.`
    } else {
      message.textContent = `You scored ${result.score}%. You need at least 80% to unlock the next module.`
    }

    const moduleNumber = Number(quizId.slice(-1))
    const nextLink = resultScreen.querySelector('footer > .continue')
    if (passed && moduleNumber < 6) {
      nextLink.href = `lessons.html#m${moduleNumber + 1}l1s1`
      nextLink.textContent = 'Next module'
      nextLink.removeAttribute('aria-disabled')
    } else if (passed) {
      nextLink.href = 'd.html'
      nextLink.textContent = 'Finish course'
    } else {
      nextLink.href = `lessons.html#m${moduleNumber}l1s1`
      nextLink.textContent = 'Review this module'
      nextLink.setAttribute('aria-disabled', 'false')
    }

    if (result.totalXp !== undefined) {
      message.textContent += ` Total XP: ${result.totalXp} · Level ${result.level}.`
    }
    renderReview()
    location.hash = 'result'
  }

  // Badges are a bonus: a failure to load them never affects the quiz result.
  async function showNewBadges() {
    const summary = await getProgressSummary()
    const fresh = takeNewlyEarned(evaluateAchievements(summary, readLabProgress()))
    const content = resultScreen.querySelector('.content')
    renderUnlocked(content, fresh, content.querySelector('.source'))
  }

  let submitting = false
  let submitted = false
  for (const nextLink of document.querySelectorAll('.question .next')) {
    if (nextLink.getAttribute('href') !== '#result') continue

    nextLink.addEventListener('click', async (event) => {
      event.preventDefault()
      // A double click or a return to this screen must not submit the attempt twice.
      if (submitted) {
        location.hash = 'result'
        return
      }
      if (submitting) return
      const unchecked = questions.find((question) => !question.classList.contains('is-checked'))
      if (unchecked) {
        showQuestionError(unchecked, 'Check this answer before you submit the quiz.')
        location.hash = unchecked.id
        return
      }

      submitting = true
      nextLink.setAttribute('aria-disabled', 'true')
      try {
        const result = await submitQuiz(quizId, await sessionReady)
        submitted = true
        showResult(result)
        showNewBadges().catch(() => {})
      } catch (error) {
        showQuestionError(questions.at(-1), error.message || 'We couldn’t submit the quiz. Please try again.')
      } finally {
        submitting = false
        nextLink.removeAttribute('aria-disabled')
      }
    })
  }

}

initializeQuiz().catch((error) => {
  const first = document.querySelector('.question')
  first.querySelector('h1').textContent = 'We could not load this quiz'
  first.querySelector('.guide .idle').textContent = error.message || 'Please try again.'
  const retry = document.createElement('a')
  retry.className = 'quiz-retry'
  retry.href = location.pathname
  retry.textContent = 'Try loading again'
  first.querySelector('.content').append(retry)
})
