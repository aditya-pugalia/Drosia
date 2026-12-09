import { reviewPrompt } from './prompt-practice-model.js'

const form = document.querySelector('#prompt-practice')
if (form) {
  const preview = form.querySelector('output')
  const feedback = form.querySelector('[role="status"]')
  form.addEventListener('change', () => {
    feedback.textContent = ''
    preview.textContent = ''
  })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    const result = reviewPrompt(Object.fromEntries(new FormData(form)))
    preview.textContent = result.prompt ?? ''
    feedback.textContent = result.feedback
  })
  form.addEventListener('reset', () => {
    preview.textContent = ''
    feedback.textContent = ''
  })
}
