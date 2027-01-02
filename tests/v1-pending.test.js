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

test('pendência da Muza só conta com @muza sem resposta ou nova mensagem do visitante com a Muza à frente', async () => {
  const mem = new DatabaseSync(':memory:')
  mem.exec(`
    CREATE TABLE nb_urgent_threads (
      id text PRIMARY KEY, status text, lang text DEFAULT 'pt', updated_at text, created_at text,
      activated_after_id integer DEFAULT 0, active_agent text DEFAULT 'leak', needs_mikael integer DEFAULT 0
    );
    CREATE TABLE nb_urgent_messages (
      id integer PRIMARY KEY, thread_id text, role text, kind text, content text, created_at text, notice_key_id text
    );
    INSERT INTO nb_urgent_threads (id, status, updated_at, created_at, active_agent, needs_mikael)
      VALUES ('thread-1', 'open', '2026-12-22T12:00:00Z', '2026-12-22T12:00:00Z', 'muza', 0);
    INSERT INTO nb_urgent_messages (id, thread_id, role, kind, content, created_at) VALUES
      (1, 'thread-1', 'visitor', NULL, '/carcosa preciso de ajuda', '2026-12-22T12:00:00Z'),
      (2, 'thread-1', 'leak', 'agente', 'Vou chamar a Muza.', '2026-12-22T12:00:05Z'),
      (3, 'thread-1', 'leak', 'comando', '@muza', '2026-12-22T12:00:06Z');
  `)

  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()
    if (text.startsWith('WITH last_mikael AS') && text.includes('FROM triggers tr')) {
      const query = text
        .replace(/::int/g, '')
        .replace(/::uuid/g, '')
        .replace(/public\./g, '')
        .replace(/GREATEST\(/g, 'max(')
      return mem.prepare(query).all(...values)
    }
    throw new Error(`Unexpected SQL: ${text}`)
  }

  mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
    namedExports: { db: () => sql, ensureSchema: async () => {} },
  })
  mock.module(new URL('../api/_lib/auth.js', import.meta.url).href, {
    namedExports: { requireApiKey: async () => ({ ok: true }) },
  })
  const { default: handler } = await import('../api/_lib/v1/urgent.js')

  const getPending = async () => {
    const res = fakeRes()
    await handler({ method: 'GET', url: '/api/v1/urgent', headers: {}, query: {} }, res)
    assert.equal(res.statusCode, 200)
    return JSON.parse(res.body)
  }

  // Unanswered @muza from Leak: Muza pending.
  const first = await getPending()
  assert.equal(first.pending_count, 1)
  assert.equal(first.pending[0].thread_id, 'thread-1')
  assert.equal(first.pending[0].unanswered_count, 1)
  assert.ok(first.pending[0].preview.includes('/carcosa'))

  // Muza replied without @leak: waiting for the visitor, not pending.
  mem.exec(`
    INSERT INTO nb_urgent_messages (id, thread_id, role, kind, content, created_at) VALUES
      (4, 'thread-1', 'mikael', 'agente', 'Oi, aqui é a Muza', '2026-12-22T12:00:10Z');
  `)
  assert.equal((await getPending()).pending_count, 0)

  // New visitor message while Muza is still in front: pending again, new trigger.
  mem.exec(`
    INSERT INTO nb_urgent_messages (id, thread_id, role, kind, content, created_at) VALUES
      (5, 'thread-1', 'visitor', NULL, 'Continuo precisando', '2026-12-22T12:01:00Z');
  `)
  const again = await getPending()
  assert.equal(again.pending_count, 1)
  assert.equal(again.pending[0].unanswered_count, 1)
  assert.ok(again.pending[0].preview.includes('Continuo'))

  // Muza returns the thread to Leak with @leak: not a Muza pending thread.
  mem.exec(`
    INSERT INTO nb_urgent_messages (id, thread_id, role, kind, content, created_at) VALUES
      (6, 'thread-1', 'mikael', 'agente', 'Resolvi o seu caso.', '2026-12-22T12:02:00Z'),
      (7, 'thread-1', 'mikael', 'comando', '@leak', '2026-12-22T12:02:01Z');
    UPDATE nb_urgent_threads SET active_agent = 'leak' WHERE id = 'thread-1';
  `)
  assert.equal((await getPending()).pending_count, 0)

  // Visitor writes to Leak after the handoff: still not pending for Muza.
  mem.exec(`
    INSERT INTO nb_urgent_messages (id, thread_id, role, kind, content, created_at) VALUES
      (8, 'thread-1', 'visitor', NULL, 'Obrigado!', '2026-12-22T12:03:00Z');
  `)
  assert.equal((await getPending()).pending_count, 0)

  // New @muza from Leak opens a new pending cycle.
  mem.exec(`
    INSERT INTO nb_urgent_messages (id, thread_id, role, kind, content, created_at) VALUES
      (9, 'thread-1', 'leak', 'agente', 'Vou chamar a Muza de novo.', '2026-12-22T12:04:00Z'),
      (10, 'thread-1', 'leak', 'comando', '@muza', '2026-12-22T12:04:01Z');
    UPDATE nb_urgent_threads SET active_agent = 'muza' WHERE id = 'thread-1';
  `)
  const cycle = await getPending()
  assert.equal(cycle.pending_count, 1)
  assert.ok(cycle.pending[0].preview.includes('Obrigado'))
})
