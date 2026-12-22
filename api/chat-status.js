import { db, ensureSchema } from './_lib/db.js'
import { getChatState } from './_lib/chatState.js'
import { cleanConversationId, cleanUrgentToken, urgentWatchdog } from './_lib/urgent.js'
import { json, methodNotAllowed } from './_lib/http.js'

/**
 * Public status of the visitor chat: enabled or paused, with the warning message.
 * With ?urgent=<conversation_id>&after=<message_id>, also returns the Muza replies
 * and automatic triage notices from the urgent chat opened with the /carcosa command.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    await ensureSchema()
    const sql = db()
    const lang = String(req.query?.lang || '') === 'en' ? 'en' : 'pt'
    const state = await getChatState(sql, lang)
    const payload = {
      enabled: state.enabled,
      reason: state.reason,
      pausedAt: state.pausedAt,
      message: state.message,
    }

    const urgentId = cleanConversationId(req.query?.urgent)
    const urgentToken = cleanUrgentToken(req.query?.token)
    if (urgentId || urgentToken) {
      const after = Math.max(0, Math.floor(Number(req.query?.after) || 0))
      const threads = await sql`
        SELECT t.id, t.status, t.lang,
          COALESCE(t.activated_after_id, 0) AS activated_after_id,
          EXISTS (
            SELECT 1 FROM public.nb_urgent_messages m
            WHERE m.thread_id = t.id AND m.role = 'mikael'
              AND m.id > COALESCE(t.activated_after_id, 0)
          ) AS muza_replied
        FROM public.nb_urgent_threads t
        WHERE (${urgentId} <> '' AND t.conversation_id = ${urgentId})
           OR (${urgentToken} <> '' AND t.token = ${urgentToken})
        ORDER BY (${urgentToken} <> '' AND t.token = ${urgentToken}) DESC
        LIMIT 1`
      if (!threads.length) {
        payload.urgent = { active: false, status: 'none', messages: [], muza_replied: false }
      } else {
        // Leak keeps watching: after 1 minute without Muza, Groq reads the conversation and Leak intervenes.
        await urgentWatchdog(sql, threads[0])
        const cutoff = Number(threads[0].activated_after_id) || 0
        const messages = await sql`
          SELECT id, role, content, created_at
          FROM public.nb_urgent_messages
          WHERE thread_id = ${threads[0].id}
            AND role IN ('mikael', 'assistente')
            AND id > ${after}
            AND id > ${cutoff}
          ORDER BY id ASC
          LIMIT 50`
        payload.urgent = {
          active: threads[0].status === 'open',
          status: threads[0].status,
          muza_replied: Boolean(threads[0].muza_replied),
          messages: messages.map((row) => ({
            id: Number(row.id),
            role: row.role,
            content: row.content,
            created_at: row.created_at,
          })),
        }
      }
    }

    return json(res, 200, payload)
  } catch (error) {
    console.error('[chat-status] failed', error)
    return json(res, 200, { enabled: true, reason: '', pausedAt: null, message: '' })
  }
}
