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

const messages = [
  { id: 3, role: 'mikael', content: 'resposta antiga', created_at: '2026-12-22T12:00:00Z' },
  { id: 6, role: 'assistente', content: 'triagem nova', created_at: '2026-12-22T12:00:10Z' },
]

let muzaReplied = false

const sql = async (strings, ...values) => {
  const text = strings.join('?').replace(/\s+/g, ' ').trim()

  if (text.startsWith('SELECT key, value FROM public.nb_settings')) return []

  if (text.startsWith('SELECT t.id, t.status, t.lang')) {
    return [{ id: 't1', status: 'open', lang: 'pt', activated_after_id: 5, muza_replied: muzaReplied }]
  }

  if (text.startsWith('SELECT m.id, m.created_at <=') && text.includes('AS already')) return []

  if (text.startsWith('SELECT id, role, content, created_at FROM public.nb_urgent_messages')) {
    const [, after, cutoff] = values
    return messages.filter((m) => m.id > after && m.id > cutoff)
  }

  throw new Error(`Unexpected SQL: ${text}`)
}

mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  exports: { db: () => sql, ensureSchema: async () => {} },
})
const { default: handler } = await import('../api/chat-status.js')

test('polling devolve só mensagens posteriores à última ativação e avisa se a Muza já respondeu', async () => {
  const res = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '0' }, headers: {} }, res)
  assert.equal(res.statusCode, 200)
  const data = JSON.parse(res.body)
  assert.equal(data.urgent.muza_replied, false)
  assert.deepEqual(
    data.urgent.messages.map((m) => [m.id, m.role]),
    [[6, 'assistente']],
  )

  messages.push({ id: 7, role: 'mikael', content: 'Oi, aqui é a Muza', created_at: '2026-12-22T12:00:20Z' })
  muzaReplied = true
  const res2 = fakeRes()
  await handler({ method: 'GET', query: { urgent: 'conv-12345678', after: '6' }, headers: {} }, res2)
  const data2 = JSON.parse(res2.body)
  assert.equal(data2.urgent.muza_replied, true)
  assert.deepEqual(
    data2.urgent.messages.map((m) => [m.id, m.role]),
    [[7, 'mikael']],
  )
})
