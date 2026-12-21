import { db, ensureSchema } from '../db.js'
import { requireAdmin } from '../auth.js'
import { getChatState, setChatState } from '../chatState.js'
import { json, readBody, methodNotAllowed } from '../http.js'

/** Admin lock for the public chat: read state, pause or re-enable it. */
export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      return json(res, 200, await getChatState(sql))
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      if (typeof body.enabled !== 'boolean') {
        return json(res, 400, { error: 'Informe enabled como verdadeiro ou falso.' })
      }
      const state = await setChatState(sql, body.enabled, body.enabled ? '' : 'manual')
      return json(res, 200, state)
    }

    return methodNotAllowed(res, ['GET', 'POST'])
  } catch (error) {
    console.error('[admin/chat] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
