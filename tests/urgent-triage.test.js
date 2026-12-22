import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  LEAK_INTERVENTION_PROMPT,
  TRIAGE_SYSTEM_PROMPT,
  URGENT_MUZA_WAIT_MS,
  URGENT_TRIAGE_LIMIT,
  triageHistory,
  urgentTexts,
  urgentThreadByToken,
  urgentVisitorAction,
  urgentWatchdog,
} from '../api/_lib/urgent.js'

function createFakeDb() {
  const state = {
    now: Date.parse('2026-12-22T12:00:00Z'),
    seq: 1,
    threadSeq: 1,
    threads: [],
    messages: [],
    hits: [],
    settings: [],
  }

  const addMessage = (threadId, role, content, extra = {}) => {
    const row = {
      id: state.seq++,
      thread_id: threadId,
      role,
      content,
      kind: extra.kind ?? null,
      reply_to_id: extra.reply_to_id ?? null,
      created_ms: extra.created_ms ?? state.now,
    }
    state.messages.push(row)
    return row
  }

  const addThread = (overrides = {}) => {
    const thread = {
      id: `00000000-0000-4000-8000-${String(state.threadSeq++).padStart(12, '0')}`,
      conversation_id: 'conv-12345678',
      token: 'ABCD-EFGH',
      lang: 'pt',
      status: 'open',
      context: '',
      activated_after_id: 0,
      created_ms: state.now,
      ...overrides,
    }
    state.threads.push(thread)
    return thread
  }

  const createdIso = (row) => new Date(row.created_ms).toISOString()

  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()

    if (text.includes('WITH counts AS') && text.includes('INSERT INTO public.nb_urgent_messages')) {
      const [threadId, cutoff, , reply, limit, , cutoff2] = values
      const total = state.messages.filter(
        (m) => m.thread_id === threadId && m.role === 'assistente' && m.kind === 'triagem' && m.id > cutoff,
      ).length
      const muzaReplied = state.messages.some(
        (m) => m.thread_id === threadId && m.role === 'mikael' && m.id > cutoff2,
      )
      if (muzaReplied || total >= limit) return []
      const row = addMessage(threadId, 'assistente', reply, { kind: 'triagem' })
      return [{ id: row.id }]
    }

    if (text.startsWith('SELECT m.id, m.created_at <=') && text.includes('AS already')) {
      const [waitMs, threadId] = values
      const visitors = state.messages.filter((m) => m.thread_id === threadId && m.role === 'visitor')
      const lastVisitor = visitors[visitors.length - 1]
      if (!lastVisitor) return []
      return [
        {
          id: lastVisitor.id,
          due: state.now - lastVisitor.created_ms >= waitMs,
          unanswered: !state.messages.some(
            (m) => m.thread_id === threadId && m.role === 'mikael' && m.id > lastVisitor.id,
          ),
          already: state.messages.some(
            (m) =>
              m.thread_id === threadId &&
              m.kind === 'acompanhamento' &&
              m.reply_to_id === lastVisitor.id,
          ),
        },
      ]
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind, reply_to_id)')) {
      const [threadId, content, replyTo] = values
      const answered = state.messages.some(
        (m) => m.thread_id === threadId && m.role === 'mikael' && m.id > replyTo,
      )
      const duplicate = state.messages.some(
        (m) =>
          m.thread_id === threadId &&
          m.kind === 'acompanhamento' &&
          m.reply_to_id === replyTo,
      )
      if (answered || duplicate) return []
      const row = addMessage(threadId, 'assistente', content, {
        kind: 'acompanhamento',
        reply_to_id: replyTo,
      })
      return [{ id: row.id, role: row.role, content: row.content, created_at: createdIso(row) }]
    }

    if (text.startsWith('SELECT id, activated_after_id FROM public.nb_urgent_threads')) {
      const [conversationId, , savedToken] = values
      const open = state.threads.filter(
        (t) =>
          t.status === 'open' &&
          ((conversationId && t.conversation_id === conversationId) ||
            (savedToken && t.token === savedToken)),
      )
      open.sort((a, b) => Number(savedToken && b.token === savedToken) - Number(savedToken && a.token === savedToken))
      return open.slice(0, 1).map((t) => ({ id: t.id, activated_after_id: t.activated_after_id }))
    }

    if (text.startsWith('SELECT EXISTS (') && text.includes('AS muza_replied')) {
      const [threadId, cutoff] = values
      return [
        {
          muza_replied: state.messages.some(
            (m) => m.thread_id === threadId && m.role === 'mikael' && m.id > cutoff,
          ),
          total: state.messages.filter(
            (m) =>
              m.thread_id === threadId &&
              m.role === 'assistente' &&
              m.kind === 'triagem' &&
              m.id > cutoff,
          ).length,
        },
      ]
    }

    if (text.startsWith('SELECT id, role, content FROM public.nb_urgent_messages')) {
      const [threadId, cutoff] = values
      return state.messages
        .filter(
          (m) =>
            m.thread_id === threadId &&
            m.id >= cutoff &&
            ['visitor', 'mikael', 'assistente'].includes(m.role) &&
            (m.kind === null || m.kind === 'triagem'),
        )
        .sort((a, b) => a.id - b.id)
        .slice(0, 100)
        .map((m) => ({ id: m.id, role: m.role, content: m.content }))
    }

    if (text.startsWith('SELECT id, role, content, created_at FROM public.nb_urgent_messages')) {
      const [threadId] = values
      return state.messages
        .filter(
          (m) =>
            m.thread_id === threadId && ['visitor', 'mikael', 'assistente'].includes(m.role),
        )
        .sort((a, b) => a.id - b.id)
        .slice(0, 100)
        .map((m) => ({ id: m.id, role: m.role, content: m.content, created_at: createdIso(m) }))
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content)')) {
      const [threadId, content] = values
      const row = addMessage(threadId, 'visitor', content)
      return text.includes('RETURNING id') ? [{ id: row.id }] : []
    }

    if (text.startsWith('UPDATE public.nb_urgent_threads SET activated_after_id = ?')) {
      const [cutoff, threadId] = values
      const thread = state.threads.find((t) => t.id === threadId)
      if (thread) thread.activated_after_id = cutoff
      return []
    }

    if (text.startsWith('UPDATE public.nb_urgent_threads SET updated_at = now()')) {
      const [threadId] = values
      const thread = state.threads.find((t) => t.id === threadId)
      if (thread) thread.updated_at = state.now
      return []
    }

    if (text.startsWith('SELECT count(*)::int AS total FROM public.nb_urgent_hits')) {
      return [{ total: state.hits.length }]
    }

    if (text.startsWith('SELECT value FROM public.nb_settings')) {
      return state.settings.filter((s) => s.key === values[0]).map((s) => ({ value: s.value }))
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_hits')) {
      state.hits.push({ created_ms: state.now, ip_hash: values[0] })
      return []
    }

    if (text.startsWith('DELETE FROM public.nb_urgent_hits')) return []

    if (text.startsWith('INSERT INTO public.nb_urgent_threads (conversation_id, token')) {
      const [conversationId, token, lang, context] = values
      let thread = state.threads.find((t) => t.conversation_id === conversationId)
      if (!thread) {
        thread = addThread({ conversation_id: conversationId, token, lang, context: context || '' })
      } else {
        Object.assign(thread, { token, lang, status: 'open', context: context || '', updated_at: state.now })
      }
      return [{ id: thread.id }]
    }

    if (text.startsWith('SELECT t.id, t.conversation_id, t.lang, t.status, t.created_at, t.updated_at')) {
      const [token] = values
      return state.threads
        .filter((t) => t.token === token)
        .slice(0, 1)
        .map((t) => ({
          id: t.id,
          conversation_id: t.conversation_id,
          lang: t.lang,
          status: t.status,
          created_at: createdIso(t),
          updated_at: createdIso({ created_ms: t.updated_at ?? t.created_ms }),
          activated_after_id: t.activated_after_id,
          muza_replied: state.messages.some(
            (m) => m.thread_id === t.id && m.role === 'mikael' && m.id > (t.activated_after_id || 0),
          ),
        }))
    }

    throw new Error(`Unhandled SQL in test fake: ${text}`)
  }

  return {
    sql,
    state,
    addMessage,
    addThread,
    setNow: (ms) => {
      state.now = ms
    },
  }
}

function mockGroq(reply, { onCall } = {}) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body)
    calls.push({ url, init, body })
    if (onCall) await onCall(calls.length)
    return {
      ok: true,
      json: async () => ({ choices: [{ message: { content: reply } }] }),
    }
  }
  return calls
}

const req = { headers: { 'x-forwarded-for': '203.0.113.10' } }
const conversationId = 'conv-12345678'

function activate(db, extra = {}) {
  return urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: '/carcosa preciso de ajuda',
    transcript: 'visitante: /carcosa preciso de ajuda',
    token: '',
    ...extra,
  })
}

let savedFetch
let savedKey

beforeEach(() => {
  savedFetch = globalThis.fetch
  savedKey = process.env.GROQ_API_KEY
  process.env.GROQ_API_KEY = 'test-key'
  delete process.env.GROQ_MODEL
})

afterEach(() => {
  globalThis.fetch = savedFetch
  if (savedKey === undefined) delete process.env.GROQ_API_KEY
  else process.env.GROQ_API_KEY = savedKey
  delete process.env.GROQ_MODEL
})

test('ativação guarda a mensagem e devolve o texto fixo com a pergunta de triagem', async () => {
  const db = createFakeDb()
  const calls = mockGroq('Olá! Qual é o seu nome, o assunto e a urgência?')

  const result = await activate(db)

  assert.equal(result.urgent, true)
  assert.equal(result.activated, true)
  assert.equal(result.assistente, true)
  assert.equal(result.muza_replied, false)
  assert.match(result.token, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  assert.ok(result.reply.includes(`Comando /carcosa recebido`))
  assert.ok(result.reply.includes(result.token))
  assert.ok(result.reply.endsWith('Olá! Qual é o seu nome, o assunto e a urgência?'))

  const rows = db.state.messages
  assert.deepEqual(rows.map((r) => r.role), ['visitor', 'assistente'])
  assert.equal(rows[1].kind, 'triagem')
  assert.equal(result.message_id, rows[1].id)
  assert.equal(db.state.threads[0].activated_after_id, rows[0].id)

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/chat/completions')
  assert.equal(calls[0].init.headers.authorization, 'Bearer test-key')
  assert.equal(calls[0].body.tools, undefined)
  assert.equal(calls[0].body.messages[0].role, 'system')
  assert.equal(calls[0].body.messages[0].content, TRIAGE_SYSTEM_PROMPT)
  assert.deepEqual(calls[0].body.messages.at(-1), { role: 'user', content: '/carcosa preciso de ajuda' })
})

test('responde no máximo 3 vezes por ativação e depois para sem chamar a Groq', async () => {
  const db = createFakeDb()
  const calls = mockGroq('Pergunta de triagem')

  await activate(db)
  const second = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Meu nome é Ana',
    transcript: '',
    token: '',
  })
  const third = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Assunto: entrevista, urgente até amanhã',
    transcript: '',
    token: '',
  })
  const fourth = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Mais uma mensagem',
    transcript: '',
    token: '',
  })

  assert.equal(second.reply, 'Pergunta de triagem')
  assert.equal(second.assistente, true)
  assert.ok(second.message_id > 0)
  assert.equal(third.reply, 'Pergunta de triagem')
  assert.equal(third.assistente, true)
  assert.ok(third.message_id > second.message_id)
  assert.equal(fourth.reply, '')
  assert.equal(fourth.urgent, true)
  assert.equal(fourth.assistente, undefined)
  assert.equal(fourth.message_id, undefined)
  assert.equal(calls.length, URGENT_TRIAGE_LIMIT)
  assert.equal(
    db.state.messages.filter((m) => m.role === 'assistente' && m.kind === 'triagem').length,
    URGENT_TRIAGE_LIMIT,
  )
})

test('Groq envia só o histórico posterior à ativação', async () => {
  const db = createFakeDb()
  const thread = db.addThread()
  db.addMessage(thread.id, 'visitor', 'mensagem antiga', { created_ms: 1 })
  db.addMessage(thread.id, 'mikael', 'resposta antiga da Muza', { created_ms: 2 })
  db.addMessage(thread.id, 'assistente', 'triagem antiga', { kind: 'triagem', created_ms: 3 })
  const cutoffRow = db.addMessage(thread.id, 'visitor', '/carcosa nova ativação', { created_ms: 4 })
  thread.activated_after_id = cutoffRow.id
  const calls = mockGroq('Nova pergunta')

  const result = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Quero reagendar',
    transcript: '',
    token: '',
  })

  assert.equal(result.assistente, true)
  assert.equal(calls.length, 1)
  const sent = calls[0].body.messages.slice(1)
  assert.equal(sent.some((m) => m.content.includes('antiga')), false)
  assert.equal(sent[0].content, '/carcosa nova ativação')
  assert.equal(sent.at(-1).content, 'Quero reagendar')
  assert.deepEqual(
    triageHistory(
      [
        { id: 1, role: 'mikael', content: 'antiga' },
        { id: 4, role: 'visitor', content: 'nova' },
        { id: 5, role: 'assistente', content: 'resposta' },
      ],
      4,
    ).map((m) => [m.role, m.content]),
    [
      ['user', 'nova'],
      ['assistant', 'resposta'],
    ],
  )
})

test('Muza responde no meio: a triagem para e a pendência sai do visitante', async () => {
  const db = createFakeDb()
  const calls = mockGroq('Pergunta de triagem')

  await activate(db)
  const thread = db.state.threads[0]
  db.addMessage(thread.id, 'mikael', 'Oi, aqui é a Muza')
  const result = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Obrigada',
    transcript: '',
    token: '',
  })

  assert.equal(result.reply, '')
  assert.equal(result.urgent, true)
  assert.equal(result.assistente, undefined)
  assert.equal(calls.length, 1)
  assert.equal(db.state.messages.filter((m) => m.kind === 'triagem').length, 1)
})

test('Groq gera texto enquanto a Muza responde: o texto é descartado', async () => {
  const db = createFakeDb()
  mockGroq('Pergunta que não deve aparecer', {
    onCall: async () => {
      db.addMessage(db.state.threads[0].id, 'mikael', 'Já estou aqui')
    },
  })

  const result = await activate(db)

  assert.equal(result.assistente, false)
  assert.equal(result.reply.includes('Pergunta que não deve aparecer'), false)
  assert.ok(result.reply.includes('Comando /carcosa recebido'))
  assert.equal(db.state.messages.filter((m) => m.role === 'assistente').length, 0)
})

test('reativar thread antiga ignora respostas antigas e recomeça a triagem', async () => {
  const db = createFakeDb()
  mockGroq('Triagem antiga')
  const first = await activate(db)
  const thread = db.state.threads[0]
  await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'segunda mensagem',
    transcript: '',
    token: '',
  })
  await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'terceira mensagem',
    transcript: '',
    token: '',
  })
  const oldCutoff = thread.activated_after_id
  db.addMessage(thread.id, 'mikael', 'resposta antiga da Muza')
  thread.status = 'closed'
  const before = db.state.messages.length

  const calls = mockGroq('Triagem nova')
  const second = await activate(db, { text: '/carcosa de novo', token: first.token })

  assert.equal(db.state.threads.length, 1)
  assert.equal(second.assistente, true)
  assert.equal(second.muza_replied, false)
  assert.ok(second.message_id > 0)
  assert.ok(second.reply.endsWith('Triagem nova'))
  assert.notEqual(second.token, first.token)
  assert.ok(thread.activated_after_id > oldCutoff)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].body.messages.length, 2)
  assert.equal(calls[0].body.messages[1].content, '/carcosa de novo')
  assert.equal(db.state.messages[before].content, '/carcosa de novo')
  assert.equal(db.state.messages[before + 1].kind, 'triagem')
  assert.ok(db.state.messages.some((m) => m.role === 'mikael' && m.content === 'resposta antiga da Muza'))
})

test('Groq fora do ar: a mensagem continua gravada e o fluxo segue sem erro', async () => {
  const db = createFakeDb()
  globalThis.fetch = async () => {
    throw new Error('network down')
  }

  const result = await activate(db)

  assert.equal(result.urgent, true)
  assert.equal(result.activated, true)
  assert.equal(result.assistente, false)
  assert.match(result.reply, /Comando \/carcosa recebido/)
  assert.ok(result.reply.includes(result.token))
  assert.deepEqual(db.state.messages.map((m) => m.role), ['visitor'])
  assert.equal(db.state.threads[0].activated_after_id, db.state.messages[0].id)
})

test('Groq com erro HTTP ou sem chave não quebra o chat urgente', async () => {
  const db = createFakeDb()
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return { ok: false, json: async () => ({}) }
  }

  const httpFail = await activate(db)
  assert.equal(httpFail.assistente, false)
  assert.ok(httpFail.reply.includes('Comando /carcosa recebido'))
  assert.equal(calls, 1)

  const db2 = createFakeDb()
  delete process.env.GROQ_API_KEY
  globalThis.fetch = async () => {
    calls += 1
    return { ok: true, json: async () => ({ choices: [] }) }
  }
  const noKey = await urgentVisitorAction(db2.sql, req, {
    conversationId: 'conv-87654321',
    lang: 'en',
    text: '/carcosa help me',
    transcript: '',
    token: '',
  })
  assert.equal(noKey.urgent, true)
  assert.equal(noKey.activated, true)
  assert.equal(noKey.assistente, false)
  assert.ok(noKey.reply.includes('Command /carcosa received'))
  assert.equal(calls, 1)
})

test('retomada pelo código devolve mensagens da Muza e da triagem', async () => {
  const db = createFakeDb()
  const thread = db.addThread({ token: 'WXYZ-2345' })
  const v = db.addMessage(thread.id, 'visitor', '/carcosa oi')
  const a = db.addMessage(thread.id, 'assistente', 'Qual seu nome?', { kind: 'triagem' })
  const m = db.addMessage(thread.id, 'assistente', 'A Muza demora porque realiza muitas atividades', {
    kind: 'acompanhamento',
    reply_to_id: v.id,
  })
  const reply = db.addMessage(thread.id, 'mikael', 'Oi, aqui é a Muza')

  const found = await urgentThreadByToken(db.sql, 'wxyz2345')

  assert.equal(found.thread.id, thread.id)
  assert.equal(found.muzaReplied, true)
  assert.deepEqual(
    found.messages.map((row) => [row.id, row.role, row.content]),
    [
      [v.id, 'visitor', '/carcosa oi'],
      [a.id, 'assistente', 'Qual seu nome?'],
      [m.id, 'assistente', 'A Muza demora porque realiza muitas atividades'],
      [reply.id, 'mikael', 'Oi, aqui é a Muza'],
    ],
  )
})

test('retomada ignora resposta da Muza anterior à última ativação', async () => {
  const db = createFakeDb()
  const thread = db.addThread({ token: 'WXYZ-2346' })
  db.addMessage(thread.id, 'mikael', 'resposta antiga da Muza')
  const cutoff = db.addMessage(thread.id, 'visitor', '/carcosa de novo')
  thread.activated_after_id = cutoff.id

  const found = await urgentThreadByToken(db.sql, 'wxyz2346')

  assert.equal(found.muzaReplied, false)
  assert.equal(found.messages.length, 2)
})

test('watchdog: após 1 minuto sem Muza a Groq lê o contexto e o Leak intervém uma vez, inclusive depois da Muza ter assumido', async () => {
  const db = createFakeDb()
  const t0 = Date.parse('2026-12-22T12:00:00Z')
  db.setNow(t0)
  const thread = db.addThread({ lang: 'pt' })
  const first = db.addMessage(thread.id, 'visitor', 'Oi, preciso falar com a Muza')
  db.addMessage(thread.id, 'assistente', 'Qual seu nome e o assunto?', { kind: 'triagem' })
  db.addMessage(thread.id, 'visitor', 'Sou Ana, entrevista urgente até amanhã')
  const calls = mockGroq('A Muza está ocupada com muitas atividades. Você já disse que é Ana e que a entrevista é urgente até amanhã; falta só o seu contato.')

  assert.equal(URGENT_MUZA_WAIT_MS, 60000)
  db.setNow(t0 + URGENT_MUZA_WAIT_MS - 1000)
  assert.equal(await urgentWatchdog(db.sql, thread), null)
  assert.equal(calls.length, 0)

  db.setNow(t0 + URGENT_MUZA_WAIT_MS)
  const notice = await urgentWatchdog(db.sql, thread)
  assert.ok(notice)
  assert.equal(notice.role, 'assistente')
  assert.equal(
    notice.content,
    'A Muza está ocupada com muitas atividades. Você já disse que é Ana e que a entrevista é urgente até amanhã; falta só o seu contato.',
  )
  assert.equal(db.state.messages.at(-1).kind, 'acompanhamento')
  assert.equal(db.state.messages.at(-1).reply_to_id, first.id + 2)

  assert.equal(calls.length, 1)
  assert.equal(calls[0].body.tools, undefined)
  assert.equal(calls[0].body.messages[0].content, LEAK_INTERVENTION_PROMPT)
  assert.deepEqual(
    calls[0].body.messages.slice(1).map((m) => [m.role, m.content]),
    [
      ['user', 'Oi, preciso falar com a Muza'],
      ['assistant', 'Qual seu nome e o assunto?'],
      ['user', 'Sou Ana, entrevista urgente até amanhã'],
    ],
  )

  assert.equal(await urgentWatchdog(db.sql, thread), null)
  assert.equal(calls.length, 1)
  assert.equal(db.state.messages.filter((m) => m.kind === 'acompanhamento').length, 1)

  db.addMessage(thread.id, 'mikael', 'Cheguei, Muza aqui')
  const nextVisitor = db.addMessage(thread.id, 'visitor', 'Ainda preciso de ajuda')
  db.setNow(t0 + URGENT_MUZA_WAIT_MS * 3)
  const afterTakeover = await urgentWatchdog(db.sql, thread)
  assert.ok(afterTakeover)
  assert.equal(afterTakeover.content, notice.content)
  assert.equal(db.state.messages.at(-1).reply_to_id, nextVisitor.id)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].body.messages.some((m) => m.content === 'Cheguei, Muza aqui'), true)

  const enThread = db.addThread({ id: '00000000-0000-4000-8000-000000000099', lang: 'en' })
  db.setNow(t0)
  db.addMessage(enThread.id, 'visitor', 'Hello')
  db.setNow(t0 + URGENT_MUZA_WAIT_MS + 1000)
  const enNotice = await urgentWatchdog(db.sql, enThread)
  assert.equal(enNotice.content, notice.content)
})

test('watchdog sem Groq ou com erro usa o aviso fixo de que a Muza realiza muitas atividades', async () => {
  const db = createFakeDb()
  const t0 = Date.parse('2026-12-22T12:00:00Z')
  db.setNow(t0)
  const thread = db.addThread({ lang: 'pt' })
  db.addMessage(thread.id, 'visitor', 'Oi, preciso falar com a Muza')
  globalThis.fetch = async () => {
    throw new Error('network down')
  }

  db.setNow(t0 + URGENT_MUZA_WAIT_MS)
  const notice = await urgentWatchdog(db.sql, thread)
  assert.equal(notice.content, urgentTexts('pt').muzaBusy)

  const db2 = createFakeDb()
  db2.setNow(t0)
  const thread2 = db2.addThread({ lang: 'en' })
  db2.addMessage(thread2.id, 'visitor', 'Hello')
  delete process.env.GROQ_API_KEY
  db2.setNow(t0 + URGENT_MUZA_WAIT_MS)
  const notice2 = await urgentWatchdog(db2.sql, thread2)
  assert.equal(notice2.content, urgentTexts('en').muzaBusy)
})

test('watchdog descarta a intervenção se a Muza responder durante a chamada à Groq', async () => {
  const db = createFakeDb()
  const t0 = Date.parse('2026-12-22T12:00:00Z')
  db.setNow(t0)
  const thread = db.addThread({ lang: 'pt' })
  db.addMessage(thread.id, 'visitor', 'Oi, preciso falar com a Muza')
  mockGroq('Intervenção que não deve aparecer', {
    onCall: async () => {
      db.addMessage(thread.id, 'mikael', 'Oi, aqui é a Muza')
    },
  })
  db.setNow(t0 + URGENT_MUZA_WAIT_MS)

  assert.equal(await urgentWatchdog(db.sql, thread), null)
  assert.equal(db.state.messages.some((m) => m.kind === 'acompanhamento'), false)
})

test('watchdog não avisa quando a Muza respondeu, quando a thread fechou ou sem visitante', async () => {
  const db = createFakeDb()
  const t0 = Date.parse('2026-12-22T12:00:00Z')
  db.setNow(t0)
  const answered = db.addThread()
  db.addMessage(answered.id, 'visitor', 'Oi')
  db.addMessage(answered.id, 'mikael', 'Respondido')
  db.setNow(t0 + URGENT_MUZA_WAIT_MS * 2)
  assert.equal(await urgentWatchdog(db.sql, answered), null)

  const closed = db.addThread({ status: 'closed' })
  db.addMessage(closed.id, 'visitor', 'Oi')
  db.setNow(t0 + URGENT_MUZA_WAIT_MS * 2)
  assert.equal(await urgentWatchdog(db.sql, closed), null)

  const empty = db.addThread()
  db.setNow(t0 + URGENT_MUZA_WAIT_MS * 2)
  assert.equal(await urgentWatchdog(db.sql, empty), null)
  assert.equal(db.state.messages.filter((m) => m.kind === 'acompanhamento').length, 0)
})

test('mensagem de acompanhamento não conta no limite de respostas da Groq', async () => {
  const db = createFakeDb()
  const calls = mockGroq('Pergunta')
  const t0 = db.state.now

  await activate(db)
  const thread = db.state.threads[0]
  db.addMessage(thread.id, 'assistente', urgentTexts('pt').muzaBusy, {
    kind: 'acompanhamento',
    reply_to_id: 1,
  })
  await urgentVisitorAction(db.sql, req, { conversationId, lang: 'pt', text: 'msg 2', transcript: '', token: '' })
  await urgentVisitorAction(db.sql, req, { conversationId, lang: 'pt', text: 'msg 3', transcript: '', token: '' })
  assert.equal(calls.length, 3)
  db.setNow(t0 + 40000)
  await urgentVisitorAction(db.sql, req, { conversationId, lang: 'pt', text: 'msg 4', transcript: '', token: '' })
  assert.equal(calls.length, 3)
})
