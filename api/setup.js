import { db } from './_lib/db.js'
import { ADMIN_EMAIL } from './_lib/auth.js'
import { signUpEmail } from './_lib/neonAuth.js'
import { json, readBody, requestOrigin, methodNotAllowed } from './_lib/http.js'

/**
 * One-time admin creation.
 * Needs ADMIN_SETUP_CODE in the deploy. Works only while the admin does not exist.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  const expected = process.env.ADMIN_SETUP_CODE
  if (!expected) {
    return json(res, 503, {
      error: 'Defina ADMIN_SETUP_CODE nas variáveis do deploy para liberar a configuração.',
    })
  }

  const body = await readBody(req)
  const code = String(body.code || '').trim()
  const password = String(body.password || '')
  const name = String(body.name || 'Mikael Matos').trim()

  if (code !== expected) return json(res, 403, { error: 'Código de configuração inválido.' })
  if (password.length < 8) return json(res, 400, { error: 'A senha precisa de pelo menos 8 caracteres.' })

  try {
    const sql = db()
    const rows = await sql`SELECT 1 AS ok FROM neon_auth."user" WHERE lower(email) = ${ADMIN_EMAIL} LIMIT 1`
    if (rows.length > 0) {
      return json(res, 409, { error: 'A conta admin já existe. Faça login.' })
    }

    await signUpEmail({
      email: ADMIN_EMAIL,
      password,
      name,
      origin: requestOrigin(req),
    })

    return json(res, 201, { ok: true, email: ADMIN_EMAIL })
  } catch (error) {
    return json(res, 500, { error: error.message || 'Falha ao criar a conta admin.' })
  }
}
