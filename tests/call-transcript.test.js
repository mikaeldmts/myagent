import test from 'node:test'
import assert from 'node:assert/strict'
import { playbackEcho, callSummary, needsReview } from '../src/call-transcript.js'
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

test('frases ambíguas pedem confirmação mesmo na primeira ocorrência e com pontuação diferente', () => {
  for (const text of ['E aí', 'E AI!', 'E aí, e aí!', 'Obrigado. Obrigado.', 'Obrigado.', 'OBRIGADA', 'Muito obrigado', 'Thank you!', 'Thanks for watching.']) {
    assert.equal(needsReview(text, 800), true, text)
  }
  for (const text of ['E aí, tudo bem?', 'Obrigado pela ajuda', 'Marcar visita', 'Thank you for your help']) {
    assert.equal(needsReview(text, 800), false, text)
  }
})

test('fala breve com pouca evidência sonora pede confirmação e preserva respostas diretas', () => {
  assert.equal(needsReview('Uma frase improvável', 200), true)
  for (const text of ['Sim!', 'Não.', 'Yes', 'No', 'OK']) assert.equal(needsReview(text, 250), false)
})
