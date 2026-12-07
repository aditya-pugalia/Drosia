import { checkQuizQuestion, submitQuiz } from './progress-service.js'

const quizId = location.pathname.match(/quiz-(\d+)\.html$/)?.[0]?.replace('.html', '')
const questions = [...document.querySelectorAll('.question')]
const answers = {}
const resultScreen = document.querySelector('#result')

if (!quizId || !resultScreen || questions.length !== 5) {
  throw new Error('Quiz markup is incomplete or has an invalid quiz URL.')
}

function selectedOptions(question) {
  return [...question.querySelectorAll('fieldset input:checked')].map((input) =>
    input.closest('.option').querySelector('kbd').textContent.trim()
  )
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
      showQuestionError(question, 'Choose an answer before checking.')
      return
    }

    const questionId = fields[0]?.name
    if (!questionId) {
      checkInput.checked = false
      showQuestionError(question, 'This question is missing its identifier.')
      return
    }

    question.classList.add('is-checking')
    checkInput.disabled = true
    answers[questionId] = options

    try {
      const result = await checkQuizQuestion(quizId, questionId, options)
      if (typeof result.correct !== 'boolean' || !Array.isArray(result.correctOptionIds)) {
        throw new Error('The quiz service returned an invalid answer check.')
      }

      for (const input of fields) {
        input.disabled = true
        const label = input.closest('.option')
        const optionId = label.querySelector('kbd').textContent.trim()
        if (result.correctOptionIds.includes(optionId)) label.classList.add('is-correct')
        if (input.checked && !result.correctOptionIds.includes(optionId)) label.classList.add('is-wrong')
      }

      question.classList.toggle('is-correct', result.correct)
      question.classList.add('is-checked')
      const noMessage = question.querySelector('.guide .no')
      if (!result.correct) {
        const correctLabels = result.correctOptionIds.map((optionId) => {
          const label = [...question.querySelectorAll('.option')]
            .find((option) => option.querySelector('kbd').textContent.trim() === optionId)
          return label?.querySelector('span')?.textContent.trim()
        }).filter(Boolean)
        noMessage.textContent = `Not quite. Correct answer: ${correctLabels.join(' · ')}`
      }
    } catch (error) {
      checkInput.checked = false
      checkInput.disabled = false
      showQuestionError(question, error.message || 'Could not check this answer. Please try again.')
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

function showResult(result) {
  resultScreen.querySelector('.score').textContent = `${result.score} / ${questions.length}`
  const passed = result.passed
  resultScreen.querySelector('.content h1').textContent = passed ? 'Quiz passed!' : 'Keep practicing'
  resultScreen.querySelector('.count').textContent = passed ? '✓' : '↺'

  const message = resultScreen.querySelector('.guide p')
  if (passed) {
    const earned = result.xpAwarded ?? 0
    message.textContent = earned
      ? `You passed with ${result.score}%. You earned ${earned} XP!`
      : `You passed with ${result.score}%. Your quiz reward was already earned.`
  } else {
    message.textContent = `You scored ${result.score}%. Earn at least 80% to unlock the next module.`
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
  location.hash = 'result'
}

for (const nextLink of document.querySelectorAll('.question .next')) {
  if (nextLink.getAttribute('href') !== '#result') continue

  nextLink.addEventListener('click', async (event) => {
    event.preventDefault()
    if (questions.some((question) => !question.classList.contains('is-checked'))) {
      showQuestionError(questions.find((question) => !question.classList.contains('is-checked')), 'Check every answer before submitting the quiz.')
      return
    }

    nextLink.setAttribute('aria-disabled', 'true')
    try {
      const result = await submitQuiz(quizId, answers)
      showResult(result)
    } catch (error) {
      showQuestionError(questions.at(-1), error.message || 'Could not submit the quiz. Please try again.')
    } finally {
      nextLink.removeAttribute('aria-disabled')
    }
  })
}
