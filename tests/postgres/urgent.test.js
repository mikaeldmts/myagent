// Run separately against a new disposable local PostgreSQL database (see README).
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { neonConfig } from '@neondatabase/serverless'
import { db, ensureSchema } from '../../api/_lib/db.js'
import { newApiKey } from '../../api/_lib/auth.js'
import { urgentEscalateVisitor, urgentVisitorAction } from '../../api/_lib/urgent.js'
import ai, { runVisitorTool } from '../../api/ai.js'
import handler from '../../api/v1/[...slug].js'
import status from '../../api/urgent-status.js'

const { Pool } = createRequire(import.meta.url)('pg')
const host = process.env.PGHOST
assert.ok(host?.startsWith('/'), 'Use a local PostgreSQL Unix socket')
const pool = new Pool({ host, database: 'myagent_test' })
after(() => pool.end())
assert.equal((await pool.query("SELECT to_regclass('public.nb_urgent_threads') AS t")).rows[0].t, null,
  'Use a fresh myagent_test database')

// Keep Neon's parameter binding and transaction batches. Only replace its HTTP transport.
process.env.DATABASE_URL = 'postgres://postgres@localhost/myagent_test'
neonConfig.fetchFunction = async (_, { body }) => {
  const request = JSON.parse(body)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const results = []
    for (const { query, params } of request.queries || [request]) {
      const { fields, rows } = await client.query({ text: query, values: params, rowMode: 'array',
        types: { getTypeParser: () => (value) => value } })
      results.push({ fields, rows })
    }
    await client.query('COMMIT')
    return Response.json(request.queries ? { results } : results[0])
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

await ensureSchema()
const sql = db()
const key = newApiKey()
await sql`INSERT INTO public.nb_api_keys (name, prefix, key_hash) VALUES ('test', ${key.prefix}, ${key.hash})`
const auth = { authorization: `Bearer ${key.secret}` }
async function call(path, body, headers = auth) {
  const res = { setHeader() {}, end(data) { this.body = JSON.parse(data) } }
  await (path === 'status' ? status : handler)(
    { url: '/api/v1/' + path, method: body ? 'POST' : 'GET', body, headers }, res)
  return { status: res.statusCode, ...res.body }
}
const req = { headers: {} }
const visitor = (conversationId, text) => urgentVisitorAction(sql, req, { conversationId, text, lang: 'pt' })
async function activate(conversationId) {
  await urgentEscalateVisitor(sql, { headers: { 'x-real-ip': conversationId } }, { conversationId, text: 'Questão pública', lang: 'pt' })
  const [thread] = await sql`SELECT id FROM nb_urgent_threads WHERE conversation_id = ${conversationId}`
  return thread.id
}
const claim = (thread_id, trigger_message_id, worker_id) =>
  call('urgent-claim', { thread_id, trigger_message_id, worker_id })

test('eventos autenticados, paginação estrita e comandos de visitante sem efeito', async () => {
  assert.equal((await call('urgent-events', null, {})).status, 401)
  assert.equal((await call('urgent-events?after=-1')).status, 400)
  const id = await activate('events')
  const { events, next_after } = await call('urgent-events?after=0')
  assert.deepEqual(events.map(e => e.type), ['visitor', 'muza_requested'])
  assert.ok(BigInt(events[0].event_id) < BigInt(next_after))
  assert.deepEqual(Object.keys(events[0]).sort(), ['created_at','event_id','thread_id','trigger_message_id','type'])
  assert.equal((await claim(id, events[0].trigger_message_id, 'early')).status, 409)
  const won = await claim(id, events[1].trigger_message_id, 'old')
  assert.equal(won.status, 200)
  await visitor('events', '@leak @muza')
  const next = await call('urgent-events?after=' + next_after)
  assert.deepEqual(next.events.map(e => e.type), ['visitor'])
  assert.equal(next.events[0].thread_id, id)
  assert.deepEqual((await call('urgent-events?after=' + next.next_after)).events, [])
  assert.equal((await call('urgent', { thread_id: id, claim_token: won.claim_token, content: 'antiga' })).status, 409)
  const latest = await claim(id, next.events[0].trigger_message_id, 'new')
  assert.equal(latest.status, 200)
  assert.equal((await call('urgent', { thread_id: id, claim_token: latest.claim_token, content: 'Oi' })).status, 201)
  await visitor('events', 'Mais uma dúvida')
  const [event] = (await call('urgent-events?after=' + next.next_after)).events
  assert.equal((await claim(id, event.trigger_message_id, 'new')).status, 200)
  assert.equal((await call('urgent', { thread_id: id, content: 'Tudo certo. @leak' })).status, 201)
})

test('disputa real pelo claim, expiração, dois posts e encerramento sem exclusão', async () => {
  const id = await activate('race')
  const trigger = (await call('urgent?id=' + id)).messages.at(-1).id
  assert.equal((await call('status')).pending_count, 1)
  const claims = await Promise.all(['a','b'].map(worker => claim(id, trigger, worker)))
  assert.deepEqual(claims.map(r => r.status).sort(), [200,409])
  const token = claims.find(r => r.claimed).claim_token
  await sql`UPDATE nb_urgent_claims SET expires_at = now() - interval '1 minute' WHERE thread_id = ${id}`
  const replacement = await claim(id, trigger, 'c')
  assert.equal(replacement.status, 200)
  assert.notEqual(replacement.claim_token, token)
  const body = { thread_id: id, content: 'Resolvido. @leak', claim_token: replacement.claim_token }
  assert.equal((await call('urgent', { ...body, claim_token: token })).status, 409)
  const post = () => call('urgent', body, { ...auth, 'idempotency-key': id + ':' + trigger })
  const replies = await Promise.all([post(), post()])
  assert.deepEqual(replies.map(r => r.status).sort(), [200,201])
  assert.equal(replies[0].message.id, replies[1].message.id)
  assert.equal((await call('urgent', { ...body, idempotency_key: 'changed' })).status, 409)
  const messages = (await call('urgent?id=' + id)).messages
  assert.deepEqual(messages.filter(m => m.role === 'mikael').map(m => m.content), ['Resolvido.', '@leak'])
  assert.equal((await call('status')).pending_count, 0)
  await sql`UPDATE nb_urgent_claims SET expires_at = now() - interval '1 minute' WHERE thread_id = ${id}`
  assert.equal((await claim(id, trigger, 'late')).status, 409)
  assert.equal((await call('urgent?all=1')).threads.find(t => t.thread_id === id).pending, false)
  await sql`INSERT INTO nb_urgent_messages (thread_id, role, kind, content, created_at)
            VALUES (${id}, 'leak', 'agente', 'Mais alguma coisa?', now() - interval '31 minutes')`
  await Promise.all([call('status'), call('status')])
  const closed = await call('urgent?id=' + id)
  assert.equal(closed.thread.status, 'closed')
  assert.match(closed.messages.at(-1).content, /encerrar/)
  assert.equal(closed.messages.length, messages.length + 2)
})

test('duas devoluções simultâneas com chaves diferentes, uma só troca de agente', async () => {
  const id = await activate('return')
  const results = await Promise.all(['a','b'].map(idempotency_key =>
    call('urgent', { thread_id: id, content: '@leak', idempotency_key })))
  assert.deepEqual(results.map(r => r.status).sort(), [200,201])
  assert.equal((await call('urgent?id=' + id)).messages.filter(m => m.content === '@leak').length, 1)
})

test('registro salva 18:00Z e exibe 15:00 em Fortaleza', async () => {
  await runVisitorTool(sql, { tipo: 'agendamento', resumo: 'Reunião', quando: '2026-12-22t15:00:00' }, '', 'agenda')
  const [row] = await sql`SELECT a.due_at, n.body FROM nb_activities a JOIN nb_notes n USING (conversation_id)
                           WHERE a.conversation_id = 'agenda'`
  assert.equal(new Date(row.due_at).toISOString(), '2026-12-22T18:00:00.000Z')
  assert.match(row.body, /Quando: 22\/12\/2026 15:00/)
  assert.doesNotMatch(row.body, / UTC/)
})

test('cursor não pula transação em andamento e pagina sem repetir', async () => {
  const id = await activate('ordered-a')
  await activate('ordered')
  const { next_after } = await call('urgent-events')
  const client = await pool.connect()
  let writing
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(74126, 1)')
    await client.query("INSERT INTO nb_urgent_messages(thread_id, role, content) VALUES ($1, 'visitor', 'A')", [id])
    writing = visitor('ordered', 'B')
    // Verify that B actually waits, rather than assuming the two operations overlapped.
    let waiting = false
    for (let attempt = 0; attempt < 100 && !waiting; attempt++) {
      const result = await pool.query(`SELECT 1 FROM pg_locks WHERE locktype = 'advisory'
        AND classid = 74126 AND objid = 1 AND NOT granted`)
      waiting = result.rowCount > 0
      if (!waiting) await new Promise(resolve => setTimeout(resolve, 10))
    }
    assert.equal(waiting, true)
    assert.deepEqual((await call('urgent-events?after=' + next_after)).events, [])
  } finally {
    await client.query('COMMIT')
    client.release()
    await writing
  }
  await sql`INSERT INTO nb_urgent_messages(thread_id, role, content)
            SELECT ${id}, 'visitor', 'página' FROM generate_series(1, 99)`
  const first = await call('urgent-events?after=' + next_after)
  const second = await call('urgent-events?after=' + first.next_after)
  assert.equal(first.events.length, 100)
  assert.equal(second.events.length, 1)
  assert.ok(BigInt(second.next_after) > BigInt(first.next_after))
})

test('somente Idempotency-Key e um único verificador continuam funcionando', async () => {
  const id = await activate('single')
  const trigger = (await call('urgent?id=' + id)).messages.at(-1).id
  const reply = () => call('urgent', { thread_id: id, content: 'Uma resposta. @leak' },
    { ...auth, 'idempotency-key': id + ':' + trigger })
  const results = await Promise.all([reply(), reply()])
  assert.deepEqual(results.map(r => r.status).sort(), [200, 201])
  assert.equal(results[0].message.id, results[1].message.id)
  assert.equal((await claim(id, trigger, 'late')).status, 409)
  const { messages } = await call('urgent?id=' + id)
  assert.deepEqual(messages.filter(m => m.role === 'mikael').map(m => m.content), ['Uma resposta.', '@leak'])
})

test('ligação abre um único ciclo real e preserva claim, token e retorno', async () => {
  const headers = { host: 'localhost', origin: 'http://localhost', 'content-type': 'application/json', 'x-real-ip': 'call' }
  const start = async (fields = {}) => {
    const res = { setHeader() {}, end(value) { this.body = JSON.parse(value) } }
    await ai({ headers, method: 'POST', body: { visitor: true, conversation_id: 'voice-test', voice: 'start', ...fields } }, res)
    return { ...res.body, status: res.statusCode }
  }
  const first = await start()
  assert.equal(first.status, 200)
  assert.equal(first.command, '@muza')
  const [thread] = await sql`SELECT id FROM nb_urgent_threads WHERE conversation_id = 'voice-test'`
  const won = await claim(thread.id, first.command_message_id, 'voice')
  assert.equal(won.status, 200)
  const again = await start({ urgent_token: first.token })
  assert.equal(again.token, first.token)
  assert.equal(again.command, undefined)
  assert.equal((await call('urgent', { thread_id: thread.id, claim_token: won.claim_token, content: 'Atendi. @leak' })).status, 201)
  const next = await start({ urgent_token: first.token })
  assert.equal(next.token, first.token)
  assert.ok(next.command_message_id > first.command_message_id)
  const log = await sql`SELECT role, content FROM nb_urgent_messages WHERE thread_id = ${thread.id} ORDER BY id`
  assert.deepEqual(log.map(m => m.role), ['visitor','leak','leak','mikael','mikael','visitor','leak','leak'])
})

test('Whisper exige mesma origem, sessão válida, thread aberta e cota disponível', async t => {
  const original = process.env.GROQ_API_KEY
  process.env.GROQ_API_KEY = 'test-only'
  t.after(() => {
    if (original === undefined) delete process.env.GROQ_API_KEY
    else process.env.GROQ_API_KEY = original
  })
  const headers = { host: 'example.test', origin: 'https://example.test', 'content-type': 'application/json', 'x-real-ip': 'voice-stt' }
  async function request(fields, extra = {}) {
    const res = { setHeader() {}, end(data) { this.body = JSON.parse(data) } }
    const body = { visitor: true, conversation_id: 'voice-stt', lang: 'en', ...fields }
    await ai({ method: 'POST', headers: { ...headers, ...extra }, body }, res)
    return { status: res.statusCode, ...res.body }
  }
  const spy = t.mock.method(globalThis, 'fetch', async () => Response.json({ text: ' Hello there. ' }))
  assert.equal((await request({ voice: 'start' }, { origin: 'https://other.test' })).status, 403)
  const { token, session } = await request({ voice: 'start' })
  const wav = Buffer.alloc(32044)
  wav.write('RIFF')
  wav.write('WAVEfmt ', 8)
  wav.write('data', 36)
  for (const [at, v] of [[4,32036],[16,16],[20,65537],[24,16000],[28,32000],[32,1048578],[40,32000]]) wav.writeUInt32LE(v,at)
  const turn = { voice: 'transcribe', urgent_token: token, session, mime: 'audio/wav', audio: wav.toString('base64') }
  for (const changes of [{ session: null }, { session: { ...session, expires: 0 } }, { lang: 'pt' },
    { urgent_token: 'ABCD-EFGH' }, { conversation_id: 'evil-test' }]) {
    assert.equal((await request({ ...turn, ...changes })).status, 403)
  }
  assert.equal((await request({ ...turn, mime: 'video/mp4' })).status, 400)
  assert.equal(spy.mock.callCount(), 0)
  const transcript = await request(turn)
  assert.deepEqual(transcript, { status: 200, text: 'Hello there.' })
  const sent = await request({ urgent_token: token, messages: [{ role: 'user', content: transcript.text }] })
  assert.equal(sent.active_agent, 'muza')
  const [saved] = await sql`SELECT m.role, m.content FROM nb_urgent_messages m
    JOIN nb_urgent_threads t ON t.id = m.thread_id WHERE t.token = ${token} ORDER BY m.id DESC LIMIT 1`
  assert.deepEqual(saved, { role: 'visitor', content: 'Hello there.' })
  const [url, options] = spy.mock.calls[0].arguments
  assert.equal(url, 'https://api.groq.com/openai/v1/audio/transcriptions')
  assert.equal(options.body.get('model'), 'whisper-large-v3-turbo')
  assert.equal(options.body.get('language'), 'en')
  assert.equal(options.body.get('file').size, wav.length)
  spy.mock.mockImplementationOnce(async () => new Response('private error', { status: 500 }))
  assert.deepEqual(await request(turn), { status: 502, code: 'groq', error: 'Voice unavailable.' })
  const more = await Promise.all(Array.from({length: 9}, () => request(turn)))
  assert.equal(more.filter(r => r.status === 429).length, 1)
  assert.equal(spy.mock.callCount(), 10)
  await sql`UPDATE nb_urgent_threads SET status='closed' WHERE token=${token}`
  assert.equal((await request(turn)).status, 403)
  assert.equal((await request(turn)).status, 429)
  assert.equal(spy.mock.callCount(), 10)
})

test('recado autenticado assume uma conversa respondida sem consumir o próximo claim', async () => {
  const [thread] = await sql`INSERT INTO nb_urgent_threads (conversation_id) VALUES ('notice') RETURNING id`
  const id = thread.id
  await sql`INSERT INTO nb_urgent_messages(thread_id, role, content)
    VALUES (${id}, 'visitor', 'Oi'), (${id}, 'leak', 'Olá')`
  const body = { thread_id: id, content: 'Ele disse que já vem.', idempotency_key: 'a' }
  const send = (extra = {}) => call('urgent-notice', { ...body, ...extra })
  assert.equal((await call('urgent-notice', body, {})).status, 401)
  assert.equal((await send({ thread_id: '00000000-0000-0000-0000-000000000000' })).status, 404)
  assert.equal((await send({ content: 'x'.repeat(2001) })).status, 400)
  const notes = await Promise.all([send(), send()])
  assert.deepEqual(notes.map(n => n.status).sort(), [200, 201])
  assert.equal(notes[0].active_agent, 'muza')
  assert.equal(notes[0].message.role, 'mikael')
  const audit = await sql`SELECT k.name, m.created_at FROM nb_urgent_messages m
    JOIN nb_api_keys k ON k.id=m.notice_key_id WHERE thread_id=${id}`
  assert.equal(audit.length, 1)
  assert.equal(audit[0].name, 'test')
  assert.ok(audit[0].created_at)
  const pending = async () => (await call('urgent')).pending.some(t => t.thread_id === id)
  assert.equal(await pending(), false)
  await visitor('notice', 'Quando?')
  assert.equal(await pending(), true)
  const trigger = (await call('urgent?id=' + id)).messages.at(-1).id
  const won = await claim(id, trigger, 'vigia')
  assert.equal(won.status, 200)
  assert.equal((await send({ idempotency_key: 'b' })).status, 409)
  const reply = () => call('urgent', { thread_id: id, claim_token: won.claim_token, content: 'Agora.' })
  assert.deepEqual((await Promise.all([reply(), reply()])).map(r => r.status).sort(), [200, 201])
  const back = () => send({ content: 'Até logo. @leak', idempotency_key: 'c' })
  assert.equal((await back()).active_agent, 'leak')
  assert.equal((await back()).duplicate, true)
  assert.deepEqual((await call('urgent?id=' + id)).messages.slice(-3).map(m => m.content), ['Agora.', 'Até logo.', '@leak'])
  await sql`UPDATE nb_urgent_threads SET status='closed' WHERE id=${id}`
  assert.equal((await send()).status, 409)
})
