export const promptChoices = {
  audience: { student: 'a ninth-grade student', researcher: 'a biology researcher' },
  task: { dna: 'explain DNA replication', biology: 'summarize all of biology' },
  format: { steps: 'five short numbered steps', essay: 'a detailed essay' },
}

export function reviewPrompt(choices) {
  if (Object.keys(promptChoices).some((key) => !Object.hasOwn(promptChoices[key], choices[key]))) {
    return { complete: false, feedback: 'Choose an audience, a task, and a format first.' }
  }
  const notes = []
  if (choices.audience !== 'student') notes.push('A researcher may need more technical detail than this student.')
  if (choices.task !== 'dna') notes.push('Keep the task focused on DNA replication instead of all of biology.')
  if (choices.format !== 'steps') notes.push('Short numbered steps fit a revision card better than an essay.')
  return {
    complete: true,
    matched: notes.length === 0,
    prompt: `Act as a biology tutor. For ${promptChoices.audience[choices.audience]}, ${promptChoices.task[choices.task]} in ${promptChoices.format[choices.format]}.`,
    feedback: notes.length ? notes.join(' ') : 'This fits the task: a clear audience, a specific topic, and a short format. You would still need to check the response against your notes.',
  }
}
