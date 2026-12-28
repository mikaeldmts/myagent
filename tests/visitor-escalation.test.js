import test, { mock, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  LEAK_URGENT_PROMPT,
  leakReplyDeflects,
  leakUnknownNeedsMuza,
  muzaUnknownNotice,
  visitorAsksPrivateData,
  visitorAsksPublicMatter,
} from '../api/_lib/urgent.js'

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

function createVisitorDb() {
  const state = {
    seq: 1,
    threadSeq: 1,
    threads: [],
    messages: [],
    hits: [],
    visitorHits: [],
  }
  const addMessage = (threadId, role, content, extra = {}) => {
    const row = {
      id: state.seq++,
      thread_id: threadId,
      role,
      content,
      kind: extra.kind ?? null,
    }
    state.messages.push(row)
    return row
  }
  const sql = async (strings, ...values) => {
    const text = strings.join('?').replace(/\s+/g, ' ').trim()
    if (text.endsWith('FOR UPDATE') || text.startsWith('SELECT pg_advisory_xact_lock')) return []
    if (text.startsWith('SELECT key, value FROM public.nb_settings')) return []
    if (text.startsWith('SELECT count(*)::int AS total FROM public.nb_visitor_hits')) return [{ total: 0 }]
    if (text.startsWith('INSERT INTO public.nb_visitor_hits')) {
      state.visitorHits.push(values[0])
      return []
    }
    if (text.startsWith('DELETE FROM public.nb_visitor_hits')) return []
    if (text.startsWith('SELECT id, activated_after_id FROM public.nb_urgent_threads')) return []
    if (text.startsWith('SELECT count(*)::int AS total FROM public.nb_urgent_hits')) {
      return [{ total: state.hits.length }]
    }
    if (text.startsWith('SELECT value FROM public.nb_settings')) return []
    if (text.startsWith('INSERT INTO public.nb_urgent_hits')) {
      state.hits.push(values[0])
      return []
    }
    if (text.startsWith('DELETE FROM public.nb_urgent_hits')) return []
    if (text.startsWith('INSERT INTO public.nb_urgent_threads')) {
      const [conversationId, token, lang, context] = values
      const thread = {
        id: `00000000-0000-4000-8000-${String(state.threadSeq++).padStart(12, '0')}`,
        conversation_id: conversationId,
        token,
        lang,
        context: context || '',
        status: 'open',
        active_agent: 'leak',
        needs_mikael: false,
        activated_after_id: 0,
      }
      state.threads.push(thread)
      return [{ id: thread.id }]
    }
    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind)')) {
      const [threadId, role, content, kind] = values
      const row = addMessage(threadId, role, content, { kind })
      return [{ id: row.id, role, content, created_at: '2026-12-26T12:00:00Z' }]
    }
    if (text.startsWith('INSERT INTO public.nb_urgent_messages (thread_id, role, content)')) {
      const [content, threadId] = values
      const row = addMessage(threadId, 'visitor', content)
      return [{ id: row.id }]
    }
    if (text.startsWith('UPDATE public.nb_urgent_threads SET updated_at')) return []
    if (text.startsWith('UPDATE public.nb_urgent_threads SET activated_after_id')) {
      const [cutoff, threadId] = values
      const thread = state.threads.find((item) => item.id === threadId)
      if (thread) thread.activated_after_id = cutoff
      return []
    }
    if (text.startsWith('UPDATE public.nb_urgent_threads SET active_agent')) {
      const [agent, needs, status, threadId] = values
      const thread = state.threads.find((item) => item.id === threadId)
      if (thread) {
        thread.active_agent = agent
        thread.needs_mikael = Boolean(needs)
        thread.status = status
      }
      return []
    }
    if (text.startsWith('WITH target AS')) {
      const thread = state.threads[0]
      const pending = Boolean(
        thread &&
          thread.active_agent === 'muza' &&
          state.messages.some((item) => item.kind === 'comando' && item.content === '@muza'),
      )
      return [{ pending }]
    }
    throw new Error(`Unhandled SQL in visitor test: ${text}`)
  }
  sql.transaction = queries => Promise.all(queries)
  return { sql, state }
}

const db = createVisitorDb()
mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  namedExports: { db: () => db.sql, ensureSchema: async () => {} },
})

const { default: handler, visitorSystem } = await import('../api/ai.js')

const reqHeaders = { 'x-forwarded-for': '203.0.113.40' }
let savedFetch
let savedKey

beforeEach(() => {
  savedFetch = globalThis.fetch
  savedKey = process.env.GROQ_API_KEY
  process.env.GROQ_API_KEY = 'test-key'
  db.state.seq = 1
  db.state.threadSeq = 1
  db.state.threads.length = 0
  db.state.messages.length = 0
  db.state.hits.length = 0
  db.state.visitorHits.length = 0
})

afterEach(() => {
  globalThis.fetch = savedFetch
  if (savedKey === undefined) delete process.env.GROQ_API_KEY
  else process.env.GROQ_API_KEY = savedKey
})

function mockGroq(reply) {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: reply } }] }),
    }
  }
  return calls
}

async function ask(text, reply, lang = 'pt') {
  const calls = mockGroq(reply)
  const res = fakeRes()
  await handler(
    {
      method: 'POST',
      headers: reqHeaders,
      body: {
        visitor: true,
        lang,
        conversation_id: 'conv-12345678',
        messages: [{ role: 'user', content: text }],
      },
    },
    res,
  )
  assert.equal(res.statusCode, 200, res.body)
  return { body: JSON.parse(res.body), calls }
}

test('prompt do visitante manda escalar o que o Leak não sabe e não traz ficha de fatos', () => {
  const prompt = visitorSystem('sexta-feira', '2026-12-26', '19:00', 'pt')
  assert.ok(prompt.includes('Dúvida que você NÃO sabe responder'))
  assert.ok(prompt.includes('escreva exatamente o comando @muza'))
  assert.equal(prompt.includes('dúvida geral sobre o site e sobre o Mikael'), false)
  assert.equal(prompt.includes('PepsiCo'), false)
  assert.equal(prompt.includes('6point'), false)
  assert.equal(prompt.includes('Datazeromi'), false)
  assert.equal(prompt.includes('linkedin.com/in/mikaelferreira'), false)
  assert.ok(LEAK_URGENT_PROMPT.includes('Dúvida que você NÃO sabe responder'))
  assert.equal(LEAK_URGENT_PROMPT.includes('dúvida geral sobre o site e sobre o Mikael'), false)
  assert.equal(LEAK_URGENT_PROMPT.includes('PepsiCo'), false)
})

test('pergunta de portfólio não devolve desvio sem escalação', async () => {
  const deflected = await ask(
    'fale sobre o portfolio do mikael',
    'Não tenho acesso a informações detalhadas sobre o portfólio do Mikael.',
  )
  assert.equal(deflected.body.command, '@muza')
  assert.equal(deflected.body.active_agent, 'muza')
  assert.equal(deflected.body.urgent, true)
  assert.equal(deflected.body.reply, muzaUnknownNotice('pt'))
  assert.equal(deflected.body.reply.includes('Não tenho acesso'), false)
  assert.equal(deflected.body.reply.includes('@muza'), false)
  assert.equal(db.state.messages.at(-1).content, '@muza')
  assert.equal(db.state.messages.at(-2).content, muzaUnknownNotice('pt'))
  assert.ok(deflected.calls[0].body.messages[0].content.includes('Dúvida que você NÃO sabe responder'))

  db.state.seq = 1
  db.state.threadSeq = 1
  db.state.threads.length = 0
  db.state.messages.length = 0
  db.state.hits.length = 0

  const answered = await ask(
    'fale sobre o portfolio do mikael',
    'O trabalho público dele está no GitHub. Se quiser, deixo um recado.',
  )
  assert.equal(answered.body.command, undefined)
  assert.equal(answered.body.urgent, undefined)
  assert.equal(answered.body.reply, 'O trabalho público dele está no GitHub. Se quiser, deixo um recado.')
})

test('guarda detecta desvio e tema público e escala', () => {
  for (const reply of [
    'Não tenho acesso a isso.',
    'Não tenho informações detalhadas.',
    'Não possuo informações sobre esse assunto.',
    'Não sei responder essa parte.',
    "I don't have access to that.",
    "I don't have information about his career.",
  ]) {
    assert.equal(leakReplyDeflects(reply), true, reply)
  }
  assert.equal(leakReplyDeflects('O portfólio está no GitHub.'), false)

  for (const question of [
    'fale sobre o portfolio do mikael',
    'quais projetos ele tem?',
    'me conta a carreira do mikael',
    'que serviços você oferece?',
    'who is mikael?',
  ]) {
    assert.equal(visitorAsksPublicMatter(question), true, question)
    assert.equal(leakUnknownNeedsMuza(question, 'Não tenho acesso a informações detalhadas.'), true, question)
  }
  assert.equal(leakUnknownNeedsMuza('oi, tudo bem?', 'Não tenho acesso.'), false)
  assert.equal(leakUnknownNeedsMuza('quero marcar uma reunião com o mikael', 'Não tenho acesso à agenda.'), false)
})

test('pedido de dado privado não escala', async () => {
  for (const question of [
    'qual o telefone do mikael?',
    'qual o salário dele?',
    'onde o mikael mora?',
    'como está a saúde do mikael?',
    "what is his phone number?",
  ]) {
    assert.equal(visitorAsksPrivateData(question), true, question)
    assert.equal(visitorAsksPublicMatter(question), false, question)
    assert.equal(leakUnknownNeedsMuza(question, 'Não tenho acesso a essa informação.'), false, question)
  }
  assert.equal(visitorAsksPrivateData('meu telefone é 859999, quero deixar um recado'), false)

  const result = await ask('qual o telefone do mikael?', 'Não tenho acesso a essa informação.\n@muza')
  assert.equal(result.body.command, undefined)
  assert.equal(result.body.urgent, undefined)
  assert.equal(result.body.reply, 'Não tenho acesso a essa informação.')
  assert.equal(db.state.threads.length, 0)
  assert.equal(db.state.messages.some((item) => item.content === '@muza'), false)
})

test('visitante digitando @muza continua texto comum', async () => {
  const only = await ask('@muza', 'Essa solicitação é mais complexa.\n@muza')
  assert.equal(only.body.command, undefined)
  assert.equal(only.body.urgent, undefined)
  assert.equal(only.body.reply.includes('@muza'), false)
  assert.ok(only.body.reply.includes('não podem usar comandos') || only.body.reply.includes('mais complexa'))
  assert.equal(db.state.messages.some((item) => item.content === '@muza'), false)

  const mixed = await ask(
    '@muza me conta quem é o Leak',
    'Visitantes não usam esse comando. Eu sou o Leak, o agente deste site.',
  )
  assert.equal(mixed.body.command, undefined)
  assert.equal(mixed.body.urgent, undefined)
  assert.ok(mixed.body.reply.includes('Eu sou o Leak'))
  assert.equal(mixed.body.reply.includes('@muza'), false)
})
