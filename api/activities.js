import { db, ensureSchema } from './_lib/db.js'
import { requireAdmin } from './_lib/auth.js'
import { json, readBody, methodNotAllowed } from './_lib/http.js'

const PRIORITIES = ['alta', 'media', 'baixa']
const STATUSES = ['aberta', 'feita']

function text(value, max = 200) {
  return String(value ?? '').trim().slice(0, max)
}

function dateOrNull(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

function idFrom(req) {
  const fromQuery = req.query && req.query.id
  if (fromQuery) return String(fromQuery)
  try {
    return new URL(req.url, 'http://localhost').searchParams.get('id') || ''
  } catch {
    return ''
  }
}

/** Activities of the hub, for the logged-in admin. */
export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, title, description, status, priority, source, due_at, done_at, created_at
        FROM public.nb_activities
        ORDER BY (done_at IS NULL) DESC, created_at DESC
        LIMIT 200`
      return json(res, 200, { activities: rows })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const title = text(body.title)
      if (!title) return json(res, 400, { error: 'Informe o título da atividade.' })

      const priority = PRIORITIES.includes(body.priority) ? body.priority : 'media'
      const rows = await sql`
        INSERT INTO public.nb_activities (title, description, priority, source, due_at)
        VALUES (${title}, ${text(body.description, 2000) || null}, ${priority}, 'hub', ${dateOrNull(body.due_at)})
        RETURNING id, title, description, status, priority, source, due_at, done_at, created_at`
      return json(res, 201, { activity: rows[0] })
    }

    if (req.method === 'PATCH') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da atividade.' })

      const body = await readBody(req)
      if (!STATUSES.includes(body.status)) {
        return json(res, 400, { error: 'Status inválido. Use aberta ou feita.' })
      }
      const done = body.status === 'feita'

      const rows = await sql`
        UPDATE public.nb_activities
        SET status = ${body.status}, done_at = ${done ? new Date().toISOString() : null}
        WHERE id = ${id}
        RETURNING id, title, description, status, priority, source, due_at, done_at, created_at`
      if (!rows.length) return json(res, 404, { error: 'Atividade não encontrada.' })
      return json(res, 200, { activity: rows[0] })
    }

    if (req.method === 'DELETE') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da atividade.' })
      await sql`DELETE FROM public.nb_activities WHERE id = ${id}`
      return json(res, 200, { ok: true })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE'])
  } catch (error) {
    return json(res, 500, { error: error.message })
  }
}
