import { db, ensureSchema } from '../db.js'
import { requireAdmin } from '../auth.js'
import { urgentMuzaReply } from '../urgent.js'
import { json, readBody, methodNotAllowed } from '../http.js'

function searchParams(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').searchParams
  } catch {
    return new URLSearchParams()
  }
}

function cleanId(value) {
  const id = String(value ?? '').trim()
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : ''
}

function threadView(row) {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    lang: row.lang,
    status: row.status,
    context: row.context || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
    active_agent: row.active_agent === 'muza' ? 'muza' : 'leak',
    needs_mikael: Boolean(row.needs_mikael),
    last_content: row.last_content || '',
    last_role: row.last_role || '',
    unread: row.unread || 0,
  }
}

function messageView(row) {
  return {
    id: Number(row.id),
    role: row.role,
    kind: row.kind || null,
    content: row.content,
    created_at: row.created_at,
  }
}

/** Admin urgent chat: list threads, read one thread and reply, close or reopen it. */
export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const id = cleanId(searchParams(req).get('id'))
      if (id) {
        const rows = await sql`
          SELECT id, conversation_id, lang, status, context, created_at, updated_at,
            COALESCE(active_agent, 'leak') AS active_agent,
            COALESCE(needs_mikael, false) AS needs_mikael
          FROM public.nb_urgent_threads
          WHERE id = ${id}::uuid
          LIMIT 1`
        if (!rows.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
        const messages = await sql`
          SELECT id, role, content, kind, created_at
          FROM public.nb_urgent_messages
          WHERE thread_id = ${id}::uuid
          ORDER BY id ASC
          LIMIT 300`
        await sql`UPDATE public.nb_urgent_threads SET admin_seen_at = now() WHERE id = ${id}::uuid`
        return json(res, 200, { thread: threadView(rows[0]), messages: messages.map(messageView) })
      }

      const threads = await sql`
        SELECT t.id, t.conversation_id, t.lang, t.status, t.context, t.created_at, t.updated_at,
          COALESCE(t.active_agent, 'leak') AS active_agent,
          COALESCE(t.needs_mikael, false) AS needs_mikael,
          (SELECT m.content FROM public.nb_urgent_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_content,
          (SELECT m.role FROM public.nb_urgent_messages m WHERE m.thread_id = t.id ORDER BY m.id DESC LIMIT 1) AS last_role,
          (SELECT count(*)::int FROM public.nb_urgent_messages m
            WHERE m.thread_id = t.id AND m.role = 'visitor'
              AND (t.admin_seen_at IS NULL OR m.created_at > t.admin_seen_at)) AS unread
        FROM public.nb_urgent_threads t
        ORDER BY (t.status = 'open') DESC, t.updated_at DESC
        LIMIT 50`
      return json(res, 200, { threads: threads.map(threadView) })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const id = cleanId(body.id)
      if (!id) return json(res, 400, { error: 'Conversa inválida.' })
      const action = String(body.action || '')

      const rows = await sql`
        SELECT id, status, COALESCE(active_agent, 'leak') AS active_agent
        FROM public.nb_urgent_threads WHERE id = ${id}::uuid LIMIT 1`
      if (!rows.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })

      if (action === 'reply') {
        if (rows[0].status !== 'open') {
          return json(res, 409, { error: 'Conversa encerrada. Reabra para responder.' })
        }
        const content = String(body.content ?? '').trim().slice(0, 2000)
        if (!content) return json(res, 400, { error: 'Escreva uma resposta.' })
        // Reply from the Muza channel (external Muse agent / Mikael). @leak returns the chat to Leak.
        const saved = await urgentMuzaReply(sql, id, content)
        if (!saved) return json(res, 500, { error: 'Não consegui salvar a resposta agora. Tente de novo.' })
        await sql`UPDATE public.nb_urgent_threads SET admin_seen_at = now() WHERE id = ${id}::uuid`
        return json(res, 200, { ok: true, active_agent: saved.active_agent, command: saved.command || undefined })
      }

      if (action === 'close' || action === 'reopen') {
        const status = action === 'close' ? 'closed' : 'open'
        await sql`
          UPDATE public.nb_urgent_threads
          SET status = ${status}, needs_mikael = false, updated_at = now()
          WHERE id = ${id}::uuid`
        return json(res, 200, { ok: true, status })
      }

      return json(res, 400, { error: 'Ação inválida.' })
    }

    return methodNotAllowed(res, ['GET', 'POST'])
  } catch (error) {
    console.error('[admin/urgent] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
