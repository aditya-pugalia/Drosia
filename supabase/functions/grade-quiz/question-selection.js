export function selectQuestions(bank, previousIds = [], random = Math.random) {
  const previous = new Set(Array.isArray(previousIds) ? previousIds.filter((id) => typeof id === 'string').slice(0, 5) : [])
  const selected = [...new Set(bank.map((question) => question.group))].map((group) => {
    const candidates = bank.filter((question) => question.group === group)
    const unseen = candidates.filter((question) => !previous.has(question.id))
    const pool = unseen.length ? unseen : candidates
    return pool[Math.floor(random() * pool.length)]
  })
  for (let i = selected.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[selected[i], selected[j]] = [selected[j], selected[i]]
  }
  return selected
}

export function publicQuestion(question) {
  return {
    id: question.id,
    prompt: question.prompt,
    options: question.options.map(({ id, text }) => ({ id, text })),
    multiple: question.correct.length > 1,
    lessonId: question.lessonId,
  }
}

export function scoreQuestions(questions, answers) {
  const correctQuestionIds = questions.filter((question) => {
    const selected = answers[question.id]
    return Array.isArray(selected) && new Set(selected).size === selected.length
      && selected.length === question.correct.length
      && selected.every((id) => question.correct.includes(id))
  }).map((question) => question.id)
  const score = Math.round(correctQuestionIds.length / questions.length * 100)
  return { score, passed: score >= 80, correctQuestionIds }
}
