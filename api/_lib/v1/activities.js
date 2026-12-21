import { db, ensureSchema } from '../db.js'
import { requireApiKey } from '../auth.js'
import { json, readBody, methodNotAllowed } from '../http.js'

const PRIORITIES = ['alta', 'media', 'baixa']
const STATUSES = ['aberta', 'andamento', 'feita']

function text(value, max = 200) {
  return String(value ?? '').trim().slice(0, max)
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
      const id = idFrom(req)
      if (id) {
        const rows = await sql`
          SELECT id, title, description, status, priority, source, due_at, done_at, created_at, updated_at
          FROM public.nb_activities
          WHERE id = ${id}
          LIMIT 1`
        if (!rows.length) return json(res, 404, { error: 'Atividade não encontrada.' })

        const files = await sql`
          SELECT id, filename, content_type, size, source, created_at
          FROM public.nb_attachments
          WHERE activity_id = ${id}
          ORDER BY created_at DESC`
        return json(res, 200, {
          activity: rows[0],
          attachments: files.map((file) => ({ ...file, download: `/api/v1/files/${file.id}` })),
        })
      }

      const rows = await sql`
        SELECT
          a.id, a.title, a.description, a.status, a.priority, a.source,
          a.due_at, a.done_at, a.created_at,
          (SELECT count(*)::int FROM public.nb_attachments f WHERE f.activity_id = a.id) AS attachments
        FROM public.nb_activities a
        ORDER BY (a.status = 'feita'), a.created_at DESC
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

    if (req.method === 'PATCH') {
      const id = String((req.query && req.query.id) || '')
      if (!id) return json(res, 400, { error: 'Informe o id da atividade.' })

      const body = await readBody(req)
      const sets = []
      const values = []

      if (body.status !== undefined) {
        if (!STATUSES.includes(body.status)) {
          return json(res, 400, { error: 'Status inválido. Use aberta, andamento ou feita.' })
        }
        values.push(body.status)
        sets.push(`status = $${values.length}`)
        sets.push(`done_at = CASE WHEN $${values.length} = 'feita' THEN COALESCE(done_at, now()) ELSE NULL END`)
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

      if (!sets.length) return json(res, 400, { error: 'Nada para atualizar.' })

      values.push(id)
      const rows = await sql.query(
        `UPDATE public.nb_activities
         SET ${sets.join(', ')}, updated_at = now()
         WHERE id = $${values.length}
         RETURNING id, title, status, priority, due_at, done_at`,
        values,
      )
      if (!rows.length) return json(res, 404, { error: 'Atividade não encontrada.' })
      return json(res, 200, { activity: rows[0] })
    }

    if (req.method === 'DELETE') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da atividade. Use GET /activities para ver os ids.' })

      const rows = await sql`
        DELETE FROM public.nb_activities
        WHERE id = ${id}
        RETURNING id, title`
      if (!rows.length) return json(res, 404, { error: 'Atividade não encontrada.' })

      return json(res, 200, { ok: true, deleted: rows[0] })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE'])
  } catch (error) {
    console.error('[v1/activities] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
