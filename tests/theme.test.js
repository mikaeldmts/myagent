import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const script = readFileSync(new URL('../public/theme.js', import.meta.url), 'utf8')

function loadTheme({ dark = false, saved, blocked = false } = {}) {
  const system = new EventTarget()
  system.matches = dark
  const window = {
    matchMedia(query) {
      assert.equal(query, '(prefers-color-scheme: dark)')
      return system
    },
  }
  const document = new EventTarget()
  const meta = { 'meta[name="color-scheme"]': {}, 'meta[name="theme-color"]': {} }
  document.documentElement = { dataset: {} }
  document.querySelector = selector => meta[selector]
  const localStorage = {
    getItem(key) {
      if (blocked) throw new Error('Storage blocked')
      assert.equal(key, 'nb_ot_theme')
      return saved ?? null
    },
    setItem(key, value) {
      if (blocked) throw new Error('Storage blocked')
      assert.equal(key, 'nb_ot_theme')
      saved = value
    },
  }
  runInNewContext(script, { window, document, localStorage, Event, requestAnimationFrame: fn => fn() })
  return {
    theme: () => document.documentElement.dataset.theme,
    scheme: () => meta['meta[name="color-scheme"]'].content,
    saved: () => saved,
    toggle: window.toggleLeakTheme,
    changeSystem(dark) {
      system.matches = dark
      system.dispatchEvent(new Event('change'))
    },
  }
}

test('a primeira visita acompanha o sistema sem salvar uma escolha manual', () => {
  const page = loadTheme()
  assert.equal(page.theme(), 'light')
  page.changeSystem(true)
  assert.equal(page.theme(), 'dark')
  assert.equal(page.scheme(), 'dark')
  assert.equal(page.saved(), undefined)
  assert.equal(loadTheme({ dark: true, saved: 'invalid' }).theme(), 'dark')
})

test('alternância persiste entre visitas e prevalece sobre o sistema', () => {
  const page = loadTheme({ dark: true })
  page.toggle()
  assert.equal(page.theme(), 'light')
  assert.equal(page.saved(), 'light')
  const next = loadTheme({ dark: true, saved: page.saved() })
  assert.equal(next.theme(), 'light')
  next.toggle()
  next.changeSystem(false)
  assert.equal(next.theme(), 'dark')
  assert.equal(next.saved(), 'dark')
  assert.equal(loadTheme({ saved: next.saved() }).theme(), 'dark')
})

test('com armazenamento bloqueado a escolha funciona na página atual', () => {
  const page = loadTheme({ dark: false, blocked: true })
  assert.equal(page.theme(), 'light')
  page.toggle()
  assert.equal(page.theme(), 'dark')
  assert.equal(page.saved(), undefined)
})
