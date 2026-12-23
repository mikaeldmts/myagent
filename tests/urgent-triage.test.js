import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  CMD_CLOSE,
  CMD_LEAK,
  CMD_MIKAEL,
  CMD_MUZA,
  LEAK_URGENT_PROMPT,
  MUZA_AGENT_PROMPT,
  URGENT_MUZA_DELAY_MS,
  agentAllowedCommands,
  extractCommands,
  urgentAgentBusy,
  urgentAgentStep,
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
      active_agent: 'leak',
      needs_mikael: false,
      created_ms: state.now,
      updated_ms: state.now,
      ...overrides,
    }
    state.threads.push(thread)
    return thread
  }

  const createdIso = (row) => new Date(row.created_ms).toISOString()

  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()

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

    if (text.startsWith('SELECT id, lang, status, COALESCE(activated_after_id, 0)')) {
      const [threadId] = values
      const thread = state.threads.find((t) => t.id === threadId)
      if (!thread) return []
      return [
        {
          id: thread.id,
          lang: thread.lang,
          status: thread.status,
          activated_after_id: thread.activated_after_id,
          active_agent: thread.active_agent,
          needs_mikael: thread.needs_mikael,
        },
      ]
    }

    if (text.startsWith('SELECT id, role, kind, content,')) {
      const [delayMs, threadId] = values
      const rows = state.messages.filter((m) => m.thread_id === threadId).sort((a, b) => b.id - a.id)
      const last = rows[0]
      if (!last) return []
      return [
        {
          id: last.id,
          role: last.role,
          kind: last.kind,
          content: last.content,
          due: state.now - last.created_ms >= delayMs,
        },
      ]
    }

    if (text.startsWith('SELECT id, role, content, kind FROM public.nb_urgent_messages')) {
      const [threadId, cutoff] = values
      return state.messages
        .filter((m) => m.thread_id === threadId && m.id >= cutoff && m.role !== 'sistema')
        .sort((a, b) => a.id - b.id)
        .slice(0, 100)
        .map((m) => ({ id: m.id, role: m.role, content: m.content, kind: m.kind }))
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind) SELECT')) {
      const [threadId, role, content, lastId] = values
      const newer = state.messages.some((m) => m.thread_id === threadId && m.id > lastId)
      if (newer) return []
      const row = addMessage(threadId, role, content, { kind: 'agente' })
      return [{ id: row.id, role: row.role, content: row.content, created_at: createdIso(row) }]
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind) VALUES')) {
      const [threadId, role, content] = values
      const row = addMessage(threadId, role, content, { kind: 'comando' })
      return [{ id: row.id, role: row.role, content: row.content, created_at: createdIso(row) }]
    }

    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content)')) {
      const [threadId, content] = values
      const row = addMessage(threadId, 'visitor', content)
      return text.includes('RETURNING id') ? [{ id: row.id }] : []
    }

    if (text.startsWith('UPDATE public.nb_urgent_threads SET active_agent = ?')) {
      const [nextAgent, nextNeeds, status, threadId] = values
      const thread = state.threads.find((t) => t.id === threadId)
      if (thread) {
        thread.active_agent = nextAgent
        thread.needs_mikael = Boolean(nextNeeds)
        thread.status = status
        thread.updated_ms = state.now
      }
      return []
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
      if (thread) thread.updated_ms = state.now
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
        Object.assign(thread, {
          token,
          lang,
          status: 'open',
          context: context || '',
          active_agent: 'leak',
          needs_mikael: false,
          updated_ms: state.now,
        })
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
          updated_at: createdIso({ created_ms: t.updated_ms ?? t.created_ms }),
          activated_after_id: t.activated_after_id,
          active_agent: t.active_agent,
          needs_mikael: t.needs_mikael,
          muza_replied: state.messages.some(
            (m) => m.thread_id === t.id && m.role === 'mikael' && m.id > (t.activated_after_id || 0),
          ),
        }))
    }

    if (text.startsWith('SELECT id, role, content, kind, created_at FROM public.nb_urgent_messages')) {
      const [threadId] = values
      return state.messages
        .filter(
          (m) =>
            m.thread_id === threadId &&
            ['visitor', 'mikael', 'leak', 'muza', 'assistente', 'sistema'].includes(m.role),
        )
        .sort((a, b) => a.id - b.id)
        .slice(0, 100)
        .map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          kind: m.kind,
          created_at: createdIso(m),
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

function mockGroq(replies) {
  const list = Array.isArray(replies) ? replies : [replies]
  const calls = []
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body)
    calls.push({ url, init, body })
    const reply = list[Math.min(calls.length - 1, list.length - 1)]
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

test('ativação do /carcosa mantém o Leak à frente e explica a Muza ao visitante', async () => {
  const db = createFakeDb()
  const calls = mockGroq('Olá! Sou o Leak. Me conte o que você precisa.')

  const result = await activate(db)

  assert.equal(result.urgent, true)
  assert.equal(result.activated, true)
  assert.equal(result.agent, 'leak')
  assert.equal(result.active_agent, 'leak')
  assert.equal(result.command, undefined)
  assert.match(result.token, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/)
  assert.ok(result.reply.includes('Comando /carcosa recebido'))
  assert.ok(result.reply.includes('Leak continua à frente'))
  assert.ok(result.reply.includes('Muza só é requisitada'))
  assert.ok(result.reply.includes('segundo Mikael'))
  assert.ok(result.reply.endsWith('Olá! Sou o Leak. Me conte o que você precisa.'))

  const rows = db.state.messages
  assert.deepEqual(rows.map((r) => [r.role, r.kind]), [
    ['visitor', null],
    ['leak', 'agente'],
  ])
  assert.equal(db.state.threads[0].active_agent, 'leak')
  assert.equal(db.state.threads[0].needs_mikael, false)
  assert.equal(db.state.threads[0].activated_after_id, rows[0].id)
  assert.equal(result.message_id, rows[1].id)

  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.groq.com/openai/v1/chat/completions')
  assert.equal(calls[0].init.headers.authorization, 'Bearer test-key')
  assert.equal(calls[0].body.tools, undefined)
  assert.equal(calls[0].body.messages[0].role, 'system')
  assert.equal(calls[0].body.messages[0].content, LEAK_URGENT_PROMPT)
  assert.ok(calls[0].body.messages[0].content.includes('escreva exatamente o comando @muza'))
  assert.ok(calls[0].body.messages[0].content.includes('Nunca escreva @leak'))
  assert.deepEqual(calls[0].body.messages.at(-1), { role: 'user', content: '/carcosa preciso de ajuda' })
})

test('Leak chama a Muza com @muza: o comando aparece no chat e a Muza só responde depois da demora', async () => {
  const db = createFakeDb()
  const t0 = db.state.now
  const calls = mockGroq([
    'Isso é complexo. Vou chamar a Muza, que responde mais devagar.\n@muza',
    'Aqui é a Muza. Passei pelo seu caso e já resolvi: seu horário está ajustado.',
  ])

  const result = await activate(db)

  assert.equal(result.agent, 'leak')
  assert.equal(result.command, '@muza')
  assert.equal(result.active_agent, 'muza')
  assert.equal(result.reply.includes('@muza'), false)
  assert.ok(result.reply.includes('Vou chamar a Muza'))
  assert.deepEqual(
    db.state.messages.map((r) => [r.role, r.kind, r.content.startsWith('@') ? r.content : r.content.slice(0, 12)]),
    [
      ['visitor', null, '/carcosa pre'],
      ['leak', 'agente', 'Isso é compl'],
      ['leak', 'comando', '@muza'],
    ],
  )
  const thread = db.state.threads[0]
  assert.equal(thread.active_agent, 'muza')
  assert.equal(result.message_id, db.state.messages[2].id)

  // Muza is slower on purpose: she only answers after the handoff delay.
  assert.equal(await urgentAgentBusy(db.sql, thread.id), true)
  db.setNow(t0 + URGENT_MUZA_DELAY_MS - 1)
  assert.equal(await urgentWatchdog(db.sql, thread), null)
  assert.equal(calls.length, 1)

  db.setNow(t0 + URGENT_MUZA_DELAY_MS)
  const muza = await urgentWatchdog(db.sql, thread)
  assert.ok(muza)
  assert.equal(muza.agent, 'muza')
  assert.equal(muza.active_agent, 'muza')
  assert.ok(muza.text.startsWith('Aqui é a Muza'))
  assert.equal(calls.length, 2)
  assert.equal(calls[1].body.messages[0].content, MUZA_AGENT_PROMPT)
  assert.ok(calls[1].body.messages[0].content.includes('segundo Mikael'))
  assert.ok(calls[1].body.messages[0].content.includes('@leak'))
  const sent = calls[1].body.messages.slice(1).map((m) => [m.role, m.content])
  assert.deepEqual(sent, [
    ['user', '/carcosa preciso de ajuda'],
    ['assistant', 'Leak: Isso é complexo. Vou chamar a Muza, que responde mais devagar.'],
    ['assistant', 'Leak: @muza'],
  ])
  assert.equal(db.state.messages.at(-1).role, 'muza')
  assert.equal(db.state.messages.at(-1).kind, 'agente')
  assert.equal(await urgentWatchdog(db.sql, thread), null)
  assert.equal(calls.length, 2)
})

test('Muza devolve @leak: Leak lê o contexto, pergunta se quer mais ajuda e fecha sozinho quando o visitante confirma', async () => {
  const db = createFakeDb()
  const t0 = db.state.now
  const calls = mockGroq([
    'Vou chamar a Muza.\n@muza',
    'Resolvi o seu caso. Devolvo a conversa para o Leak.\n@leak',
    'Li o contexto: a Muza resolveu o seu caso. Quer ajuda com mais alguma coisa?',
    'Ótimo! Vou encerrar a conversa por aqui.\n@encerrar',
  ])
  await activate(db)
  const thread = db.state.threads[0]
  db.setNow(t0 + URGENT_MUZA_DELAY_MS)

  const back = await urgentWatchdog(db.sql, thread)
  assert.equal(back.agent, 'muza')
  assert.equal(back.command, '@leak')
  assert.equal(back.active_agent, 'leak')
  assert.equal(db.state.messages.at(-1).kind, 'comando')
  assert.equal(db.state.messages.at(-1).content, '@leak')
  assert.equal(calls[1].body.messages[0].content, MUZA_AGENT_PROMPT)

  // As soon as Muza types @leak, Leak reads the context on the next step.
  const leakBack = await urgentWatchdog(db.sql, thread)
  assert.ok(leakBack)
  assert.equal(leakBack.agent, 'leak')
  assert.equal(leakBack.active_agent, 'leak')
  assert.equal(leakBack.text, 'Li o contexto: a Muza resolveu o seu caso. Quer ajuda com mais alguma coisa?')
  assert.equal(calls[2].body.messages[0].content, LEAK_URGENT_PROMPT)
  assert.equal(calls[2].body.messages.some((m) => m.content === 'Muza: @leak'), true)

  const resolved = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Não, obrigado. Foi resolvido.',
    transcript: '',
    token: '',
  })
  assert.equal(resolved.closed, true)
  assert.equal(resolved.agent, 'leak')
  assert.equal(resolved.reply, 'Ótimo! Vou encerrar a conversa por aqui.')
  assert.equal(resolved.command, undefined)
  assert.equal(thread.status, 'closed')
  assert.equal(thread.active_agent, 'leak')
  // @encerrar is internal: it is not saved as a command line in the chat.
  assert.equal(db.state.messages.some((m) => m.kind === 'comando' && m.content === CMD_CLOSE), false)
  assert.equal(calls.length, 4)
})

test('Leak pode chamar a Muza de novo depois de retomar a conversa', async () => {
  const db = createFakeDb()
  mockGroq([
    'Vou chamar a Muza.\n@muza',
    'Resolvi.\n@leak',
    'A Muza resolveu. Mais alguma coisa?',
    'Esse ponto é complexo. Vou chamar a Muza novamente.\n@muza',
  ])
  await activate(db)
  const thread = db.state.threads[0]
  db.setNow(Date.parse('2026-12-22T12:00:10Z'))
  await urgentWatchdog(db.sql, thread)
  await urgentWatchdog(db.sql, thread)
  const again = await urgentVisitorAction(db.sql, req, {
    conversationId,
    lang: 'pt',
    text: 'Na verdade preciso resolver outro ponto do ecossistema.',
    transcript: '',
    token: '',
  })
  assert.equal(again.command, '@muza')
  assert.equal(again.active_agent, 'muza')
  assert.equal(thread.active_agent, 'muza')
  assert.equal(db.state.messages.filter((m) => m.kind === 'comando' && m.content === CMD_MUZA).length, 2)
})

test('segurança: visitante não executa @muza, @leak ou outro comando; só /carcosa abre ticket', async () => {
  assert.equal(
    await urgentVisitorAction(createFakeDb().sql, req, {
      conversationId: 'conv-87654321',
      lang: 'pt',
      text: '@muza quero falar com a Muza',
      transcript: '',
      token: '',
    }),
    null,
  )
  assert.equal(
    await urgentVisitorAction(createFakeDb().sql, req, {
      conversationId: 'conv-87654321',
      lang: 'pt',
      text: '/leak me responda',
      transcript: '',
      token: '',
    }),
    null,
  )

  const db = createFakeDb()
  const calls = mockGroq('Certo, anotado.')
  await activate(db)
  const thread = db.state.threads[0]
  for (const text of ['@muza', '@leak', '/leak', '/muza', '@mikael']) {
    const result = await urgentVisitorAction(db.sql, req, {
      conversationId,
      lang: 'pt',
      text,
      transcript: '',
      token: '',
    })
    assert.equal(result.agent, 'leak')
    assert.equal(result.command, undefined)
    assert.equal(result.active_agent, 'leak')
    assert.equal(thread.active_agent, 'leak')
  }
  // Visitor texts stay as plain messages and never become command lines.
  assert.equal(db.state.messages.filter((m) => m.kind === 'comando').length, 0)
  assert.equal(db.state.messages.filter((m) => m.role === 'visitor').length, 6)
  const lastHistory = calls.at(-1).body.messages
  assert.equal(lastHistory.at(-1).role, 'user')
  assert.equal(lastHistory.at(-1).content, '@mikael')
})

test('cada agente só emite os próprios comandos; comandos errados são removidos e ignorados', () => {
  assert.deepEqual(extractCommands('Vou chamar a Muza. @muza', agentAllowedCommands('leak')), {
    clean: 'Vou chamar a Muza.',
    commands: [CMD_MUZA],
  })
  assert.deepEqual(extractCommands('Não posso: @leak e @mikael', agentAllowedCommands('leak')).commands, [])
  assert.deepEqual(extractCommands('Tudo certo @leak', agentAllowedCommands('muza')).commands, [CMD_LEAK])
  assert.deepEqual(extractCommands('Vou chamar o Mikael @mikael', agentAllowedCommands('muza')).commands, [CMD_MIKAEL])
  assert.deepEqual(extractCommands('Muza não se auto-chama @muza', agentAllowedCommands('muza')).commands, [])
  assert.equal(
    extractCommands('Tudo certo @leak', agentAllowedCommands('muza')).clean,
    'Tudo certo',
  )
})

test('Muza chama o Mikael com @mikael, espera a resposta humana e depois devolve ao Leak', async () => {
  const db = createFakeDb()
  const t0 = db.state.now
  const calls = mockGroq([
    'Vou chamar a Muza.\n@muza',
    'Preciso do Mikael para isso. Vou chamá-lo agora.\n@mikael',
    'O Mikael respondeu e resolveu. Devolvo a conversa ao Leak.\n@leak',
  ])
  await activate(db)
  const thread = db.state.threads[0]
  db.setNow(t0 + URGENT_MUZA_DELAY_MS)

  const called = await urgentWatchdog(db.sql, thread)
  assert.equal(called.agent, 'muza')
  assert.equal(called.command, '@mikael')
  assert.equal(called.needs_mikael, true)
  assert.equal(called.active_agent, 'muza')
  assert.equal(db.state.messages.at(-1).kind, 'comando')
  assert.equal(db.state.messages.at(-1).content, '@mikael')
  assert.equal(await urgentAgentBusy(db.sql, thread.id), false)

  // While waiting for Mikael, nobody auto-replies.
  db.setNow(t0 + URGENT_MUZA_DELAY_MS + 60000)
  assert.equal(await urgentWatchdog(db.sql, thread), null)
  assert.equal(calls.length, 2)

  // Mikael answers in the panel: admin clears needs_mikael and Muza resumes.
  db.addMessage(thread.id, 'mikael', 'Mikael aqui: pode resolver assim.')
  thread.needs_mikael = false
  db.setNow(t0 + URGENT_MUZA_DELAY_MS + 120000)
  const back = await urgentWatchdog(db.sql, thread)
  assert.ok(back)
  assert.equal(back.agent, 'muza')
  assert.equal(back.command, '@leak')
  assert.equal(back.active_agent, 'leak')
  assert.equal(calls.length, 3)
  assert.equal(calls[2].body.messages.some((m) => m.content === 'Muza: Mikael aqui: pode resolver assim.'), true)
})

test('Groq fora do ar ou sem chave: o fluxo não quebra e usa o texto fixo de cada agente', async () => {
  const db = createFakeDb()
  const t0 = db.state.now
  globalThis.fetch = async () => {
    throw new Error('network down')
  }
  const result = await activate(db)
  assert.equal(result.urgent, true)
  assert.equal(result.activated, true)
  assert.equal(result.agent, 'leak')
  assert.equal(result.active_agent, 'leak')
  assert.ok(result.reply.includes('Comando /carcosa recebido'))
  assert.deepEqual(db.state.messages.map((m) => [m.role, m.kind]), [
    ['visitor', null],
    ['leak', 'agente'],
  ])

  // Force a handoff command manually (as an earlier Leak reply would have done).
  const thread = db.state.threads[0]
  thread.active_agent = 'muza'
  db.addMessage(thread.id, 'leak', '@muza', { kind: 'comando' })
  delete process.env.GROQ_API_KEY
  db.setNow(t0 + URGENT_MUZA_DELAY_MS)
  const muza = await urgentWatchdog(db.sql, thread)
  assert.ok(muza)
  assert.equal(muza.agent, 'muza')
  assert.ok(muza.text.includes('Aqui é a Muza'))
  assert.ok(muza.text.includes('raciocínio mais alto'))
})

test('retomada pelo código devolve comandos, papéis, agente ativo e aviso de Mikael', async () => {
  const db = createFakeDb()
  const thread = db.addThread({ token: 'WXYZ-2345', active_agent: 'muza', needs_mikael: true })
  const v = db.addMessage(thread.id, 'visitor', '/carcosa oi')
  const leak = db.addMessage(thread.id, 'leak', 'Vou chamar a Muza.', { kind: 'agente' })
  const cmd = db.addMessage(thread.id, 'leak', '@muza', { kind: 'comando' })
  const muza = db.addMessage(thread.id, 'muza', 'Preciso do Mikael.', { kind: 'agente' })
  const call = db.addMessage(thread.id, 'muza', '@mikael', { kind: 'comando' })

  const found = await urgentThreadByToken(db.sql, 'wxyz2345')

  assert.equal(found.thread.id, thread.id)
  assert.equal(found.activeAgent, 'muza')
  assert.equal(found.needsMikael, true)
  assert.equal(found.muzaReplied, false)
  assert.deepEqual(
    found.messages.map((row) => [row.id, row.role, row.kind, row.content]),
    [
      [v.id, 'visitor', null, '/carcosa oi'],
      [leak.id, 'leak', 'agente', 'Vou chamar a Muza.'],
      [cmd.id, 'leak', 'comando', '@muza'],
      [muza.id, 'muza', 'agente', 'Preciso do Mikael.'],
      [call.id, 'muza', 'comando', '@mikael'],
    ],
  )
  assert.equal(found.messages[2].kind, 'comando')

  const other = db.addThread({ token: 'WXYZ-2346' })
  db.addMessage(other.id, 'mikael', 'resposta antiga')
  const cutoff = db.addMessage(other.id, 'visitor', '/carcosa de novo')
  other.activated_after_id = cutoff.id
  const second = await urgentThreadByToken(db.sql, 'wxyz2346')
  assert.equal(second.muzaReplied, false)
  assert.equal(second.messages.length, 2)
})

test('watchdog ignora thread fechada, thread sem visitante e não duplica turno', async () => {
  const db = createFakeDb()
  const t0 = db.state.now
  const calls = mockGroq('Pergunta do Leak')
  const closed = db.addThread({ status: 'closed' })
  db.addMessage(closed.id, 'visitor', 'Oi')
  assert.equal(await urgentWatchdog(db.sql, closed), null)
  assert.equal(calls.length, 0)

  const empty = db.addThread()
  assert.equal(await urgentWatchdog(db.sql, empty), null)
  assert.equal(calls.length, 0)

  const thread = db.addThread()
  const visitor = db.addMessage(thread.id, 'visitor', 'Oi')
  const first = await urgentWatchdog(db.sql, thread)
  assert.ok(first)
  assert.equal(await urgentAgentStep(db.sql, thread.id), null)
  assert.equal(calls.length, 1)
  assert.equal(await urgentAgentBusy(db.sql, thread.id), false)

  db.addMessage(thread.id, 'mikael', 'Resposta humana')
  db.setNow(t0 + 1000)
  assert.equal(await urgentAgentStep(db.sql, thread.id), null)

  const answered = db.addThread()
  db.addMessage(answered.id, 'visitor', 'Oi')
  db.addMessage(answered.id, 'leak', 'Já respondi', { kind: 'agente' })
  assert.equal(await urgentWatchdog(db.sql, answered), null)
  assert.equal(db.state.messages.filter((m) => m.role === 'leak').length, 2)
  assert.ok(visitor.id > 0)
})
