import { createHash } from 'node:crypto'
import { jwtVerify, createRemoteJWKSet } from 'jose'
import { db, ensureSchema } from './db.js'
import { bearerToken } from './http.js'

export const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mikaelmatos.adm@gmail.com').toLowerCase().trim()

function hashKey(value) {
  return createHash('sha256').update(value).digest('hex')
}

function authBaseUrl() {
  return (process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL || '').replace(/\/+$/, '')
}

let cachedJwks = null
let cachedJwksUrl = ''

/** Public keys of Neon Auth, used to check the JWT signature. */
function remoteJwks(base) {
  const url = `${base}/.well-known/jwks.json`
  if (!cachedJwks || cachedJwksUrl !== url) {
    cachedJwks = createRemoteJWKSet(new URL(url))
    cachedJwksUrl = url
  }
  return cachedJwks
}

function isJwt(token) {
  return token.split('.').length === 3
}

/** Check a Neon Auth JWT: signature, issuer and expiry. Returns its payload. */
async function verifyJwt(token) {
  const base = authBaseUrl()
  if (!base) throw new Error('NEON_AUTH_URL não está no deploy.')
  const { payload } = await jwtVerify(token, remoteJwks(base), {
    issuer: new URL(base).origin,
  })
  return payload
}

/** Admin check: the bearer token must belong to ADMIN_EMAIL and be valid. */
export async function requireAdmin(req) {
  const token = bearerToken(req)
  if (!token) {
    return {
      status: 401,
      error: 'A sessão não enviou token. Saia e entre de novo.',
      diag: { step: 'token', tokenLength: 0 },
    }
  }

  if (isJwt(token)) {
    try {
      const payload = await verifyJwt(token)
      const email = String(payload.email || '').toLowerCase()
      if (!email) {
        return {
          status: 401,
          error: 'O token não tem e-mail.',
          diag: { step: 'jwt', claims: Object.keys(payload) },
        }
      }
      if (email !== ADMIN_EMAIL) {
        return { status: 403, error: 'Esta conta não é o administrador.', diag: { step: 'email' } }
      }
      return { user: { id: payload.sub, email, name: payload.name || '' } }
    } catch (error) {
      return {
        status: 401,
        error: `Token não validado: ${error.message || 'assinatura inválida'}. Saia e entre de novo.`,
        diag: { step: 'jwt-verify', code: error.code || error.name || 'error' },
      }
    }
  }

  // Opaque session token: check it in the Neon Auth session table.
  try {
    const sql = db()
    const rows = await sql`
      SELECT u.id, u.email, u.name, s."expiresAt"
      FROM neon_auth."session" s
      JOIN neon_auth."user" u ON u.id = s."userId"
      WHERE s.token = ${token}
      LIMIT 1`

    const user = rows[0]
    if (!user) {
      return {
        status: 401,
        error: 'O banco não achou esta sessão.',
        diag: { step: 'session', tokenLength: token.length },
      }
    }
    if (new Date(user.expiresAt).getTime() <= Date.now()) {
      return { status: 401, error: 'A sessão expirou. Saia e entre de novo.', diag: { step: 'expired' } }
    }
    if (String(user.email).toLowerCase() !== ADMIN_EMAIL) {
      return { status: 403, error: 'Esta conta não é o administrador.', diag: { step: 'email' } }
    }
    return { user }
  } catch (error) {
    console.error('[auth] session check failed', error)
    return {
      status: 500,
      error: 'Falha ao validar a sessão.',
      diag: { step: 'query' },
    }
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
    console.error('[auth] key check failed', error)
    return { error: 'Falha ao validar a chave.', status: 500 }
  }
}

export function newApiKey() {
  const secret = `nb_${createHash('sha256')
    .update(`${Date.now()}-${Math.random()}-${process.hrtime.bigint()}`)
    .digest('hex')}`
  return { secret, hash: hashKey(secret), prefix: secret.slice(0, 12) }
}
