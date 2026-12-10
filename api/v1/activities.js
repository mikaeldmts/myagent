import { db, ensureSchema } from '../_lib/db.js'
import { requireApiKey } from '../_lib/auth.js'
import { json, readBody, methodNotAllowed } from '../_lib/http.js'

const PRIORITIES = ['alta', 'media', 'baixa']

export default async function handler(req, res) {
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, title, status, priority, source, created_at
        FROM public.nb_activities
        ORDER BY created_at DESC
        LIMIT 100`
      return json(res, 200, { activities: rows })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const title = String(body.title || '').trim()
      const priority = PRIORITIES.includes(body.priority) ? body.priority : 'media'
      const source = String(body.source || auth.key.name || 'api').slice(0, 60)

      if (!title) return json(res, 400, { error: 'Informe o título da atividade.' })

      const rows = await sql`
        INSERT INTO public.nb_activities (title, priority, source)
        VALUES (${title}, ${priority}, ${source})
        RETURNING id, title, status, priority, source, created_at`
      return json(res, 201, { activity: rows[0] })
    }

    return methodNotAllowed(res, ['GET', 'POST'])
  } catch (error) {
    return json(res, 500, { error: error.message })
  }
}
