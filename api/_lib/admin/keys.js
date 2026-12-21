import { db, ensureSchema } from '../db.js'
import { requireAdmin, newApiKey } from '../auth.js'
import { json, readBody, methodNotAllowed } from '../http.js'

export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, name, prefix, created_at, last_used_at, revoked_at
        FROM public.nb_api_keys
        ORDER BY created_at DESC
        LIMIT 100`
      return json(res, 200, { keys: rows })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const name = String(body.name || '').trim() || 'Nova chave'
      const { secret, hash, prefix } = newApiKey()
      const rows = await sql`
        INSERT INTO public.nb_api_keys (name, prefix, key_hash)
        VALUES (${name}, ${prefix}, ${hash})
        RETURNING id, name, prefix, created_at`
      return json(res, 201, { key: rows[0], secret })
    }

    if (req.method === 'DELETE') {
      const id = String(req.query?.id || '').trim()
      if (!id) return json(res, 400, { error: 'Informe o id da chave.' })
      await sql`UPDATE public.nb_api_keys SET revoked_at = now() WHERE id = ${id}`
      return json(res, 200, { ok: true })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  } catch (error) {
    console.error('[admin/keys] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}
