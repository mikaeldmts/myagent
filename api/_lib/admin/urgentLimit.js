import { db, ensureSchema } from '../db.js'
import { requireAdmin } from '../auth.js'
import {
  getUrgentHourlyLimit,
  setUrgentHourlyLimit,
  URGENT_HOURLY_LIMIT_MIN,
  URGENT_HOURLY_LIMIT_MAX,
} from '../urgent.js'
import { json, readBody, methodNotAllowed } from '../http.js'

/** Admin setting: how many /carcosa activations each visitor IP can use per hour. */
export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      return json(res, 200, {
        limit: await getUrgentHourlyLimit(sql),
        min: URGENT_HOURLY_LIMIT_MIN,
        max: URGENT_HOURLY_LIMIT_MAX,
      })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const limit = await setUrgentHourlyLimit(sql, body.limit)
      if (limit === null) {
        return json(res, 400, {
          error: `Informe um número inteiro entre ${URGENT_HOURLY_LIMIT_MIN} e ${URGENT_HOURLY_LIMIT_MAX}.`,
        })
      }
      return json(res, 200, { limit })
    }

    return methodNotAllowed(res, ['GET', 'POST'])
  } catch (error) {
    console.error('[admin/urgent-limit] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
