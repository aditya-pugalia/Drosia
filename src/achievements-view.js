import './achievements.css'
import { badgeSvg } from './badge-art.js'

function token(item, size = '') {
  const mark = document.createElement('span')
  mark.className = `ach-token ${size}`.trim()
  mark.dataset.kind = item.kind
  mark.dataset.earned = String(item.earned)
  mark.setAttribute('aria-hidden', 'true')
  mark.innerHTML = badgeSvg(item)
  return mark
}

const stateText = (item) => (item.earned ? 'Earned' : `${item.current} of ${item.target} ${item.unit}`)

// A compact row of every badge: earned ones in color, locked ones outlined.
export function renderBadgeStrip(list, element) {
  element.replaceChildren(...list.map((item) => {
    const entry = document.createElement('li')
    entry.title = `${item.title}: ${item.description} (${stateText(item)})`
    const label = document.createElement('span')
    label.className = 'ach-sr'
    label.textContent = `${item.title}, ${item.earned ? 'earned' : 'locked'}`
    entry.append(token(item), label)
    return entry
  }))
}

function listItem(item) {
  const entry = document.createElement('li')
  entry.className = 'ach-item'
  entry.dataset.earned = String(item.earned)
  const copy = document.createElement('div')
  const title = document.createElement('p')
  title.className = 'ach-title'
  title.textContent = item.title
  const description = document.createElement('p')
  description.className = 'ach-description'
  description.textContent = item.description
  copy.append(title, description)
  const state = document.createElement('span')
  state.className = 'ach-state'
  state.textContent = stateText(item)
  entry.append(token(item, 'is-large'), copy, state)
  return entry
}

let dialog = null
// A dialog listing every badge with what it takes to earn it.
export function openAchievementsDialog(list) {
  if (!dialog) {
    dialog = document.createElement('dialog')
    dialog.className = 'ach-dialog'
    dialog.setAttribute('aria-labelledby', 'ach-dialog-title')
    dialog.innerHTML = `
      <div class="ach-dialog-head">
        <h2 id="ach-dialog-title">Badges & achievements</h2>
        <button type="button" class="ach-close" aria-label="Close">✕</button>
      </div>
      <p class="ach-count"></p>
      <h3>Module badges</h3>
      <ul class="ach-list" data-kind="badge"></ul>
      <h3>Achievements</h3>
      <ul class="ach-list" data-kind="achievement"></ul>`
    dialog.querySelector('.ach-close').addEventListener('click', () => dialog.close())
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close() })
    document.body.append(dialog)
  }
  const earned = list.filter((item) => item.earned).length
  dialog.querySelector('.ach-count').textContent = `${earned} of ${list.length} earned`
  for (const group of dialog.querySelectorAll('.ach-list')) {
    group.replaceChildren(...list.filter((item) => item.kind === group.dataset.kind).map(listItem))
  }
  dialog.showModal()
}

// A short notice for badges that were just earned.
export function showAchievementToast(fresh) {
  if (!fresh.length) return
  document.querySelector('.ach-toast')?.remove()
  const toast = document.createElement('div')
  toast.className = 'ach-toast'
  toast.setAttribute('role', 'status')
  const title = document.createElement('p')
  title.className = 'ach-toast-title'
  title.textContent = fresh.length === 1 ? 'New badge earned' : `${fresh.length} new badges earned`
  const names = document.createElement('div')
  names.className = 'ach-toast-badges'
  for (const item of fresh.slice(0, 4)) {
    const name = document.createElement('span')
    name.append(token(item), item.title)
    names.append(name)
  }
  if (fresh.length > 4) names.append(`and ${fresh.length - 4} more`)
  toast.append(title, names)
  document.body.append(toast)
  setTimeout(() => toast.classList.add('is-leaving'), 6000)
  setTimeout(() => toast.remove(), 6600)
}

// Inline list of badges just earned, for the quiz result screen.
export function renderUnlocked(container, fresh, before = null) {
  container.querySelector('.ach-unlocked')?.remove()
  if (!fresh.length) return
  const box = document.createElement('div')
  box.className = 'ach-unlocked'
  const title = document.createElement('p')
  title.className = 'ach-toast-title'
  title.textContent = fresh.length === 1 ? 'Badge unlocked' : 'Badges unlocked'
  const names = document.createElement('div')
  names.className = 'ach-toast-badges'
  for (const item of fresh) {
    const name = document.createElement('span')
    name.append(token(item), item.title)
    names.append(name)
  }
  box.append(title, names)
  container.insertBefore(box, before?.parentNode === container ? before : null)
}
