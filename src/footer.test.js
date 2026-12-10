import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { enableFooter } from './footer.js'

test('footer navigation preserves destinations and modified clicks', () => {
  for (const href of ['https://drosia.test/d.html', 'https://drosia.test/references.html#credits', 'https://drosia.test/auth.html']) {
    let click, destination
    const link = { href, target: '', hasAttribute: () => false, addEventListener: (_, callback) => { click = callback } }
    const root = { querySelectorAll: (selector) => selector.endsWith('.to-top') ? [] : [link] }
    enableFooter(root, { location: { assign: (url) => { destination = url } } })
    let prevented = false, stopped = false
    click({ button: 0, preventDefault: () => { prevented = true }, stopPropagation: () => { stopped = true } })
    assert.equal(destination, href)
    assert.ok(prevented && stopped)
    destination = undefined
    click({ button: 0, ctrlKey: true })
    assert.equal(destination, undefined)
  }
})

test('footer scrolls normal pages and delegates to the homepage scroll controller', () => {
  for (const handled of [false, true]) {
    let click
    let scrolled = false
    let focused = false
    const link = { addEventListener: (_name, callback) => { click = callback } }
    const root = {
      querySelectorAll: (selector) => selector.endsWith('.to-top') ? [link] : [],
      querySelector: () => ({ focus: (options) => { focused = options.preventScroll } }),
    }
    const view = {
      dispatchEvent: (event) => { assert.equal(event.type, 'drosia:scroll-top'); return !handled },
      scrollTo: ({ top, behavior }) => { assert.equal(top, 0); assert.equal(behavior, 'instant'); scrolled = true },
      matchMedia: () => ({ matches: true }),
    }
    enableFooter(root, view)
    let prevented = false
    click({ button: 0, preventDefault: () => { prevented = true } })
    assert.equal(prevented, true)
    assert.equal(scrolled, !handled)
    assert.equal(focused, true)
    prevented = false
    click({ button: 0, ctrlKey: true, preventDefault: () => { prevented = true } })
    assert.equal(prevented, false)
  }
})

test('the oversized footer wordmark never blocks clicks on the footer links', () => {
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8')
  const rule = css.match(/\.footer-mark \{([^}]*)\}/)[1]
  assert.match(rule, /pointer-events:\s*none/)
})

test('every footer links to existing pages and local section anchors', () => {
  for (const file of ['index.html', 'd.html', 'lab.html', 'references.html']) {
    const html = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    const footer = html.match(/<footer class="site-footer">([\s\S]*?)<\/footer>/)[1]
    for (const [link] of footer.matchAll(/<a\b[^>]*>/g)) {
      assert.ok(link.includes('data-no-transition'), `${file}: footer navigation must not wait for animations`)
    }
    for (const [, href] of footer.matchAll(/href="([^"]+)"/g)) {
      const [page, anchor] = href.split('#')
      const destination = page ? readFileSync(new URL(`../${page}`, import.meta.url), 'utf8') : html
      if (anchor) assert.ok(destination.includes(`id="${anchor}"`), `${file}: ${href}`)
    }
  }
})
