import { db } from '../db.js'
import { requireAdmin } from '../auth.js'
import { signUpEmail } from '../neonAuth.js'
import { json, readBody, requestOrigin, methodNotAllowed } from '../http.js'

export default async function handler(req, res) {
  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  if (req.method === 'GET') {
    try {
      const sql = db()
      const rows = await sql`
        SELECT id, name, email, "createdAt" AS created_at
        FROM neon_auth."user"
        ORDER BY "createdAt" DESC
        LIMIT 200`
      return json(res, 200, { users: rows })
    } catch (error) {
      console.error('[admin/users] read failed', error)
      return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
    }
  }

  if (req.method === 'POST') {
    const body = await readBody(req)
    const email = String(body.email || '').trim().toLowerCase()
    const password = String(body.password || '')
    const name = String(body.name || '').trim()

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json(res, 400, { error: 'Informe um e-mail válido.' })
    }
    if (password.length < 8) {
      return json(res, 400, { error: 'A senha precisa de pelo menos 8 caracteres.' })
    }

    try {
      await signUpEmail({
        email,
        password,
        name: name || email.split('@')[0],
        origin: requestOrigin(req),
      })
      return json(res, 201, { ok: true, email })
    } catch (error) {
      return json(res, 400, { error: error.message })
    }
  }

  return methodNotAllowed(res, ['GET', 'POST'])
}
