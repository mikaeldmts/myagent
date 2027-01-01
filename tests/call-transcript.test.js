import test from 'node:test'
import assert from 'node:assert/strict'
import { playbackEcho, callSummary, repeatedHoldTurn } from '../src/call-transcript.js'
import { greeting, callEvent } from '../shared/voice.js'

test('filtra trechos de reprodução sem descartar respostas breves ou divergentes', () => {
  const line = 'Olá! Você quer **remarcar** a reunião?'
  assert.ok(playbackEcho('Você quer remarcar a reunião.', line))
  assert.equal(playbackEcho('A reunião', line), false)
  assert.equal(playbackEcho('Você quer remarcar a visita?', line), false)
})

test('resumo local evita comandos, avisos e saudação e preserva o autor', () => {
  const turns = [
    { role: 'user', content: callEvent.pt },
    { role: 'assistant', content: greeting.pt },
    { role: 'assistant', command: true, content: '@muza' },
    { role: 'assistant', systemNotice: true, content: 'Aviso' },
  ]
  assert.equal(callSummary(turns, 'pt'), '')
  turns.push({ role: 'user', content: 'Quero **marcar** uma reunião.' },
    { role: 'assistant', agentRole: 'muza', content: 'Claro! Temos horário na quinta.' })
  assert.equal(callSummary(turns, 'pt'), 'Resumo da chamada\nVocê · Quero marcar uma reunião.\nMuza · Temos horário na quinta.')
})

test('evita repetir transcrição consecutiva na espera sem bloquear fala nova ou texto digitado', () => {
  const last = { role: 'user', fromVoice: true, content: 'E aí' }
  assert.equal(repeatedHoldTurn('E AI!', last, 5000), true)
  assert.equal(repeatedHoldTurn('E aí, tudo bem?', last, 5000), false)
  assert.equal(repeatedHoldTurn('E aí', last, 46000), false)
  assert.equal(repeatedHoldTurn('E aí', { ...last, fromVoice: false }, 2000), false)
  assert.equal(repeatedHoldTurn('E aí', { ...last, role: 'assistant' }, 2000), false)
  assert.equal(repeatedHoldTurn('E aí', undefined, 2000), false)
})
