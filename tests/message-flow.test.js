import { test } from 'node:test'
import assert from 'node:assert/strict'
import { phrasing } from '../src/message-flow.js'

test('a cadência preserva palavras, acentos e emojis compostos nas duas vozes', () => {
  const words = ['Olá, ', '👩🏽‍💻 ', 'e-mail ', 'às ', '17:30. ', 'Café?', ' ☕']
  for (const key of ['leak', 'muza']) {
    const groups = phrasing(words, key, 1500)
    assert.equal(groups[0].at, 0)
    assert.deepEqual(groups.flatMap(({ start, end }) => words.slice(start, end)), words)
    assert.ok(groups.every(({ at }, i) => at < 1500 && (!i || at > groups[i - 1].at)))
    const delta = i => groups[i + 1].at - groups[i].at
    assert.ok(delta(4) > delta(2))
  }
})

test('respostas longas têm um número limitado de acentos e Muza usa blocos mais largos', () => {
  const words = Array(5000).fill('palavra ')
  const leak = phrasing(words, 'leak', 4100)
  const muza = phrasing(words, 'muza', 4100)
  assert.ok(leak.length <= 52 && muza.length < leak.length)
  assert.equal(muza.at(-1).end, words.length)
  assert.equal(leak.at(-1).end, words.length)
  assert.deepEqual(phrasing([], 'muza', 700), [])
  assert.deepEqual(phrasing(['Oi!'], 'leak', 700), [{ start: 0, end: 1, at: 0 }])
})
