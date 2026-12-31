import test from 'node:test'
import assert from 'node:assert/strict'
import { stagePresence } from '../src/chat-stage.js'

const initial = { chatEnabled: true, chatMessages: [{ role: 'user', content: '/carcosa @muza' }] }
const leak = { ...initial, urgentActive: true, urgentAgent: 'leak' }
const muza = { ...leak, urgentAgent: 'muza' }

test('somente o agente ativo do protocolo ocupa o palco', () => {
  assert.equal(stagePresence(initial).agent, 'leak')
  assert.equal(stagePresence({ ...initial, urgentAgent: 'muza' }).agent, 'leak')
  assert.equal(stagePresence({ ...leak, urgentMuzaPending: true }, 'muza').agent, 'leak')
  assert.deepEqual(stagePresence({ ...muza, urgentMuzaPending: true }, 'leak'),
    { agent: 'muza', motion: 'waiting', label: 'waitMuza' })
  assert.deepEqual(stagePresence(leak, 'muza'), { agent: 'leak', motion: 'idle', label: 'listening' })
})

test('processamento, voz e espera distinguem eventos reais', () => {
  assert.equal(stagePresence({ ...initial, chatBusy: true }, 'leak').motion, 'thinking')
  assert.equal(stagePresence({ ...muza, urgentBusy: true }).motion, 'executing')
  assert.equal(stagePresence({ ...muza, urgentMuzaPending: true }, 'muza').motion, 'speaking')
  assert.equal(stagePresence({ ...muza, urgentNeedsMikael: true, urgentMuzaPending: true }).label, 'waitingMikael')
  assert.equal(stagePresence({ ...initial, chatError: 'erro' }).motion, 'idle')
})

test('encerramento assenta a onda até a próxima mensagem', () => {
  const closed = { ...initial, chatMessages: [{ role: 'assistant', systemNotice: true, closed: true }] }
  assert.deepEqual(stagePresence(closed, 'leak'), { agent: 'leak', motion: 'done', label: 'closed' })
  assert.equal(stagePresence({ ...closed, chatBusy: true }).motion, 'thinking')
  assert.equal(stagePresence({ ...initial, chatEnabled: false }).label, 'pausedTitle')
})
