import { createHmac, timingSafeEqual } from 'node:crypto'
import { db, ensureSchema } from './db.js'
import { getChatState } from './chatState.js'
import { json } from './http.js'
import {
  CMD_MUZA, cleanConversationId, cleanUrgentToken, getUrgentHourlyLimit, ipHashFrom,
  newUrgentToken, urgentMuzaPending,
} from './urgent.js'
import { greeting, callEvent, sampleRate, maxSeconds } from '../../shared/voice.js'

const maxBytes = 44 + 2 * sampleRate * maxSeconds

// Only accept mono, uncompressed PCM. The number of samples bounds actual duration.
export function readWav(audio) {
  if (typeof audio !== 'string' || audio.length > 4 * Math.ceil(maxBytes / 3) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) return null
  const b = Buffer.from(audio, 'base64')
  if (b.length < 44 + sampleRate / 2 || b.length > maxBytes || b.length % 2 ||
      b.toString('latin1', 0, 4) !== 'RIFF' || b.readUInt32LE(4) !== b.length - 8 ||
      b.toString('latin1', 8, 16) !== 'WAVEfmt ' || b.readUInt32LE(16) !== 16 ||
      b.readUInt16LE(20) !== 1 || b.readUInt16LE(22) !== 1 || b.readUInt32LE(24) !== sampleRate ||
      b.readUInt32LE(28) !== sampleRate * 2 || b.readUInt16LE(32) !== 2 || b.readUInt16LE(34) !== 16 ||
      b.toString('latin1', 36, 40) !== 'data' || b.readUInt32LE(40) !== b.length - 44) return null
  return b
}

function proof(key, conversation, token, lang, expires) {
  return createHmac('sha256', key).update(JSON.stringify(['voice-v1', conversation, token, lang, expires])).digest()
}

// A separate namespace prevents audio requests from counting as text messages.
// Serialize the check and debit across serverless instances.
async function allow(sql, bucket, limit) {
  const [, hits] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(74128, hashtext(${bucket}))`,
    sql`INSERT INTO public.nb_visitor_hits (ip_hash)
        SELECT ${bucket} WHERE (SELECT count(*) FROM public.nb_visitor_hits
          WHERE ip_hash = ${bucket} AND created_at > now() - interval '10 minutes') < ${limit}
        RETURNING id`,
  ])
  return hits.length > 0
}

async function connect(sql, req, conversation, token, lang, context) {
  const ip = ipHashFrom(req)
  const [current] = await sql`SELECT id, conversation_id, token, active_agent, needs_mikael
    FROM public.nb_urgent_threads WHERE status = 'open' AND
      (conversation_id = ${conversation} OR token = ${token || null})
    ORDER BY (token = ${token || null}) DESC NULLS LAST LIMIT 1`
  // Rejoining must never displace an existing claim or a request for Mikael.
  if (current?.active_agent === 'muza' || current?.needs_mikael) {
    return { urgent: true, token: current.token, active_agent: current.active_agent,
      needs_mikael: current.needs_mikael, muza_pending: await urgentMuzaPending(sql, current.id) }
  }

  const limit = await getUrgentHourlyLimit(sql)
  const code = current?.token || newUrgentToken()
  const id = current?.conversation_id || conversation
  // Same event ordering as appendEvent. Leak's command and the switch commit
  // together. A concurrent second pickup cannot reset an active handoff.
  const [, thread, , events] = await sql.transaction([
    sql`SELECT pg_advisory_xact_lock(74129, hashtext(${ip}))`,
    sql`INSERT INTO public.nb_urgent_threads (conversation_id, token, lang, status, context, active_agent)
        SELECT ${id}, ${code}, ${lang}, 'open', ${context.slice(-3000)}, 'leak'
        WHERE (SELECT count(*) FROM public.nb_urgent_hits WHERE ip_hash = ${ip}
               AND created_at > now() - interval '1 hour') < ${limit}
        ON CONFLICT (conversation_id) DO UPDATE SET token = EXCLUDED.token,
          lang = EXCLUDED.lang, status = 'open', active_agent = 'leak', needs_mikael = false,
          context = EXCLUDED.context, admin_seen_at = NULL, updated_at = now()
        WHERE nb_urgent_threads.status = 'closed' OR
          (nb_urgent_threads.active_agent = 'leak' AND NOT nb_urgent_threads.needs_mikael
           AND nb_urgent_threads.token IS NOT DISTINCT FROM ${current?.token || null})
        RETURNING id`,
    sql`SELECT pg_advisory_xact_lock(74126, 1)`,
    sql`WITH target AS (
          SELECT id FROM public.nb_urgent_threads WHERE conversation_id = ${id} AND token = ${code}
            AND active_agent = 'leak' AND status = 'open' AND NOT needs_mikael
            AND (SELECT count(*) FROM public.nb_urgent_hits WHERE ip_hash = ${ip}
                  AND created_at > now() - interval '1 hour') < ${limit}
        ), hit AS (
          INSERT INTO public.nb_urgent_hits (ip_hash) SELECT ${ip} FROM target
        ), events AS (
          INSERT INTO public.nb_urgent_messages (thread_id, role, content, kind)
          SELECT t.id, v.role, v.content, v.kind FROM target t CROSS JOIN (VALUES
            (1, 'visitor', ${callEvent[lang]}, NULL),
            (2, 'leak', ${greeting[lang]}, 'agente'),
            (3, 'leak', ${CMD_MUZA}, 'comando')
          ) v(seq, role, content, kind) ORDER BY v.seq RETURNING id, thread_id, role, kind
        ), changed AS (
          UPDATE public.nb_urgent_threads t SET active_agent = 'muza', updated_at = now(),
            activated_after_id = CASE WHEN ${Boolean(current)} THEN activated_after_id ELSE e.id END
          FROM events e WHERE e.thread_id = t.id AND e.role = 'visitor'
        ) SELECT id FROM events ORDER BY id`,
  ])
  if (!thread.length || events.length !== 3) return null
  return { urgent: true, activated: !current, token: code, agentRole: 'leak', active_agent: 'muza',
    reply: greeting[lang], command: CMD_MUZA, muza_pending: true,
    message_id: Number(events[0].id), reply_message_id: Number(events[1].id), command_message_id: Number(events[2].id) }
}

export async function voiceRequest(req, res, body, lang, context, visitorLimit) {
  const fail = status => json(res, status, { error: lang === 'en' ? 'Voice unavailable.' : 'Voz indisponível.' })
  const conversation = cleanConversationId(body.conversation_id)
  const token = cleanUrgentToken(body.urgent_token)
  const host = req.headers.host
  const origin = req.headers.origin
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  if (!host || !conversation || (origin !== 'https://' + host && !(local && origin === 'http://' + host)) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return fail(403)
  const key = process.env.GROQ_API_KEY?.trim()
  const start = body.voice === 'start'
  let audio
  try {
    if (!start) {
      if (!key) return fail(503)
      const { expires, signature } = body.session || {}
      if (body.voice !== 'transcribe' || !token || !Number.isSafeInteger(expires) || expires <= Date.now() ||
          typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
          !timingSafeEqual(Buffer.from(signature, 'hex'), proof(key, conversation, token, lang, expires))) return fail(403)
      audio = body.mime === 'audio/wav' && readWav(body.audio)
      if (!audio) return fail(400)
    }
    await ensureSchema()
    const sql = db()
    const chat = await getChatState(sql, lang)
    if (!chat.enabled) return json(res, 423, { paused: true, error: chat.message, reason: chat.reason })
    if (!await allow(sql, 'voice:' + body.voice + ':' + ipHashFrom(req), start ? 5 : 12)) return fail(429)
    if (start) {
      const call = await connect(sql, req, conversation, token, lang, context)
      if (!call) return fail(429)
      const expires = Date.now() + 60 * 60 * 1000
      const session = key && call.token ? { expires, signature: proof(key, conversation, call.token, lang, expires).toString('hex') } : null
      return json(res, 200, { ...call, session })
    }
    // A transcript will use the existing visitor route. Avoid consuming Whisper
    // quota or triggering the site's global pause if this IP already hit its limit.
    const [thread] = await sql`SELECT id, (SELECT count(*) FROM public.nb_visitor_hits
      WHERE ip_hash = ${ipHashFrom(req)} AND created_at > now() - interval '10 minutes') AS sent
      FROM public.nb_urgent_threads WHERE token = ${token} AND status = 'open'`
    if (!thread) return fail(403)
    if (Number(thread.sent) >= visitorLimit) return fail(429)
    if (!await allow(sql, 'voice:thread:' + thread.id, 10)) return fail(429)
    const form = new FormData()
    form.set('model', 'whisper-large-v3-turbo')
    form.set('language', lang)
    form.set('response_format', 'verbose_json')
    form.set('file', new Blob([audio], { type: 'audio/wav' }), 'turn.wav')
    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST', headers: { authorization: 'Bearer ' + key }, body: form, signal: AbortSignal.timeout(11000),
    })
    if (!response.ok) return fail(response.status === 429 ? 429 : 502)
    const result = await response.json()
    const text = result.text?.trim()
    if (!text || text.length > 800 || result.segments?.every(segment => segment.no_speech_prob > .7)) return fail(422)
    return json(res, 200, { text })
  } catch {
    return fail(503)
  }
}
