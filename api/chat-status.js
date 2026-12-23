import { db, ensureSchema } from './_lib/db.js'
import { getChatState } from './_lib/chatState.js'
import {
  cleanConversationId,
  cleanUrgentToken,
  urgentAgentBusy,
  urgentAutoClose,
  urgentMuzaPending,
  urgentWatchdog,
} from './_lib/urgent.js'
import { json, methodNotAllowed } from './_lib/http.js'

/**
 * Public status of the visitor chat: enabled or paused, with the warning message.
 * With ?urgent=<conversation_id>&after=<message_id>, also returns the messages of
 * the urgent chat opened with /carcosa: Leak and Muza replies, the @muza / @leak
 * commands and the active agent.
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
        payload.urgent = {
          active: false,
          status: 'none',
          active_agent: 'leak',
          needs_mikael: false,
          agent_busy: false,
          muza_replied: false,
          muza_pending: false,
          messages: [],
        }
      } else {
        // Runs the next agent turn when due: Leak always in front; Muza after @muza.
        await urgentWatchdog(sql, threads[0])
        // Closes the thread when the visitor stays silent after Leak's closing question.
        await urgentAutoClose(sql, threads[0].id)
        const fresh = await sql`
          SELECT id, status, lang,
            COALESCE(activated_after_id, 0) AS activated_after_id,
            COALESCE(active_agent, 'leak') AS active_agent,
            COALESCE(needs_mikael, false) AS needs_mikael
          FROM public.nb_urgent_threads
          WHERE id = ${threads[0].id}::uuid
          LIMIT 1`
        const thread = fresh[0] || {
          id: threads[0].id,
          status: threads[0].status,
          lang: threads[0].lang,
          activated_after_id: threads[0].activated_after_id,
          active_agent: 'leak',
          needs_mikael: false,
        }
        const cutoff = Number(thread.activated_after_id) || 0
        const messages = await sql`
          SELECT id, role, content, kind, created_at
          FROM public.nb_urgent_messages
          WHERE thread_id = ${thread.id}::uuid
            AND role <> 'visitor'
            AND id > ${after}
            AND id > ${cutoff}
          ORDER BY id ASC
          LIMIT 50`
        payload.urgent = {
          active: thread.status === 'open',
          status: thread.status,
          active_agent: thread.status === 'open' && thread.active_agent === 'muza' ? 'muza' : 'leak',
          needs_mikael: Boolean(thread.needs_mikael),
          agent_busy: await urgentAgentBusy(sql, thread.id),
          muza_replied: Boolean(threads[0].muza_replied),
          muza_pending: await urgentMuzaPending(sql, thread.id),
          messages: messages.map((row) => ({
            id: Number(row.id),
            role: row.role,
            content: row.content,
            kind: row.kind || null,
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
