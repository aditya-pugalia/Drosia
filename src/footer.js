export function enableFooter(root = document, view = window) {
  for (const link of root.querySelectorAll('.site-footer a[href]:not(.to-top)')) {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      if (link.target === '_blank' || link.hasAttribute('download')) return
      event.preventDefault()
      event.stopPropagation()
      view.location.assign(link.href)
    })
  }
  for (const link of root.querySelectorAll('.site-footer .to-top')) {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      const handled = !view.dispatchEvent(new CustomEvent('drosia:scroll-top', { cancelable: true }))
      if (!handled) {
        view.scrollTo({ top: 0, behavior: view.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
      }
      root.querySelector('.site-header a, .app-bar a, main a')?.focus({ preventScroll: true })
    })
  }
}
