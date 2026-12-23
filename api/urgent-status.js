import { db, ensureSchema } from './_lib/db.js'
import { urgentAutoClose, urgentPendingThreads } from './_lib/urgent.js'
import { json, methodNotAllowed } from './_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    await ensureSchema()
    const sql = db()
    // Housekeeping on each check: close threads left waiting for the visitor.
    await urgentAutoClose(sql)
    const rows = await urgentPendingThreads(sql, 1000)
    let lastPendingAt = null
    for (const row of rows) {
      const raw = row.last_pending_at
      if (!raw) continue
      const date = raw instanceof Date ? raw : new Date(raw)
      if (!Number.isNaN(date.getTime()) && (!lastPendingAt || date.toISOString() > lastPendingAt)) {
        lastPendingAt = date.toISOString()
      }
    }
    return json(res, 200, {
      pending_count: rows.length,
      last_pending_at: lastPendingAt,
    })
  } catch (error) {
    console.error('[urgent-status] failed', error)
    return json(res, 500, { error: 'Falha ao consultar o status urgente agora. Tente de novo.' })
  }
}