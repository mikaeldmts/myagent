import { createHash } from 'node:crypto'
import { db, ensureSchema } from './db.js'
import { bearerToken } from './http.js'

export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mikaelmatos.adm@gmail.com').toLowerCase().trim()

function hashKey(value) {
  return createHash('sha256').update(value).digest('hex')
}

/** Admin check: the bearer token must be a live Neon Auth session for ADMIN_EMAIL. */
export async function requireAdmin(req) {
  const token = bearerToken(req)
  if (!token) return { error: 'Token de sessão ausente.', status: 401 }

  try {
    const sql = db()
    const rows = await sql`
      SELECT u.id, u.email, u.name
      FROM neon_auth."session" s
      JOIN neon_auth."user" u ON u.id = s."userId"
      WHERE s.token = ${token} AND s."expiresAt" > now()
      LIMIT 1`
    const user = rows[0]
    if (!user) return { error: 'Sessão inválida ou expirada.', status: 401 }
    if (String(user.email).toLowerCase() !== ADMIN_EMAIL) {
      return { error: 'Acesso restrito ao administrador.', status: 403 }
    }
    return { user }
  } catch (error) {
    return { error: error.message || 'Falha ao validar a sessão.', status: 500 }
  }
}

/** API key check for external apps (Meta Muse, etc.). */
export async function requireApiKey(req) {
  const key = bearerToken(req)
  if (!key) return { error: 'Chave de API ausente.', status: 401 }

  try {
    await ensureSchema()
    const sql = db()
    const rows = await sql`
      SELECT id, name, prefix
      FROM public.nb_api_keys
      WHERE key_hash = ${hashKey(key)} AND revoked_at IS NULL
      LIMIT 1`
    const record = rows[0]
    if (!record) return { error: 'Chave de API inválida ou revogada.', status: 401 }

    await sql`UPDATE public.nb_api_keys SET last_used_at = now() WHERE id = ${record.id}`
    return { key: record }
  } catch (error) {
    return { error: error.message || 'Falha ao validar a chave.', status: 500 }
  }
}

export function newApiKey() {
  const secret = `nb_${createHash('sha256')
    .update(`${Date.now()}-${Math.random()}-${process.hrtime.bigint()}`)
    .digest('hex')}`
  return { secret, hash: hashKey(secret), prefix: secret.slice(0, 12) }
}
