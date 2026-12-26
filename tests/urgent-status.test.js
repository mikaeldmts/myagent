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

const state = {
  pending: [],
  autoCloseThreads: [],
  inserted: 0,
  closed: 0,
}

const sql = async (strings, ...values) => {
  const text = strings.join('?').replace(/\s+/g, ' ').trim()
  if (text.startsWith('WITH last_msg AS (')) {
    return state.autoCloseThreads
  }
  if (
    text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind) SELECT') &&
    text.includes('WHERE EXISTS (')
  ) {
    state.inserted += 1
    return [{ id: 999 }]
  }
  if (text.startsWith("UPDATE public.nb_urgent_threads SET status = 'closed'")) {
    state.closed += 1
    return []
  }
  if (text.startsWith('WITH last_mikael AS') && text.includes('FROM triggers tr')) {
    return state.pending
  }
  throw new Error(`Unexpected SQL: ${text}`)
}

mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  namedExports: { db: () => sql, ensureSchema: async () => {} },
})
const { default: handler } = await import('../api/urgent-status.js')

test('rota pública mantém o formato e zera a pendência quando a thread volta ao Leak', async () => {
  state.pending = []
  state.autoCloseThreads = []
  state.inserted = 0
  state.closed = 0

  const res = fakeRes()
  await handler({ method: 'GET', headers: {} }, res)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(JSON.parse(res.body), { pending_count: 0, last_pending_at: null })

  state.pending = [
    { thread_id: 'secret-thread', last_pending_at: '2026-12-22T12:00:00.000Z', preview: 'conteúdo privado' },
    { thread_id: 'other-thread', last_pending_at: '2026-12-22T12:05:00.000Z', preview: 'outro' },
  ]
  const res2 = fakeRes()
  await handler({ method: 'GET', headers: {} }, res2)
  assert.equal(res2.statusCode, 200)
  const body2 = JSON.parse(res2.body)
  assert.deepEqual(Object.keys(body2).sort(), ['last_pending_at', 'pending_count'])
  assert.equal(body2.pending_count, 2)
  assert.equal(body2.last_pending_at, '2026-12-22T12:05:00.000Z')
  assert.equal(res2.body.includes('secret-thread'), false)
  assert.equal(res2.body.includes('conteúdo privado'), false)
})

test('rota pública encerra thread devolvida ao Leak e sem resposta do visitante, sem apagar', async () => {
  state.pending = []
  state.autoCloseThreads = [{ id: 'thread-1', lang: 'pt', last_message_id: 7 }]
  state.inserted = 0
  state.closed = 0

  const res = fakeRes()
  await handler({ method: 'GET', headers: {} }, res)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(JSON.parse(res.body), { pending_count: 0, last_pending_at: null })
  assert.equal(state.inserted, 1)
  assert.equal(state.closed, 1)
})
