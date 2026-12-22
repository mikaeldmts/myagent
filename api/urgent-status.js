import { db, ensureSchema } from './_lib/db.js'
import { json, methodNotAllowed } from './_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    await ensureSchema()
    const sql = db()
    const rows = await sql`
      WITH last_mikael AS (
        SELECT thread_id, max(id) AS id
        FROM public.nb_urgent_messages
        WHERE role = 'mikael'
        GROUP BY thread_id
      ),
      pending_msgs AS (
        SELECT m.thread_id, m.created_at
        FROM public.nb_urgent_messages m
        JOIN public.nb_urgent_threads t ON t.id = m.thread_id
        LEFT JOIN last_mikael lm ON lm.thread_id = m.thread_id
        WHERE t.status = 'open'
          AND m.role = 'visitor'
          AND m.id > COALESCE(lm.id, 0)
      )
      SELECT count(DISTINCT thread_id)::int AS pending_count,
             max(created_at) AS last_pending_at
      FROM pending_msgs`
    const row = rows[0] || {}
    const raw = row.last_pending_at
    let lastPendingAt = null
    if (raw) {
      const date = raw instanceof Date ? raw : new Date(raw)
      if (!Number.isNaN(date.getTime())) lastPendingAt = date.toISOString()
    }
    return json(res, 200, {
      pending_count: Number(row.pending_count) || 0,
      last_pending_at: lastPendingAt,
    })
  } catch (error) {
    console.error('[urgent-status] failed', error)
    return json(res, 500, { error: 'Falha ao consultar o status urgente agora. Tente de novo.' })
  }
}