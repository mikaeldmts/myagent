import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')

test('home link sits next to the audio toggle and points to datazeromi', () => {
  const toolsMatch = main.match(/function langSwitchHTML\(\)[\s\S]*?\n\}/)
  assert.ok(toolsMatch, 'rail tools block must exist')
  const block = toolsMatch[0]
  const toggleAt = block.indexOf('audioToggleHTML()')
  const homeAt = block.indexOf('homeLinkHTML()')
  assert.ok(toggleAt >= 0, 'audio toggle must be in the block')
  assert.ok(homeAt > toggleAt, 'home link must come right after the audio toggle')
  const home = main.match(/function homeLinkHTML\(\)[\s\S]*?\n\}/)[0]
  assert.match(home, /class="ot-home-link"/)
  assert.match(home, /href="https:\/\/datazeromi\.vercel\.app"/)
})

test('home link has localized accessible labels', () => {
  assert.match(main, /home:\s*'Ir para o site principal'/)
  assert.match(main, /home:\s*'Go to the main site'/)
  assert.match(main, /title="\$\{esc\(t\('home'\)\)\}"\s+aria-label="\$\{esc\(t\('home'\)\)\}"/)
})

test('home link shares the round button style of the audio toggle', () => {
  assert.match(css, /\.ot-audio-toggle,\s*\.ot-home-link\s*\{/)
  assert.match(css, /\.ot-home-link \.icon\s*\{/)
})
