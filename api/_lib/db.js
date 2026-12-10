import { neon } from '@neondatabase/serverless'

let schemaReady = false

export function db() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL não configurada no deploy.')
  return neon(url)
}

export async function ensureSchema() {
  if (schemaReady) return
  const sql = db()

  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_api_keys (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      prefix text NOT NULL,
      key_hash text NOT NULL UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_used_at timestamptz,
      revoked_at timestamptz
    )`

  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_activities (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL,
      status text NOT NULL DEFAULT 'aberta',
      priority text NOT NULL DEFAULT 'media',
      source text NOT NULL DEFAULT 'hub',
      created_by text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`

  await sql`ALTER TABLE public.nb_activities ADD COLUMN IF NOT EXISTS description text`
  await sql`ALTER TABLE public.nb_activities ADD COLUMN IF NOT EXISTS due_at timestamptz`
  await sql`ALTER TABLE public.nb_activities ADD COLUMN IF NOT EXISTS done_at timestamptz`

  schemaReady = true
}
