import { checkQuizQuestion, startQuizSession, submitQuiz } from './progress-service.js'

const quizId = location.pathname.match(/quiz-(\d+)\.html$/)?.[0]?.replace('.html', '')
const questions = [...document.querySelectorAll('.question')]
const resultScreen = document.querySelector('#result')
const checked = {}   // questionId -> true / false once checked

// Where each question is taught, so a wrong answer can point back to it.
const LESSONS = {
  m1l1: '1.1 What is AI?', m1l2: '1.2 Types of AI', m1l3: '1.3 AI Around Us', m1l4: '1.4 AI vs. Traditional Programming',
  m2l1: '2.1 How AI Processes Information', m2l2: '2.2 Training Machine Learning Models', m2l3: '2.3 Neural Networks and Deep Learning', m2l4: '2.4 How Generative AI Creates Content',
  m3l1: '3.1 AI Chatbots', m3l2: '3.2 AI as a Learning Tool', m3l3: '3.3 Image and Video Generation', m3l4: '3.4 AI Productivity Tools',
  m4l1: '4.1 Intro to Prompt Engineering', m4l2: '4.2 Writing Effective Prompts', m4l3: '4.3 Using AI for Academic Purposes', m4l4: '4.4 Improving and Refining Responses',
  m5l1: '5.1 Understanding AI Bias', m5l2: '5.2 Hallucinations and Misinformation', m5l3: '5.3 Privacy and Data Security', m5l4: '5.4 AI and Academic Integrity', m5l5: '5.5 Responsible AI Usage',
  m6l1: '6.1 The Future of AI Technology', m6l2: '6.2 AI and Future Careers',
}
const REVIEW = {
  'quiz-1': ['m1l1', 'm1l2', 'm1l2', 'm1l3', 'm1l4'],
  'quiz-2': ['m2l1', 'm2l2', 'm2l3', 'm2l3', 'm2l4'],
  'quiz-3': ['m3l1', 'm3l1', 'm3l2', 'm3l3', 'm3l4'],
  'quiz-4': ['m4l1', 'm4l2', 'm4l2', 'm4l3', 'm4l4'],
  'quiz-5': ['m5l1', 'm5l2', 'm5l3', 'm5l4', 'm5l5'],
  'quiz-6': ['m6l1', 'm6l1', 'm6l2', 'm6l2', 'm6l2'],
}
function reviewLink(questionIndex) {
  const lessonId = REVIEW[quizId]?.[questionIndex]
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

// ---------- shuffle: a new order of questions and answers on every visit ----------
// The grader knows each question by its input name (q1-q5) and each answer by
// the letter it has in the HTML (A-D). Those stay as data-question-index and
// data-option; only what the student sees is reordered and relettered.
function shuffle(items) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}

questions.forEach((question, index) => {
  question.dataset.questionIndex = index   // where it sits in the HTML, for REVIEW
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

// answers from a previous visit are gone, so always start at the first question
if (location.hash) location.replace(`#${questions[0].id}`)

// This visit is one attempt on the server. It locks in each answer as it is
// checked and grades only those, so the answer key never reaches this page.
const sessionReady = startQuizSession(quizId)
sessionReady.catch((error) => {
  showQuestionError(questions[0], error.message || 'We couldn’t start this quiz. Please reload the page.')
})

const optionId = (option) => option.dataset.option          // what the grader calls it
const optionLetter = (option) => option.querySelector('kbd').textContent.trim()   // what the student sees
const reviewIndex = (question) => Number(question.dataset.questionIndex)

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
      showQuestionError(question, 'Pick an answer before you check.')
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

      // the server grades the first answer it saw for this question, so show that one
      const locked = Array.isArray(result.selectedOptions) ? result.selectedOptions : options
      for (const input of fields) {
        input.checked = locked.includes(optionId(input.closest('.option')))
        input.disabled = true
        const label = input.closest('.option')
        const isRight = result.correctOptionIds.includes(optionId(label))
        if (isRight) label.classList.add('is-correct')
        if (input.checked && !isRight) label.classList.add('is-wrong')
        if (!input.checked && isRight) label.classList.add('is-missed')
        // say it in words too, so the feedback never depends on color alone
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
      if (!result.correct) noMessage.textContent = 'Not quite. Read the explanation above, then keep going.'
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

// Spells out a checked answer: which picks were wrong, which right answers
// were missed, why, and which lesson teaches it.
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
    for (const option of wrongPicks) line(option, 'wrong', multi ? 'This one isn’t correct, so leave it unchecked.' : 'This isn’t the best answer.')
    for (const option of missed) line(option, 'missed', multi ? 'This one is also correct.' : '')
    box.append(list)

    if (multi) {
      const rule = document.createElement('p')
      rule.className = 'feedback-rule'
      rule.textContent = 'On “select all that apply” questions, you have to pick every correct answer and none of the wrong ones.'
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

  const link = reviewLink(reviewIndex(question))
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
  heading.textContent = missed.length === 1 ? 'Review this one' : `Review these ${missed.length}`
  const list = document.createElement('ol')
  for (const question of missed) {
    const index = reviewIndex(question)   // its place in the HTML, which REVIEW follows
    const item = document.createElement('li')
    const label = document.createElement('span')
    label.className = 'review-q'
    label.textContent = `Q${questions.indexOf(question) + 1}`   // the number the student saw
    const text = document.createElement('span')
    text.className = 'review-text'
    text.textContent = question.querySelector('h1').textContent
    item.append(label, text)
    const link = reviewLink(index)
    if (link) {
      link.textContent = `Lesson ${LESSONS[REVIEW[quizId][index]].split(" ")[0]}`
      link.setAttribute('aria-label', `Review lesson ${LESSONS[REVIEW[quizId][index]]}`)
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
      : `You passed with ${result.score}%. You already got the XP for this quiz before.`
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

for (const nextLink of document.querySelectorAll('.question .next')) {
  if (nextLink.getAttribute('href') !== '#result') continue

  nextLink.addEventListener('click', async (event) => {
    event.preventDefault()
    // an unchecked question is on another screen: go there, so the message is seen
    const unchecked = questions.find((question) => !question.classList.contains('is-checked'))
    if (unchecked) {
      showQuestionError(unchecked, 'Check this answer before you submit the quiz.')
      location.hash = unchecked.id
      return
    }

    nextLink.setAttribute('aria-disabled', 'true')
    try {
      const result = await submitQuiz(quizId, await sessionReady)
      showResult(result)
    } catch (error) {
      showQuestionError(questions.at(-1), error.message || 'We couldn’t submit the quiz. Please try again.')
    } finally {
      nextLink.removeAttribute('aria-disabled')
    }
  })
}
