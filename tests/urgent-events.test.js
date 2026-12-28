import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'

const mem = new DatabaseSync(':memory:')
mem.exec(`
  CREATE TABLE nb_urgent_messages (
    id INTEGER PRIMARY KEY, thread_id TEXT, role TEXT, kind TEXT, content TEXT, created_at TEXT
  );
  INSERT INTO nb_urgent_messages VALUES
    (1, 'one', 'visitor', NULL, '/carcosa', '2026-12-22T12:00:00Z'),
    (2, 'one', 'leak', 'agente', 'Vou chamar a Muza', '2026-12-22T12:00:01Z'),
    (3, 'one', 'leak', 'comando', '@muza', '2026-12-22T12:00:02Z'),
    (4, 'one', 'mikael', 'comando', '@leak', '2026-12-22T12:00:03Z'),
    (5, 'two', 'visitor', NULL, '@muza', '2026-12-22T12:00:04Z');
`)
function sql(strings, ...values) {
  const query = strings.join('?').replaceAll('public.', '')
    .replaceAll('id::text', 'CAST(id AS TEXT)').replace('?::bigint', 'CAST(? AS INTEGER)')
  return mem.prepare(query).all(...values)
}
mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  namedExports: { db: () => sql, ensureSchema: async () => {} },
})
mock.module(new URL('../api/_lib/auth.js', import.meta.url).href, {
  namedExports: { requireApiKey: async req => req.headers.authorization ? {} : { status: 401, error: 'Sem chave' } },
})
const { urgentEvents } = await import('../api/_lib/v1/urgent.js')
async function get(after, authorization = 'Bearer test') {
  const res = { setHeader() {}, end(data) { this.body = JSON.parse(data) } }
  await urgentEvents({ url: '/api/v1/urgent-events?after=' + after, method: 'GET', headers: { authorization } }, res)
  return res
}

test('eventos exigem autenticação e cursor inteiro não negativo', async () => {
  assert.equal((await get('0', '')).statusCode, 401)
  for (const cursor of ['-1', '1.2', 'abc', '9223372036854775808']) {
    assert.equal((await get(cursor)).statusCode, 400)
  }
})

test('eventos depois do cursor incluem somente visitante e @muza do Leak, sem conteúdo', async () => {
  const { body } = await get('1')
  assert.deepEqual(body, {
    events: [
      { event_id: '3', trigger_message_id: '3', type: 'muza_requested', thread_id: 'one', created_at: '2026-12-22T12:00:02Z' },
      { event_id: '5', trigger_message_id: '5', type: 'visitor', thread_id: 'two', created_at: '2026-12-22T12:00:04Z' },
    ],
    next_after: '5',
  })
  assert.deepEqual((await get(body.next_after)).body, { events: [], next_after: '5' })
})
