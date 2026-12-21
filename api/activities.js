import { db, ensureSchema } from './_lib/db.js'
import { requireAdmin } from './_lib/auth.js'
import { json, readBody, methodNotAllowed } from './_lib/http.js'

const PRIORITIES = ['alta', 'media', 'baixa']
const STATUSES = ['aberta', 'andamento', 'feita']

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
        SELECT
          a.id, a.title, a.description, a.status, a.priority, a.source,
          a.due_at, a.done_at, a.created_at, a.updated_at,
          (SELECT count(*)::int FROM public.nb_attachments f WHERE f.activity_id = a.id) AS attachments
        FROM public.nb_activities a
        ORDER BY (a.status = 'feita'), a.created_at DESC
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
        VALUES (
          ${title},
          ${text(body.description, 4000) || null},
          ${priority},
          'hub',
          ${dateOrNull(body.due_at)}
        )
        RETURNING id, title`
      return json(res, 201, { activity: rows[0] })
    }

    if (req.method === 'PATCH') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da atividade.' })

      const body = await readBody(req)
      const sets = []
      const values = []

      if (body.title !== undefined) {
        const title = text(body.title)
        if (!title) return json(res, 400, { error: 'O título não pode ficar vazio.' })
        values.push(title)
        sets.push(`title = $${values.length}`)
      }
      if (body.description !== undefined) {
        values.push(text(body.description, 4000) || null)
        sets.push(`description = $${values.length}`)
      }
      if (body.priority !== undefined) {
        if (!PRIORITIES.includes(body.priority)) {
          return json(res, 400, { error: 'Prioridade inválida. Use alta, media ou baixa.' })
        }
        values.push(body.priority)
        sets.push(`priority = $${values.length}`)
      }
      if (body.due_at !== undefined) {
        values.push(dateOrNull(body.due_at))
        sets.push(`due_at = $${values.length}`)
      }
      if (body.status !== undefined) {
        if (!STATUSES.includes(body.status)) {
          return json(res, 400, { error: 'Status inválido. Use aberta, andamento ou feita.' })
        }
        values.push(body.status)
        sets.push(`status = $${values.length}`)
        sets.push(`done_at = CASE WHEN $${values.length} = 'feita' THEN COALESCE(done_at, now()) ELSE NULL END`)
      }

      if (!sets.length) return json(res, 400, { error: 'Nada para atualizar.' })

      values.push(id)
      const rows = await sql.query(
        `UPDATE public.nb_activities
         SET ${sets.join(', ')}, updated_at = now()
         WHERE id = $${values.length}
         RETURNING id`,
        values,
      )
      if (!rows.length) return json(res, 404, { error: 'Atividade não encontrada.' })
      return json(res, 200, { ok: true, id: rows[0].id })
    }

    if (req.method === 'DELETE') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da atividade.' })
      await sql`DELETE FROM public.nb_activities WHERE id = ${id}`
      return json(res, 200, { ok: true })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE'])
  } catch (error) {
    console.error('[activities] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
