import { db, ensureSchema } from '../db.js'
import { requireApiKey } from '../auth.js'
import { json, readBody, methodNotAllowed } from '../http.js'
import { cleanBase64, byteSize, safeName, cleanType, MAX_BYTES } from '../attach.js'

function paramFrom(req, name) {
  const fromQuery = req.query && req.query[name]
  if (fromQuery) return String(fromQuery)
  try {
    return new URL(req.url, 'http://localhost').searchParams.get(name) || ''
  } catch {
    return ''
  }
}

/** Attachments for external apps (Meta Muse and others), with an API key. */
export default async function handler(req, res) {
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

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
      return json(res, 200, {
        attachments: rows.map((row) => ({ ...row, download: `/api/v1/files/${row.id}` })),
      })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const activityId = String(body.activity_id || '').trim()
      if (!activityId) return json(res, 400, { error: 'Informe activity_id. Use GET /activities para ver os ids.' })

      const exists = await sql`SELECT id FROM public.nb_activities WHERE id = ${activityId} LIMIT 1`
      if (!exists.length) return json(res, 404, { error: 'Atividade não encontrada.' })

      const base64 = cleanBase64(body.data_base64 || body.file_base64 || body.content_base64)
      if (!base64) {
        return json(res, 400, {
          error: 'Envie o arquivo em base64 no campo data_base64, com filename e content_type.',
        })
      }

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
          ${String(auth.key.name || 'api').slice(0, 60)}
        )
        RETURNING id, activity_id, filename, content_type, size, created_at`
      if (!rows.length) return json(res, 500, { error: 'Falha ao salvar o arquivo.' })
      return json(res, 201, {
        attachment: { ...rows[0], download: `/api/v1/files/${rows[0].id}` },
      })
    }

    if (req.method === 'DELETE') {
      const id = paramFrom(req, 'id')
      if (!id) return json(res, 400, { error: 'Informe o id do anexo. Use GET /attachments para ver os ids.' })

      const rows = await sql`
        DELETE FROM public.nb_attachments
        WHERE id = ${id}
        RETURNING id, filename`
      if (!rows.length) return json(res, 404, { error: 'Anexo não encontrado.' })

      return json(res, 200, { ok: true, deleted: rows[0] })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  } catch (error) {
    console.error('[v1/attachments] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
