import { createHash } from 'node:crypto'

/** Activations of the safety word allowed per visitor IP in one hour. */
export const URGENT_HOURLY_LIMIT = 2

export function cleanConversationId(value) {
  const id = String(value ?? '').trim()
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id) ? id : ''
}

/** True when the text contains the safety word (scrr) as a whole word. */
export function hasSafetyWord(text) {
  const plain = String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  return /(^|[^a-z0-9])scrr([^a-z0-9]|$)/.test(plain)
}

export function ipHashFrom(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
  const ip = forwarded || String(req.headers['x-real-ip'] || '') || 'desconhecido'
  return createHash('sha256')
    .update(`${ip}|${process.env.RATE_SALT || 'overthinker'}`)
    .digest('hex')
}

export function urgentTexts(lang = 'pt') {
  if (lang === 'en') {
    return {
      triggered:
        'Safety word received. I told Mikael now and he will reply to you here. Keep writing in this window.',
      limit:
        'The safety word was already used 2 times in the last hour. Wait a bit before using it again, or leave a regular message and Mikael will reply later.',
    }
  }
  return {
    triggered:
      'Palavra de segurança recebida. Avisei o Mikael agora e ele vem te responder por aqui. Pode continuar escrevendo nesta janela.',
    limit:
      'A palavra de segurança já foi usada 2 vezes na última hora. Espere um pouco para usar de novo, ou deixe um recado normal que o Mikael responde depois.',
  }
}

/**
 * Visitor message through the urgent path.
 * Returns a response body when the message belongs to the urgent chat (open thread,
 * safety word trigger or hourly limit), or null when it should go to the AI agent.
 */
export async function urgentVisitorAction(sql, req, { conversationId, lang, text, transcript }) {
  if (!conversationId) return null
  const clean = String(text ?? '').trim().slice(0, 2000)

  const open = await sql`
    SELECT id FROM public.nb_urgent_threads
    WHERE conversation_id = ${conversationId} AND status = 'open'
    LIMIT 1`
  if (open.length) {
    await sql`
      INSERT INTO public.nb_urgent_messages (thread_id, role, content)
      VALUES (${open[0].id}, 'visitor', ${clean})`
    await sql`UPDATE public.nb_urgent_threads SET updated_at = now() WHERE id = ${open[0].id}`
    return { reply: '', urgent: true, waiting: true }
  }

  if (!hasSafetyWord(clean)) return null

  const ipHash = ipHashFrom(req)
  const hits = await sql`
    SELECT count(*)::int AS total FROM public.nb_urgent_hits
    WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour'`
  if ((hits[0]?.total || 0) >= URGENT_HOURLY_LIMIT) {
    return { reply: urgentTexts(lang).limit, urgent: false, urgentLimit: true }
  }

  await sql`INSERT INTO public.nb_urgent_hits (ip_hash) VALUES (${ipHash})`
  if (Math.random() < 0.2) {
    await sql`DELETE FROM public.nb_urgent_hits WHERE created_at < now() - interval '1 day'`
  }

  const rows = await sql`
    INSERT INTO public.nb_urgent_threads (conversation_id, lang, status, context, updated_at, admin_seen_at)
    VALUES (${conversationId}, ${lang}, 'open', ${String(transcript || '').slice(-3000) || null}, now(), NULL)
    ON CONFLICT (conversation_id) DO UPDATE
      SET lang = EXCLUDED.lang, status = 'open', context = EXCLUDED.context,
          updated_at = now(), admin_seen_at = NULL
    RETURNING id`
  const threadId = rows[0].id
  await sql`
    INSERT INTO public.nb_urgent_messages (thread_id, role, content)
    VALUES (${threadId}, 'visitor', ${clean})`

  return { reply: urgentTexts(lang).triggered, urgent: true, activated: true }
}
