// Which Fly Lab missions this browser has finished. Kept in localStorage only:
// the lab sends nothing anywhere.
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
    // private browsing can refuse storage; the lab still works without it
  }
  return progress
}
