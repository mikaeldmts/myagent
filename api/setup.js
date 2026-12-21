import { db } from './_lib/db.js'
import { ADMIN_EMAIL } from './_lib/auth.js'
import { signUpEmail } from './_lib/neonAuth.js'
import { json, readBody, requestOrigin, methodNotAllowed } from './_lib/http.js'

async function adminExists() {
  const sql = db()
  const rows = await sql`SELECT 1 AS ok FROM neon_auth."user" WHERE lower(email) = ${ADMIN_EMAIL} LIMIT 1`
  return rows.length > 0
}

/**
 * One-time admin creation.
 * Needs ADMIN_SETUP_CODE in the deploy. Works only while the admin does not exist.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    if (await adminExists()) {
      return json(res, 409, { error: 'A conta admin já existe. Faça login.' })
    }
  } catch (error) {
    console.error('[setup] admin check failed', error)
    return json(res, 500, { error: 'Falha ao ler o banco.' })
  }

  const expected = process.env.ADMIN_SETUP_CODE
  if (!expected) {
    return json(res, 503, {
      error:
        'O servidor não recebeu ADMIN_SETUP_CODE. No Vercel, abra o projeto > Settings > ' +
        'Environment Variables, confira o nome exato ADMIN_SETUP_CODE, marque Production ' +
        '(e Preview) e faça um novo Redeploy: deploys antigos não recebem variáveis novas.',
      envSeen: {
        ADMIN_SETUP_CODE: false,
        DATABASE_URL: Boolean(process.env.DATABASE_URL),
        NEON_AUTH_URL: Boolean(process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL),
      },
    })
  }

  const body = await readBody(req)
  const code = String(body.code || '').trim()
  const password = String(body.password || '')
  const name = String(body.name || 'Mikael Matos').trim()

  if (code !== expected.trim()) return json(res, 403, { error: 'Código de configuração inválido.' })
  if (password.length < 8) return json(res, 400, { error: 'A senha precisa de pelo menos 8 caracteres.' })

  try {
    await signUpEmail({
      email: ADMIN_EMAIL,
      password,
      name,
      origin: requestOrigin(req),
    })

    return json(res, 201, { ok: true, email: ADMIN_EMAIL })
  } catch (error) {
    console.error('[setup] sign up failed', error)
    return json(res, 500, { error: 'Falha ao criar a conta admin.' })
  }
}
