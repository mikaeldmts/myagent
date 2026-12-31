import test, { mock, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import fs from 'node:fs'

const KEY = 'test-groq-key'
process.env.GROQ_API_KEY = KEY

let threadOpen = true
const sql = async (strings, ...values) => {
  const text = strings.join('?').replace(/\s+/g, ' ').trim()
  if (text.startsWith('SELECT pg_advisory_xact_lock')) return []
  if (text.startsWith('INSERT INTO public.nb_visitor_hits')) return [{ id: 1 }]
  if (text.startsWith('SELECT id, (SELECT count(*) FROM public.nb_visitor_hits')) {
    return threadOpen ? [{ id: 'thread-1', sent: 0 }] : []
  }
  throw new Error(`Unexpected SQL: ${text}`)
}
sql.transaction = queries => Promise.all(queries)

mock.module(new URL('../api/_lib/db.js', import.meta.url).href, {
  namedExports: { db: () => sql, ensureSchema: async () => {} },
})
mock.module(new URL('../api/_lib/chatState.js', import.meta.url).href, {
  namedExports: { getChatState: async () => ({ enabled: true }) },
})
const { voiceRequest } = await import('../api/_lib/voice.js')

const fixture = name => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)).toString('base64')

function fakeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(key, value) { this.headers[key] = value },
    end(chunk) { this.body = String(chunk || '') },
  }
}

function sign(conversation, token, lang, expires) {
  return createHmac('sha256', KEY)
    .update(JSON.stringify(['voice-v1', conversation, token, lang, expires]))
    .digest('hex')
}

async function transcribe(audio, { mime = '', duration = 1, lang = 'pt', token = 'ABCD-EFGH' } = {}) {
  const conversation = 'conv-12345678'
  const expires = Date.now() + 60000
  const body = {
    visitor: true, voice: 'transcribe', lang, conversation_id: conversation, urgent_token: token,
    session: { expires, signature: sign(conversation, token, lang, expires) },
    mime, duration, audio,
  }
  const req = {
    method: 'POST',
    headers: {
      host: 'myagent.example', origin: 'https://myagent.example',
      'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9',
    },
  }
  const res = fakeRes()
  await voiceRequest(req, res, body, lang, '', 10)
  return { status: res.statusCode, body: JSON.parse(res.body || '{}') }
}

let savedFetch
let groqCalls
beforeEach(() => {
  savedFetch = globalThis.fetch
  threadOpen = true
  groqCalls = []
  globalThis.fetch = async (url, init) => {
    const file = init.body.get('file')
    groqCalls.push({
      url, model: init.body.get('model'), language: init.body.get('language'),
      name: file.name, type: file.type, bytes: Buffer.from(await file.arrayBuffer()),
    })
    return {
      ok: true, status: 200,
      json: async () => ({ text: 'Olá, tudo bem?', segments: [{ no_speech_prob: 0.1 }] }),
    }
  }
})
afterEach(() => { globalThis.fetch = savedFetch })

test('envia WebM, MP4, Ogg e WAV ao Whisper com mimeType e extensão coerentes', async () => {
  const cases = [
    ['turn.webm', 'audio/webm;codecs=opus', 'turn.webm', 'audio/webm'],
    ['turn.mp4', 'audio/mp4;codecs=mp4a.40.2', 'turn.mp4', 'audio/mp4'],
    ['turn.mp4', '', 'turn.mp4', 'audio/mp4'],
    ['turn.ogg', 'audio/ogg;codecs=opus', 'turn.ogg', 'audio/ogg'],
    ['turn.wav', 'audio/wav', 'turn.wav', 'audio/wav'],
  ]
  for (const [name, mime, fileName, contentType] of cases) {
    groqCalls = []
    const result = await transcribe(fixture(name), { mime, duration: 1 })
    assert.equal(result.status, 200, `${name}: ${JSON.stringify(result.body)}`)
    assert.equal(result.body.text, 'Olá, tudo bem?')
    assert.equal(groqCalls.length, 1)
    assert.equal(groqCalls[0].name, fileName, name)
    assert.equal(groqCalls[0].type, contentType, name)
    assert.equal(groqCalls[0].model, 'whisper-large-v3-turbo')
    assert.equal(groqCalls[0].language, 'pt')
    assert.deepEqual(groqCalls[0].bytes, Buffer.from(fixture(name), 'base64'))
  }
})

test('devolve erro tratável para silêncio, formato inválido, tamanho e duração', async () => {
  globalThis.fetch = async () => ({
    ok: true, status: 200,
    json: async () => ({ text: '', segments: [{ no_speech_prob: 0.95 }] }),
  })
  const silent = await transcribe(fixture('turn.webm'), { mime: 'audio/webm', duration: 1 })
  assert.equal(silent.status, 422)
  assert.equal(silent.body.code, 'speech')

  const wrong = await transcribe(fixture('turn.webm'), { mime: 'audio/mp4', duration: 1 })
  assert.equal(wrong.status, 400)
  assert.equal(wrong.body.code, 'mime')

  const bogus = await transcribe(Buffer.from('texto qualquer').toString('base64'), { duration: 1 })
  assert.equal(bogus.status, 400)
  assert.equal(bogus.body.code, 'format')

  const tooLong = await transcribe(fixture('turn.webm'), { mime: 'audio/webm', duration: 60 })
  assert.equal(tooLong.status, 422)
  assert.equal(tooLong.body.code, 'duration')

  const short = await transcribe(fixture('short.webm'), { mime: 'audio/webm', duration: 0.1 })
  assert.equal(short.status, 422)
  assert.equal(short.body.code, 'duration')
  assert.equal(groqCalls.length, 0, 'áudio inválido não pode chamar o Whisper')
})

test('limita chamadas ao Whisper, exige thread aberta e sessão válida', async () => {
  threadOpen = false
  const closed = await transcribe(fixture('turn.webm'), { mime: 'audio/webm', duration: 1 })
  assert.equal(closed.status, 403)
  assert.equal(closed.body.code, 'thread')
  threadOpen = true

  const conversation = 'conv-12345678'
  const expires = Date.now() + 60000
  const res = fakeRes()
  await voiceRequest(
    {
      method: 'POST',
      headers: {
        host: 'myagent.example', origin: 'https://myagent.example',
        'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9',
      },
    },
    res,
    {
      visitor: true, voice: 'transcribe', lang: 'pt', conversation_id: conversation,
      urgent_token: 'ABCD-EFGH', session: { expires, signature: '0'.repeat(64) },
      mime: 'audio/webm', duration: 1, audio: fixture('turn.webm'),
    },
    'pt', '', 10,
  )
  assert.equal(res.statusCode, 403)
  assert.equal(groqCalls.length, 0)

  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) })
  const limited = await transcribe(fixture('turn.webm'), { mime: 'audio/webm', duration: 1 })
  assert.equal(limited.status, 429)
  assert.equal(limited.body.code, 'limited')

  globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => ({}) })
  const rejected = await transcribe(fixture('turn.webm'), { mime: 'audio/webm', duration: 1 })
  assert.equal(rejected.status, 422)
  assert.equal(rejected.body.code, 'rejected')
})
