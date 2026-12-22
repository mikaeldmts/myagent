import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'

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

test('pendência continua contando depois da resposta da Groq e sai quando a Muza responde', async () => {
  const mem = new DatabaseSync(':memory:')
  mem.exec(`
    CREATE TABLE nb_urgent_threads (id text PRIMARY KEY, status text, updated_at text, created_at text);
    CREATE TABLE nb_urgent_messages (id integer PRIMARY KEY, thread_id text, role text, content text, created_at text);
    INSERT INTO nb_urgent_threads VALUES ('thread-1', 'open', '2026-12-22T12:00:00Z', '2026-12-22T12:00:00Z');
    INSERT INTO nb_urgent_messages VALUES (1, 'thread-1', 'visitor', '/carcosa preciso de ajuda', '2026-12-22T12:00:00Z');
    INSERT INTO nb_urgent_messages VALUES (2, 'thread-1', 'assistente', 'Qual é o seu nome?', '2026-12-22T12:00:05Z');
  `)

  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()
    if (text.startsWith('WITH last_mikael AS') && text.includes('FROM visitor v')) {
      const query = text
        .replace(/::int/g, '')
        .replace(/::uuid/g, '')
        .replace(/public\./g, '')
      return mem.prepare(query).all(...values)
    }
    throw new Error(`Unexpected SQL: ${text}`)
  }

  mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
    exports: { db: () => sql, ensureSchema: async () => {} },
  })
  mock.module(new URL('../api/_lib/auth.js', import.meta.url).href, {
    exports: { requireApiKey: async () => ({ ok: true }) },
  })
  const { default: handler } = await import('../api/_lib/v1/urgent.js')

  const res = fakeRes()
  await handler({ method: 'GET', url: '/api/v1/urgent', headers: {}, query: {} }, res)
  assert.equal(res.statusCode, 200)
  const data = JSON.parse(res.body)
  assert.equal(data.pending_count, 1)
  assert.equal(data.pending[0].thread_id, 'thread-1')
  assert.equal(data.pending[0].unanswered_count, 1)
  assert.ok(data.pending[0].preview.includes('/carcosa'))

  mem.exec(`
    INSERT INTO nb_urgent_messages VALUES
      (3, 'thread-1', 'mikael', 'Oi, aqui é a Muza', '2026-12-22T12:00:10Z')
  `)
  const res2 = fakeRes()
  await handler({ method: 'GET', url: '/api/v1/urgent', headers: {}, query: {} }, res2)
  assert.equal(res2.statusCode, 200)
  assert.equal(JSON.parse(res2.body).pending_count, 0)
})
