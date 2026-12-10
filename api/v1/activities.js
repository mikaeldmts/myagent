import { db, ensureSchema } from '../_lib/db.js'
import { requireApiKey } from '../_lib/auth.js'
import { json, readBody, methodNotAllowed } from '../_lib/http.js'

const PRIORITIES = ['alta', 'media', 'baixa']

function text(value, max = 200) {
  return String(value ?? '').trim().slice(0, max)
}

function dateOrNull(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export default async function handler(req, res) {
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, title, description, status, priority, source, due_at, done_at, created_at
        FROM public.nb_activities
        ORDER BY (done_at IS NULL) DESC, created_at DESC
        LIMIT 100`
      return json(res, 200, { activities: rows })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const title = text(body.title)
      const priority = PRIORITIES.includes(body.priority) ? body.priority : 'media'
      const source = text(body.source || auth.key.name || 'api', 60)

      if (!title) return json(res, 400, { error: 'Informe o título da atividade.' })

      const rows = await sql`
        INSERT INTO public.nb_activities (title, description, priority, source, due_at)
        VALUES (
          ${title},
          ${text(body.description || body.notes, 2000) || null},
          ${priority},
          ${source},
          ${dateOrNull(body.due_at || body.due_date)}
        )
        RETURNING id, title, description, status, priority, source, due_at, done_at, created_at`
      return json(res, 201, { activity: rows[0] })
    }

    return methodNotAllowed(res, ['GET', 'POST'])
  } catch (error) {
    return json(res, 500, { error: error.message })
  }
}
