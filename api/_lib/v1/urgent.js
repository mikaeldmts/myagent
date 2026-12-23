import { db, ensureSchema } from '../db.js'
import { requireApiKey } from '../auth.js'
import { json, readBody, methodNotAllowed } from '../http.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_REPLY = 2000
const MAX_PREVIEW = 200
const MAX_MESSAGES = 50

function cleanId(value) {
  const id = String(value ?? '').trim()
  return UUID_RE.test(id) ? id : ''
}

function searchParams(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').searchParams
  } catch {
    return new URLSearchParams()
  }
}

function idFromQuery(req) {
  const fromQuery = req.query && req.query.id
  if (fromQuery) return String(fromQuery)
  return searchParams(req).get('id') || ''
}

function wantsAll(req) {
  const fromQuery = req.query && req.query.all
  const value = fromQuery ? String(fromQuery) : searchParams(req).get('all')
  return value === '1' || value === 'true'
}

function messageView(row) {
  return {
    id: Number(row.id),
    role: row.role,
    content: row.content,
    created_at: row.created_at,
  }
}

function previewOf(value) {
  return String(value ?? '').trim().slice(0, MAX_PREVIEW)
}

/**
 * Urgent chat for external apps (API key), read and reply.
 * Only open threads and messages are exposed; visitor token and conversation_id stay private.
 */
export default async function handler(req, res) {
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rawId = idFromQuery(req)
      if (rawId) {
        const id = cleanId(rawId)
        if (!id) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
        const threads = await sql`
          SELECT id, status
          FROM public.nb_urgent_threads
          WHERE id = ${id}::uuid
          LIMIT 1`
        if (!threads.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })

        const messages = await sql`
          SELECT id, role, content, created_at
          FROM public.nb_urgent_messages
          WHERE thread_id = ${id}::uuid
          ORDER BY id DESC
          LIMIT ${MAX_MESSAGES}`
        return json(res, 200, {
          thread: { id: threads[0].id, status: threads[0].status },
          messages: messages.reverse().map(messageView),
        })
      }

      if (wantsAll(req)) {
        const rows = await sql`
          WITH last_mikael AS (
            SELECT thread_id, max(id) AS id
            FROM public.nb_urgent_messages
            WHERE role = 'mikael'
            GROUP BY thread_id
          ),
          last_msg AS (
            SELECT DISTINCT ON (m.thread_id)
                   m.thread_id, m.role, m.content, m.created_at
            FROM public.nb_urgent_messages m
            JOIN public.nb_urgent_threads t ON t.id = m.thread_id
            WHERE t.status = 'open'
            ORDER BY m.thread_id, m.id DESC
          ),
          unanswered AS (
            SELECT m.thread_id, count(*)::int AS n
            FROM public.nb_urgent_messages m
            JOIN public.nb_urgent_threads t ON t.id = m.thread_id
            LEFT JOIN last_mikael lm ON lm.thread_id = m.thread_id
            WHERE t.status = 'open' AND m.role = 'visitor' AND m.id > COALESCE(lm.id, 0)
            GROUP BY m.thread_id
          )
          SELECT t.id AS thread_id,
                 t.status,
                 COALESCE(u.n, 0)::int AS unanswered_count,
                 COALESCE(last.role, '') AS last_message_role,
                 last.content,
                 COALESCE(last.created_at, t.updated_at, t.created_at) AS last_message_at
          FROM public.nb_urgent_threads t
          LEFT JOIN last_msg last ON last.thread_id = t.id
          LEFT JOIN unanswered u ON u.thread_id = t.id
          WHERE t.status = 'open'
          ORDER BY last_message_at DESC, t.updated_at DESC
          LIMIT 50`

        const threads = rows.map((row) => {
          const unansweredCount = Number(row.unanswered_count) || 0
          return {
            thread_id: row.thread_id,
            status: row.status,
            pending: unansweredCount > 0,
            unanswered_count: unansweredCount,
            last_message_at: row.last_message_at,
            last_message_role: row.last_message_role || '',
            preview: previewOf(row.content),
          }
        })
        return json(res, 200, { threads, threads_count: threads.length })
      }

      const rows = await sql`
        WITH last_mikael AS (
          SELECT thread_id, max(id) AS id
          FROM public.nb_urgent_messages
          WHERE role = 'mikael'
          GROUP BY thread_id
        ),
        visitor AS (
          SELECT m.thread_id,
                 count(*) FILTER (WHERE m.id > COALESCE(lm.id, 0))::int AS unanswered,
                 max(m.id) FILTER (WHERE m.id > COALESCE(lm.id, 0)) AS last_id
          FROM public.nb_urgent_messages m
          JOIN public.nb_urgent_threads t ON t.id = m.thread_id
          LEFT JOIN last_mikael lm ON lm.thread_id = m.thread_id
          WHERE t.status = 'open' AND m.role = 'visitor'
          GROUP BY m.thread_id
        )
        SELECT t.id AS thread_id,
               m.created_at AS last_visitor_message_at,
               v.unanswered AS unanswered_count,
               m.content
        FROM visitor v
        JOIN public.nb_urgent_threads t ON t.id = v.thread_id
        JOIN public.nb_urgent_messages m ON m.id = v.last_id
        WHERE v.unanswered > 0 AND t.status = 'open'
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 50`

      const pending = rows.map((row) => ({
        thread_id: row.thread_id,
        last_visitor_message_at: row.last_visitor_message_at,
        unanswered_count: Number(row.unanswered_count) || 0,
        preview: previewOf(row.content),
      }))
      return json(res, 200, { pending, pending_count: pending.length })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const id = cleanId(body.thread_id ?? body.id)
      if (!id) return json(res, 400, { error: 'Informe o thread_id da conversa.' })

      const threads = await sql`
        SELECT id, status
        FROM public.nb_urgent_threads
        WHERE id = ${id}::uuid
        LIMIT 1`
      if (!threads.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
      if (threads[0].status !== 'open') {
        return json(res, 409, { error: 'Conversa encerrada. Reabra para responder.' })
      }

      const content = String(body.content ?? '').trim().slice(0, MAX_REPLY)
      if (!content) return json(res, 400, { error: 'Escreva uma resposta.' })

      const created = await sql`
        INSERT INTO public.nb_urgent_messages (thread_id, role, content)
        VALUES (${id}::uuid, 'mikael', ${content})
        RETURNING id, role, content, created_at`
      // Mikael answered: clears the @mikael call so Muza can relay and hand back with @leak.
      await sql`
        UPDATE public.nb_urgent_threads
        SET updated_at = now(), admin_seen_at = now(), needs_mikael = false
        WHERE id = ${id}::uuid`
      return json(res, 201, { ok: true, message: messageView(created[0]) })
    }

    if (req.method === 'DELETE') {
      let rawId = idFromQuery(req)
      if (!rawId) {
        const body = await readBody(req)
        rawId = body.thread_id || body.id || ''
      }
      const id = cleanId(rawId)
      if (!id) return json(res, 400, { error: 'Informe o id da conversa. Use GET /urgent para ver os ids.' })

      const rows = await sql`
        DELETE FROM public.nb_urgent_threads
        WHERE id = ${id}::uuid
        RETURNING id`
      if (!rows.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
      return json(res, 200, { ok: true, deleted: { id: rows[0].id } })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  } catch (error) {
    console.error('[v1/urgent] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
