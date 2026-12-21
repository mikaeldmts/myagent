import { db, ensureSchema } from './_lib/db.js'
import { requireAdmin } from './_lib/auth.js'
import { json, readBody, methodNotAllowed } from './_lib/http.js'
import { MAX_BYTES, cleanBase64, byteSize, safeName, cleanType } from './_lib/attach.js'

function paramFrom(req, name) {
  const fromQuery = req.query && req.query[name]
  if (fromQuery) return String(fromQuery)
  try {
    return new URL(req.url, 'http://localhost').searchParams.get(name) || ''
  } catch {
    return ''
  }
}

/** Attachments of the hub: list, upload and delete, for the logged-in admin. */
export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const activityId = paramFrom(req, 'activity_id')
      const rows = activityId
        ? await sql`
            SELECT id, activity_id, filename, content_type, size, source, created_at
            FROM public.nb_attachments
            WHERE activity_id = ${activityId}
            ORDER BY created_at DESC`
        : await sql`
            SELECT id, activity_id, filename, content_type, size, source, created_at
            FROM public.nb_attachments
            ORDER BY created_at DESC
            LIMIT 100`
      return json(res, 200, { attachments: rows })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const activityId = String(body.activity_id || '').trim()
      if (!activityId) return json(res, 400, { error: 'Informe activity_id.' })

      const base64 = cleanBase64(body.data_base64 || body.data)
      if (!base64) return json(res, 400, { error: 'Arquivo inválido. Envie data_base64 em base64.' })

      const size = byteSize(base64)
      if (size > MAX_BYTES) {
        return json(res, 413, { error: 'Arquivo grande demais. O limite é 2 MB por arquivo.' })
      }

      const rows = await sql`
        INSERT INTO public.nb_attachments (activity_id, filename, content_type, size, data, source)
        VALUES (
          ${activityId},
          ${safeName(body.filename)},
          ${cleanType(body.content_type)},
          ${size},
          decode(${base64}, 'base64'),
          'hub'
        )
        RETURNING id, activity_id, filename, content_type, size, created_at`
      if (!rows.length) return json(res, 500, { error: 'Falha ao salvar o arquivo.' })
      return json(res, 201, { attachment: rows[0] })
    }

    if (req.method === 'DELETE') {
      const id = paramFrom(req, 'id')
      if (!id) return json(res, 400, { error: 'Informe o id do anexo.' })
      await sql`DELETE FROM public.nb_attachments WHERE id = ${id}`
      return json(res, 200, { ok: true })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  } catch (error) {
    console.error('[attachments] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
