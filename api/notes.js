import { db, ensureSchema } from './_lib/db.js'
import { requireAdmin } from './_lib/auth.js'
import { json, readBody, methodNotAllowed } from './_lib/http.js'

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

/** Notes of the hub, for the logged-in admin. Notes are not activities. */
export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, title, body, source, created_at, updated_at
        FROM public.nb_notes
        ORDER BY updated_at DESC
        LIMIT 200`
      return json(res, 200, { notes: rows })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const title = text(body.title)
      if (!title) return json(res, 400, { error: 'Informe o título da anotação.' })

      const rows = await sql`
        INSERT INTO public.nb_notes (title, body, source)
        VALUES (${title}, ${text(body.body, 10000) || null}, 'hub')
        RETURNING id, title, body, source, created_at, updated_at`
      return json(res, 201, { note: rows[0] })
    }

    if (req.method === 'PATCH') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da anotação.' })

      const body = await readBody(req)
      const sets = []
      const values = []

      if (body.title !== undefined) {
        const title = text(body.title)
        if (!title) return json(res, 400, { error: 'O título não pode ficar vazio.' })
        values.push(title)
        sets.push(`title = $${values.length}`)
      }
      if (body.body !== undefined) {
        values.push(text(body.body, 10000) || null)
        sets.push(`body = $${values.length}`)
      }

      if (!sets.length) return json(res, 400, { error: 'Nada para atualizar.' })

      values.push(id)
      const rows = await sql.query(
        `UPDATE public.nb_notes
         SET ${sets.join(', ')}, updated_at = now()
         WHERE id = $${values.length}
         RETURNING id, title, body, source, created_at, updated_at`,
        values,
      )
      if (!rows.length) return json(res, 404, { error: 'Anotação não encontrada.' })
      return json(res, 200, { note: rows[0] })
    }

    if (req.method === 'DELETE') {
      const id = idFrom(req)
      if (!id) return json(res, 400, { error: 'Informe o id da anotação.' })
      const rows = await sql`
        DELETE FROM public.nb_notes
        WHERE id = ${id}
        RETURNING id`
      if (!rows.length) return json(res, 404, { error: 'Anotação não encontrada.' })
      return json(res, 200, { ok: true, id: rows[0].id })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'PATCH', 'DELETE'])
  } catch (error) {
    console.error('[notes] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
