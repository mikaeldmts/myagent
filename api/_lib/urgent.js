import { createHash, randomBytes } from 'node:crypto'

/** Default activations of the /carcosa command allowed per visitor IP in one hour. */
export const URGENT_HOURLY_LIMIT = 2
export const URGENT_HOURLY_LIMIT_MIN = 1
export const URGENT_HOURLY_LIMIT_MAX = 1000
const URGENT_HOURLY_LIMIT_KEY = 'urgent_hourly_limit'

/** Accepts a whole number between the allowed limits, else null. */
export function cleanUrgentHourlyLimit(value) {
  const raw = typeof value === 'number' ? String(value) : String(value ?? '').trim()
  if (!/^\d+$/.test(raw)) return null
  const limit = Number(raw)
  if (limit < URGENT_HOURLY_LIMIT_MIN || limit > URGENT_HOURLY_LIMIT_MAX) return null
  return limit
}

/** Saved /carcosa hourly limit, falling back to the default. */
export async function getUrgentHourlyLimit(sql) {
  const rows = await sql`
    SELECT value FROM public.nb_settings WHERE key = ${URGENT_HOURLY_LIMIT_KEY} LIMIT 1`
  return cleanUrgentHourlyLimit(rows[0]?.value) ?? URGENT_HOURLY_LIMIT
}

export async function setUrgentHourlyLimit(sql, value) {
  const limit = cleanUrgentHourlyLimit(value)
  if (limit === null) return null
  await sql`
    INSERT INTO public.nb_settings (key, value) VALUES (${URGENT_HOURLY_LIMIT_KEY}, ${String(limit)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
  return limit
}

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function cleanConversationId(value) {
  const id = String(value ?? '').trim()
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id) ? id : ''
}

/** True when the text contains the /carcosa command as a whole token. */
export function hasCarcosaCommand(text) {
  const plain = String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  return /(^|\s)\/carcosa(\s|[.,!?;:]|$)/.test(plain)
}

export function ipHashFrom(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  const ip = forwarded || String(req.headers['x-real-ip'] || '') || 'desconhecido'
  return createHash('sha256')
    .update(`${ip}|${process.env.RATE_SALT || 'leak'}`)
    .digest('hex')
}

/** Short code for an urgent chat, like ABCD-EFGH. */
export function newUrgentToken() {
  const bytes = randomBytes(8)
  let raw = ''
  for (let i = 0; i < 8; i += 1) raw += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length]
  return `${raw.slice(0, 4)}-${raw.slice(4)}`
}

/** Accepts "abcd-efgh" or "abcdefgh" and returns "ABCD-EFGH". */
export function cleanUrgentToken(value) {
  const raw = String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  return /^[A-Z0-9]{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4)}` : ''
}

export function urgentTexts(lang = 'pt') {
  if (lang === 'en') {
    return {
      triggered: (token) =>
        `Command /carcosa received. Muza, my secretary agent, will talk to you here. Keep the code **${token}** to resume this chat later.`,
      limit:
        'For security reasons, the urgent commands are used up for now. Come back later or leave a message and Leak will register it.',
      invalidToken: 'Invalid code. Check the code and try again.',
    }
  }
  return {
    triggered: (token) =>
      `Comando /carcosa recebido. A Muza, minha agente-secretária, vai falar com você por aqui. Guarde o código **${token}** para retomar esta conversa depois.`,
    limit:
      'Por questão de segurança, os comandos de urgência esgotaram por agora. Volte mais tarde ou deixe um recado que o Leak irá registrar.',
    invalidToken: 'Código inválido. Confira o código e tente de novo.',
  }
}

/**
 * Visitor message through the urgent path.
 * Returns a response body when the message belongs to the urgent chat (open thread,
 * /carcosa command trigger or hourly limit), or null when it should go to the AI agent.
 */
export async function urgentVisitorAction(sql, req, { conversationId, lang, text, transcript, token }) {
  if (!conversationId) return null
  const clean = String(text ?? '').trim().slice(0, 2000)
  const savedToken = cleanUrgentToken(token)

  const open = await sql`
    SELECT id FROM public.nb_urgent_threads
    WHERE status = 'open'
      AND (
        (${conversationId} <> '' AND conversation_id = ${conversationId})
        OR (${savedToken} <> '' AND token = ${savedToken})
      )
    ORDER BY (${savedToken} <> '' AND token = ${savedToken}) DESC
    LIMIT 1`
  if (open.length) {
    await sql`
      INSERT INTO public.nb_urgent_messages (thread_id, role, content)
      VALUES (${open[0].id}, 'visitor', ${clean})`
    await sql`UPDATE public.nb_urgent_threads SET updated_at = now() WHERE id = ${open[0].id}`
    return { reply: '', urgent: true, waiting: true }
  }

  if (!hasCarcosaCommand(clean)) return null

  const ipHash = ipHashFrom(req)
  const hits = await sql`
    SELECT count(*)::int AS total FROM public.nb_urgent_hits
    WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour'`
  const limit = await getUrgentHourlyLimit(sql)
  if ((hits[0]?.total || 0) >= limit) {
    return { reply: urgentTexts(lang).limit, urgent: false, urgentLimit: true }
  }

  await sql`INSERT INTO public.nb_urgent_hits (ip_hash) VALUES (${ipHash})`
  if (Math.random() < 0.2) {
    await sql`DELETE FROM public.nb_urgent_hits WHERE created_at < now() - interval '1 day'`
  }

  const code = newUrgentToken()
  const rows = await sql`
    INSERT INTO public.nb_urgent_threads (conversation_id, token, lang, status, context, updated_at, admin_seen_at)
    VALUES (${conversationId}, ${code}, ${lang}, 'open', ${String(transcript || '').slice(-3000) || null}, now(), NULL)
    ON CONFLICT (conversation_id) DO UPDATE
      SET token = EXCLUDED.token, lang = EXCLUDED.lang, status = 'open', context = EXCLUDED.context,
          updated_at = now(), admin_seen_at = NULL
    RETURNING id`
  const threadId = rows[0].id
  await sql`
    INSERT INTO public.nb_urgent_messages (thread_id, role, content)
    VALUES (${threadId}, 'visitor', ${clean})`

  return { reply: urgentTexts(lang).triggered(code), urgent: true, activated: true, token: code }
}

/** Finds an urgent thread by its short code, with the visitor and Mikael messages. */
export async function urgentThreadByToken(sql, rawToken) {
  const token = cleanUrgentToken(rawToken)
  if (!token) return null
  const threads = await sql`
    SELECT id, conversation_id, lang, status, created_at, updated_at
    FROM public.nb_urgent_threads
    WHERE token = ${token}
    LIMIT 1`
  if (!threads.length) return null
  const messages = await sql`
    SELECT id, role, content, created_at
    FROM public.nb_urgent_messages
    WHERE thread_id = ${threads[0].id} AND role IN ('visitor', 'mikael')
    ORDER BY id ASC
    LIMIT 100`
  return {
    thread: threads[0],
    token,
    messages: messages.map((row) => ({
      id: Number(row.id),
      role: row.role,
      content: row.content,
      created_at: row.created_at,
    })),
  }
}
