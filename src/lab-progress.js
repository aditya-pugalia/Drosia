const KEY = 'drosia-fly-lab'
export const MISSION_COUNT = 3

export function readLabProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    const completed = Array.isArray(saved?.completed) ? saved.completed.filter(Number.isInteger) : []
    return { completed: [...new Set(completed)].sort() }
  } catch {
    return { completed: [] }
  }
}

export function completeMission(number) {
  const progress = readLabProgress()
  if (!progress.completed.includes(number)) progress.completed.push(number)
  progress.completed.sort()
  try {
    localStorage.setItem(KEY, JSON.stringify(progress))
  } catch {
  }
  return progress
}
