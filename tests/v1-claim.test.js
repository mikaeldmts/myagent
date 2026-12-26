import test, { beforeEach, mock } from 'node:test'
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

const THREAD = '00000000-0000-4000-8000-000000000001'

let current = null

function setup(threadOverrides = {}) {
  const state = {
    now: Date.parse('2026-12-22T12:00:00Z'),
    seq: 1,
    threads: [
      {
        id: THREAD,
        status: 'open',
        lang: 'pt',
        active_agent: 'leak',
        needs_mikael: false,
        activated_after_id: 0,
        ...threadOverrides,
      },
    ],
    messages: [],
    claims: [],
  }
  const addMessage = (threadId, role, content, extra = {}) => {
    const row = {
      id: state.seq++,
      thread_id: threadId,
      role,
      content,
      kind: extra.kind ?? null,
      idempotency_key: extra.idempotency_key ?? null,
      created_ms: extra.created_ms ?? state.now,
    }
    state.messages.push(row)
    return row
  }
  const iso = (row) => new Date(row.created_ms).toISOString()

  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()

    if (text.startsWith('SELECT id, status FROM public.nb_urgent_threads WHERE id = ?')) {
      const thread = state.threads.find((t) => t.id === values[0])
      return thread ? [{ id: thread.id, status: thread.status }] : []
    }

    if (text.startsWith('SELECT id FROM public.nb_urgent_messages WHERE id = ? AND thread_id = ?')) {
      const row = state.messages.find((m) => m.id === values[0] && m.thread_id === values[1])
      return row ? [{ id: row.id }] : []
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_claims')) {
      const [threadId, triggerId, workerId, token, ttl] = values
      const existing = state.claims.find(
        (c) => c.thread_id === threadId && c.trigger_message_id === triggerId,
      )
      // Atomic upsert in the fake: no await between the check and the write.
      if (existing && existing.expires_ms > state.now) return []
      const next = {
        thread_id: threadId,
        trigger_message_id: triggerId,
        worker_id: workerId,
        claim_token: token,
        expires_ms: state.now + ttl * 1000,
      }
      if (existing) Object.assign(existing, next)
      else state.claims.push(next)
      return [
        {
          trigger_message_id: triggerId,
          worker_id: workerId,
          claim_token: token,
          expires_at: new Date(next.expires_ms).toISOString(),
        },
      ]
    }

    if (text.startsWith('SELECT worker_id, expires_at, GREATEST(0')) {
      const [threadId, triggerId] = values
      const claim = state.claims.find(
        (c) => c.thread_id === threadId && c.trigger_message_id === triggerId,
      )
      if (!claim) return []
      return [
        {
          worker_id: claim.worker_id,
          expires_at: new Date(claim.expires_ms).toISOString(),
          retry_after_seconds: Math.max(0, Math.ceil((claim.expires_ms - state.now) / 1000)),
        },
      ]
    }

    if (text.startsWith("SELECT id, status, COALESCE(active_agent, 'leak') AS active_agent")) {
      const thread = state.threads.find((t) => t.id === values[0])
      return thread ? [{ id: thread.id, status: thread.status, active_agent: thread.active_agent }] : []
    }

    if (text.startsWith('SELECT trigger_message_id, worker_id, expires_at, (expires_at > now()) AS valid')) {
      const [threadId, token] = values
      const claim = state.claims.find(
        (c) => c.thread_id === threadId && c.claim_token === token,
      )
      if (!claim) return []
      return [
        {
          trigger_message_id: claim.trigger_message_id,
          worker_id: claim.worker_id,
          expires_at: new Date(claim.expires_ms).toISOString(),
          valid: claim.expires_ms > state.now,
        },
      ]
    }

    if (text.startsWith('SELECT id, role, content, kind, created_at FROM public.nb_urgent_messages') && text.includes('idempotency_key = ?')) {
      const [threadId, key] = values
      const row = state.messages.find((m) => m.thread_id === threadId && m.idempotency_key === key)
      return row
        ? [{ id: row.id, role: row.role, content: row.content, kind: row.kind, created_at: iso(row) }]
        : []
    }

    if (text.startsWith('SELECT content FROM public.nb_urgent_messages') && text.includes('idempotency_key = ?')) {
      const [threadId, key] = values
      const row = state.messages.find((m) => m.thread_id === threadId && m.idempotency_key === key)
      return row ? [{ content: row.content }] : []
    }

    if (text.startsWith('SELECT id, lang, status, COALESCE(activated_after_id, 0)')) {
      const thread = state.threads.find((t) => t.id === values[0])
      return thread
        ? [
            {
              id: thread.id,
              lang: thread.lang,
              status: thread.status,
              activated_after_id: thread.activated_after_id,
              active_agent: thread.active_agent,
              needs_mikael: thread.needs_mikael,
            },
          ]
        : []
    }

    if (text.startsWith('SELECT (SELECT max(id) FROM public.nb_urgent_messages')) {
      const [threadId, muzaCmd, , leakCmd] = values
      const muzaIds = state.messages
        .filter((m) => m.thread_id === threadId && m.role === 'leak' && m.kind === 'comando' && m.content === muzaCmd)
        .map((m) => m.id)
      const leakIds = state.messages
        .filter((m) => m.thread_id === threadId && m.role === 'mikael' && m.kind === 'comando' && m.content === leakCmd)
        .map((m) => m.id)
      return [
        {
          muza_id: muzaIds.length ? Math.max(...muzaIds) : null,
          leak_id: leakIds.length ? Math.max(...leakIds) : null,
        },
      ]
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind, idempotency_key) VALUES')) {
      const [threadId, role, content, kind, key] = values
      if (state.messages.some((m) => m.thread_id === threadId && m.idempotency_key === key)) return []
      const row = addMessage(threadId, role, content, { kind, idempotency_key: key })
      return [{ id: row.id, role: row.role, content: row.content, created_at: iso(row) }]
    }

    if (text.startsWith('UPDATE public.nb_urgent_threads SET active_agent = ?')) {
      const [nextAgent, nextNeeds, status, threadId] = values
      const thread = state.threads.find((t) => t.id === threadId)
      if (thread) {
        thread.active_agent = nextAgent
        thread.needs_mikael = Boolean(nextNeeds)
        thread.status = status
      }
      return []
    }

    if (text.startsWith('UPDATE public.nb_urgent_threads SET admin_seen_at = now()')) {
      return []
    }

    throw new Error(`Unhandled SQL in claim test fake: ${text}`)
  }

  current = { state, sql, addMessage }
  return current
}

async function call(req) {
  const res = fakeRes()
  await handler(req, res)
  return res
}

function post(path, body, headers = {}) {
  return { method: 'POST', url: `/api/v1${path}`, headers, query: {}, body }
}

function claimReq(workerId, triggerId) {
  return post('/urgent-claim', { thread_id: THREAD, trigger_message_id: triggerId, worker_id: workerId })
}

mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  namedExports: { db: () => current.sql, ensureSchema: async () => {} },
})
mock.module(new URL('../api/_lib/auth.js', import.meta.url).href, {
  namedExports: { requireApiKey: async () => ({ ok: true }), requireAdmin: async () => ({ user: {} }) },
})
const { default: handler } = await import('../api/v1/[...slug].js')

function setupMuzaPending() {
  const env = setup({ active_agent: 'muza' })
  env.addMessage(THREAD, 'visitor', '/carcosa preciso de ajuda')
  const cmd = env.addMessage(THREAD, 'leak', '@muza', { kind: 'comando' })
  return { env, triggerId: cmd.id }
}

beforeEach(() => {
  current = null
})

test('dois claims simultâneos para a mesma thread/acionamento: exatamente um vence', async () => {
  const env = setup()
  env.addMessage(THREAD, 'visitor', '/carcosa oi')
  const cmd = env.addMessage(THREAD, 'leak', '@muza', { kind: 'comando' })

  const [a, b] = await Promise.all([call(claimReq('w1', cmd.id)), call(claimReq('w2', cmd.id))])
  assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 409])
  const winner = a.statusCode === 200 ? a : b
  const loser = a.statusCode === 200 ? b : a
  const won = JSON.parse(winner.body)
  const lost = JSON.parse(loser.body)

  assert.equal(won.claimed, true)
  assert.equal(won.thread_id, THREAD)
  assert.equal(won.trigger_message_id, cmd.id)
  assert.match(won.claim_token, /^[0-9a-f]{48}$/)
  assert.ok(won.expires_at)
  assert.equal(lost.claimed, false)
  assert.equal(lost.claim_token, undefined)
  assert.match(lost.error, /Já reivindicado/)
  assert.equal(env.state.claims.length, 1)

  // Unknown trigger message is rejected.
  const bad = await call(claimReq('w3', 999))
  assert.equal(bad.statusCode, 400)
})

test('claim vencido sem post expira; outro verificador reivindica e responde', async () => {
  const { env, triggerId } = setupMuzaPending()
  const first = await call(claimReq('w1', triggerId))
  assert.equal(first.statusCode, 200)
  const token1 = JSON.parse(first.body).claim_token

  env.state.now += 181 * 1000

  // The old claim cannot post after its expiry.
  const late = await call(
    post('/urgent', { thread_id: THREAD, content: 'Resolvi.\n@leak', claim_token: token1 }),
  )
  assert.equal(late.statusCode, 409)
  assert.equal(JSON.parse(late.body).code, 'claim_expired')
  assert.equal(env.state.messages.filter((m) => m.role === 'mikael').length, 0)

  const second = await call(claimReq('w2', triggerId))
  assert.equal(second.statusCode, 200)
  const won = JSON.parse(second.body)
  assert.equal(won.claimed, true)
  assert.notEqual(won.claim_token, token1)

  const posted = await call(
    post('/urgent', { thread_id: THREAD, content: 'Resolvi o caso.\n@leak', claim_token: won.claim_token }),
  )
  assert.equal(posted.statusCode, 201)
  assert.equal(JSON.parse(posted.body).command, '@leak')
  assert.equal(env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'agente').length, 1)
  assert.equal(
    env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'comando' && m.content === '@leak').length,
    1,
  )
  assert.equal(env.state.threads[0].active_agent, 'leak')
})

test('dois posts simultâneos com a mesma idempotency-key: uma mensagem da Muza e um único @leak', async () => {
  const { env, triggerId } = setupMuzaPending()
  const claimed = await call(claimReq('w1', triggerId))
  const token = JSON.parse(claimed.body).claim_token

  const body = {
    thread_id: THREAD,
    content: 'Resolvi o seu caso.\n@leak',
    claim_token: token,
    idempotency_key: 'reply-normal',
  }
  const [a, b] = await Promise.all([call(post('/urgent', body)), call(post('/urgent', body))])
  assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 201])
  assert.equal([a, b].filter((r) => JSON.parse(r.body).duplicate === true).length, 1)

  assert.equal(env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'agente').length, 1)
  assert.equal(
    env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'comando' && m.content === '@leak').length,
    1,
  )
  assert.equal(env.state.threads[0].active_agent, 'leak')

  // Retry after the first post returns the saved message and adds nothing.
  const retry = await call(post('/urgent', body))
  assert.equal(retry.statusCode, 200)
  assert.equal(JSON.parse(retry.body).duplicate, true)
  assert.equal(env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'agente').length, 1)
  assert.equal(env.state.messages.filter((m) => m.content === '@leak').length, 1)
})

test('novo @muza (ou nova mensagem do visitante) depois da resposta abre um novo ciclo de claim', async () => {
  const { env, triggerId } = setupMuzaPending()
  const first = await call(claimReq('w1', triggerId))
  const token1 = JSON.parse(first.body).claim_token
  const posted = await call(
    post('/urgent', {
      thread_id: THREAD,
      content: 'Resolvi o primeiro ponto.\n@leak',
      claim_token: token1,
      idempotency_key: 'cycle-1',
    }),
  )
  assert.equal(posted.statusCode, 201)

  env.addMessage(THREAD, 'visitor', 'Preciso resolver outro ponto do ecossistema.')
  env.addMessage(THREAD, 'leak', 'Esse ponto é complexo. Vou chamar a Muza de novo.', { kind: 'agente' })
  const newCmd = env.addMessage(THREAD, 'leak', '@muza', { kind: 'comando' })
  env.state.threads[0].active_agent = 'muza'

  const claimedAgain = await call(claimReq('w2', newCmd.id))
  assert.equal(claimedAgain.statusCode, 200)
  const won = JSON.parse(claimedAgain.body)
  assert.equal(won.claimed, true)
  assert.equal(won.trigger_message_id, newCmd.id)
  assert.notEqual(won.claim_token, token1)

  const second = await call(
    post('/urgent', {
      thread_id: THREAD,
      content: 'Resolvi o segundo ponto.\n@leak',
      claim_token: won.claim_token,
    }),
  )
  assert.equal(second.statusCode, 201)
  assert.equal(env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'agente').length, 2)
  assert.equal(env.state.messages.filter((m) => m.content === '@leak').length, 2)
})

test('devolver @leak duas vezes (com chaves diferentes) não cria dois @leak na thread', async () => {
  const { env, triggerId } = setupMuzaPending()
  const claimed = await call(claimReq('w1', triggerId))
  const token = JSON.parse(claimed.body).claim_token

  const first = await call(
    post('/urgent', { thread_id: THREAD, content: '@leak', claim_token: token, idempotency_key: 'handoff-1' }),
  )
  assert.equal(first.statusCode, 201)
  assert.equal(env.state.messages.filter((m) => m.content === '@leak').length, 1)

  const second = await call(
    post('/urgent', { thread_id: THREAD, content: '@leak', claim_token: token, idempotency_key: 'handoff-2' }),
  )
  assert.equal(second.statusCode, 200)
  assert.equal(JSON.parse(second.body).duplicate, true)
  assert.equal(JSON.parse(second.body).command, undefined)
  assert.equal(env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'comando' && m.content === '@leak').length, 1)
  assert.equal(env.state.messages.filter((m) => m.content === '@leak').length, 1)

  // A second reply text with @leak also does not add another @leak command.
  const third = await call(
    post('/urgent', {
      thread_id: THREAD,
      content: 'Tudo certo, devolvendo de novo.\n@leak',
      claim_token: token,
      idempotency_key: 'handoff-3',
    }),
  )
  assert.equal(third.statusCode, 201)
  assert.equal(JSON.parse(third.body).command, undefined)
  assert.equal(env.state.messages.filter((m) => m.role === 'mikael' && m.kind === 'comando' && m.content === '@leak').length, 1)
  assert.equal(env.state.messages.filter((m) => m.content === '@leak').length, 1)
})
