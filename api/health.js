import { db } from './_lib/db.js'
import { ADMIN_EMAIL } from './_lib/auth.js'
import { json } from './_lib/http.js'

export default async function handler(req, res) {
  let adminExists = null
  let dbError = null

  try {
    const sql = db()
    const rows = await sql`SELECT 1 AS ok FROM neon_auth."user" WHERE lower(email) = ${ADMIN_EMAIL} LIMIT 1`
    adminExists = rows.length > 0
  } catch (error) {
    adminExists = null
    dbError = error.message || 'Falha ao ler o banco.'
  }

  json(res, 200, {
    ok: true,
    service: 'nb-professional',
    api: 'v1',
    adminExists,
    dbError,
    // Which deploy answered this call. Compare with the last commit on GitHub.
    deploy: {
      commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null,
      env: process.env.VERCEL_ENV || null,
      url: process.env.VERCEL_URL || null,
    },
    // Only presence flags, never the values. Helps to debug the deploy.
    env: {
      ADMIN_SETUP_CODE: Boolean(process.env.ADMIN_SETUP_CODE),
      DATABASE_URL: Boolean(process.env.DATABASE_URL),
      NEON_AUTH_URL: Boolean(process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL),
    },
  })
}
