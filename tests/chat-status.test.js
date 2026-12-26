import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

function fakeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(key, value) {
      this.headers[key] = value
    },
    end(chunk) {
      this.body = String(chunk || '')
    },
  }
}

let threadStatus = 'open'
let activeAgent = 'muza'
let needsMikael = false
let agentBusy = true
let muzaPending = true

const messages = [
  { id: 4, role: 'leak', content: 'Vou chamar a Muza.', kind: 'agente', created_at: '2026-12-22T12:00:00Z' },
  { id: 6, role: 'leak', content: '@muza', kind: 'comando', created_at: '2026-12-22T12:00:05Z' },
  { id: 7, role: 'muza', content: 'Aqui é a Muza.', kind: 'agente', created_at: '2026-12-22T12:00:20Z' },
]

const sql = async (strings, ...values) => {
  const text = strings.join('?').replace(/\s+/g, ' ').trim()

  if (text.startsWith('SELECT key, value FROM public.nb_settings')) return []

  if (text.startsWith('SELECT t.id, t.status, t.lang,')) {
    return [{ id: 't1', status: threadStatus, lang: 'pt', activated_after_id: 0, muza_replied: false }]
  }

  if (text.startsWith('SELECT id, status, lang,')) {
    return [
      {
        id: 't1',
        status: threadStatus,
        lang: 'pt',
        activated_after_id: 0,
        active_agent: activeAgent,
        needs_mikael: needsMikael,
      },
    ]
  }

  if (text.startsWith('SELECT id, role, content, kind, created_at FROM public.nb_urgent_messages')) {
    const [, after, cutoff] = values
    return messages.filter((m) => m.id > after && m.id > cutoff)
  }

  throw new Error(`Unexpected SQL: ${text}`)
}

mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  namedExports: { db: () => sql, ensureSchema: async () => {} },
})
mock.module(new URL('../api/_lib/urgent.js', import.meta.url).href, {
  namedExports: {
    cleanConversationId: (value) => String(value ?? '').trim(),
    cleanUrgentToken: (value) => String(value ?? '').trim(),
    urgentWatchdog: async () => null,
    urgentAutoClose: async () => 0,
    urgentAgentBusy: async () => agentBusy,
    urgentMuzaPending: async () => muzaPending,
  },
})
const { default: handler } = await import('../api/chat-status.js')

test('polling devolve comandos e respostas dos agentes com o agente ativo e o estado de atividade', async () => {
  const res = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '0' }, headers: {} }, res)
  assert.equal(res.statusCode, 200)
  const data = JSON.parse(res.body)
  assert.equal(data.urgent.active, true)
  assert.equal(data.urgent.active_agent, 'muza')
  assert.equal(data.urgent.needs_mikael, false)
  assert.equal(data.urgent.agent_busy, true)
  assert.equal(data.urgent.muza_pending, true)
  assert.deepEqual(
    data.urgent.messages.map((m) => [m.id, m.role, m.kind, m.content]),
    [
      [4, 'leak', 'agente', 'Vou chamar a Muza.'],
      [6, 'leak', 'comando', '@muza'],
      [7, 'muza', 'agente', 'Aqui é a Muza.'],
    ],
  )

  const res2 = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '6' }, headers: {} }, res2)
  const data2 = JSON.parse(res2.body)
  assert.deepEqual(
    data2.urgent.messages.map((m) => [m.id, m.role]),
    [[7, 'muza']],
  )
})

test('polling mostra que Muza chamou o Mikael e que a conversa foi encerrada automaticamente', async () => {
  activeAgent = 'muza'
  needsMikael = true
  agentBusy = false
  messages.push({
    id: 8,
    role: 'muza',
    content: '@mikael',
    kind: 'comando',
    created_at: '2026-12-22T12:00:30Z',
  })
  const res = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '7' }, headers: {} }, res)
  const data = JSON.parse(res.body)
  assert.equal(data.urgent.needs_mikael, true)
  assert.equal(data.urgent.agent_busy, false)
  assert.equal(data.urgent.messages[0].kind, 'comando')
  assert.equal(data.urgent.messages[0].content, '@mikael')

  threadStatus = 'closed'
  agentBusy = false
  const res2 = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '8' }, headers: {} }, res2)
  const data2 = JSON.parse(res2.body)
  assert.equal(data2.urgent.active, false)
  assert.equal(data2.urgent.status, 'closed')
  assert.equal(data2.urgent.active_agent, 'leak')
})

test('polling marca muza_pending como falso depois da resposta da Muza', async () => {
  threadStatus = 'open'
  activeAgent = 'muza'
  needsMikael = false
  agentBusy = false
  muzaPending = false
  const res = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '0' }, headers: {} }, res)
  assert.equal(res.statusCode, 200)
  const data = JSON.parse(res.body)
  assert.equal(data.urgent.active_agent, 'muza')
  assert.equal(data.urgent.muza_pending, false)
  assert.equal(data.urgent.agent_busy, false)
})
