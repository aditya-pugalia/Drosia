export function validateQuestions(questions) {
  if (!Array.isArray(questions) || questions.length !== 5 || new Set(questions.map((question) => question?.id)).size !== 5) {
    throw new Error('The quiz service returned an incomplete set of questions.')
  }
  for (const question of questions) {
    if (!question || !/^q\d+$/.test(question.id) || typeof question.prompt !== 'string'
      || !/^m\d+l\d+$/.test(question.lessonId) || typeof question.multiple !== 'boolean'
      || !Array.isArray(question.options) || question.options.length !== 4
      || new Set(question.options.map((option) => option?.id)).size !== 4
      || question.options.some((option) => !option || !/^[A-D]$/.test(option.id) || typeof option.text !== 'string')) {
      throw new Error('The quiz service returned an invalid question.')
    }
  }
  return questions
}

export function populateQuestions(screens, questions) {
  validateQuestions(questions)
  screens.forEach((screen, index) => {
    const question = questions[index]
    screen.dataset.lessonId = question.lessonId
    screen.querySelector('h1').textContent = question.prompt
    screen.querySelector('.hint').textContent = question.multiple ? 'Select all that apply' : 'Choose one'
    screen.querySelector('.guide .idle').textContent = 'Choose your answer, then check it.'
    const fieldset = screen.querySelector('fieldset')
    fieldset.replaceChildren()
    for (const option of question.options) {
      const label = document.createElement('label')
      label.className = 'option'
      const input = document.createElement('input')
      input.type = question.multiple ? 'checkbox' : 'radio'
      input.name = question.id
      input.autocomplete = 'off'
      const letter = document.createElement('kbd')
      letter.textContent = option.id
      const text = document.createElement('span')
      text.textContent = option.text
      label.append(input, letter, text)
      fieldset.append(label)
    }
  })
}
