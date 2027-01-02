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
  await sql`ALTER TABLE public.nb_activities ADD COLUMN IF NOT EXISTS conversation_id text`
  await sql`
    ALTER TABLE public.nb_activities
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now()`

  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_attachments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      activity_id uuid REFERENCES public.nb_activities(id) ON DELETE CASCADE,
      filename text NOT NULL,
      content_type text NOT NULL DEFAULT 'application/octet-stream',
      size integer NOT NULL DEFAULT 0,
      data bytea NOT NULL,
      source text NOT NULL DEFAULT 'hub',
      created_at timestamptz NOT NULL DEFAULT now()
    )`

  await sql`
    CREATE INDEX IF NOT EXISTS nb_attachments_activity_idx
    ON public.nb_attachments (activity_id, created_at DESC)`

  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_notes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      title text NOT NULL,
      body text,
      source text NOT NULL DEFAULT 'hub',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`

  await sql`ALTER TABLE public.nb_notes ADD COLUMN IF NOT EXISTS conversation_id text`

  // One row per visitor message, hashed by IP, for the public chat rate limit.
  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_visitor_hits (
      id bigserial PRIMARY KEY,
      ip_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`

  await sql`
    CREATE INDEX IF NOT EXISTS nb_visitor_hits_ip_idx
    ON public.nb_visitor_hits (ip_hash, created_at DESC)`

  // Simple key/value settings, such as the public chat security lock.
  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_settings (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`

  // /carcosa command activations, hashed by IP, counted against the hourly limit saved in nb_settings.
  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_urgent_hits (
      id bigserial PRIMARY KEY,
      ip_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`

  await sql`
    CREATE INDEX IF NOT EXISTS nb_urgent_hits_ip_idx
    ON public.nb_urgent_hits (ip_hash, created_at DESC)`

  // Urgent conversations (Muza) opened from the public chat with the /carcosa command.
  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_urgent_threads (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id text NOT NULL UNIQUE,
      token text,
      lang text NOT NULL DEFAULT 'pt',
      status text NOT NULL DEFAULT 'open',
      context text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      admin_seen_at timestamptz
    )`

  // Short code the visitor uses to resume the urgent chat later.
  await sql`ALTER TABLE public.nb_urgent_threads ADD COLUMN IF NOT EXISTS token text`
  // Last /carcosa activation message id; older replies and commands are ignored.
  await sql`
    ALTER TABLE public.nb_urgent_threads
    ADD COLUMN IF NOT EXISTS activated_after_id bigint NOT NULL DEFAULT 0`
  // Agent in front of the conversation: Leak stays first and calls Muza with @muza.
  await sql`
    ALTER TABLE public.nb_urgent_threads
    ADD COLUMN IF NOT EXISTS active_agent text NOT NULL DEFAULT 'leak'`
  // True after Muza calls Mikael with @mikael, until Mikael replies.
  await sql`
    ALTER TABLE public.nb_urgent_threads
    ADD COLUMN IF NOT EXISTS needs_mikael boolean NOT NULL DEFAULT false`
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS nb_urgent_threads_token_idx
    ON public.nb_urgent_threads (token)
    WHERE token IS NOT NULL`

  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_urgent_messages (
      id bigserial PRIMARY KEY,
      thread_id uuid NOT NULL REFERENCES public.nb_urgent_threads(id) ON DELETE CASCADE,
      role text NOT NULL,
      content text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`

  // 'agente' (agent reply), 'comando' (@muza, @leak, @mikael) and legacy 'triagem' / 'acompanhamento'.
  await sql`ALTER TABLE public.nb_urgent_messages ADD COLUMN IF NOT EXISTS kind text`
  // Legacy: visitor message answered by an 'acompanhamento' notice.
  await sql`ALTER TABLE public.nb_urgent_messages ADD COLUMN IF NOT EXISTS reply_to_id bigint`
  await sql`
    CREATE INDEX IF NOT EXISTS nb_urgent_messages_thread_idx
    ON public.nb_urgent_messages (thread_id, id)`
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS nb_urgent_messages_ack_idx
    ON public.nb_urgent_messages (thread_id, reply_to_id)
    WHERE kind = 'acompanhamento'`
  // Idempotency key for agent replies: a retry with the same key never creates a second message.
  // Audit of direct Muza notes. Keep the key identifier even after revocation.
  await sql`ALTER TABLE public.nb_urgent_messages ADD COLUMN IF NOT EXISTS notice_key_id uuid`
  await sql`ALTER TABLE public.nb_urgent_messages ADD COLUMN IF NOT EXISTS idempotency_key text`
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS nb_urgent_messages_idem_idx
    ON public.nb_urgent_messages (thread_id, idempotency_key)`

  // Atomic claim per Muza activation: only one verifier wins each (thread_id, trigger_message_id).
  await sql`
    CREATE TABLE IF NOT EXISTS public.nb_urgent_claims (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      thread_id uuid NOT NULL REFERENCES public.nb_urgent_threads(id) ON DELETE CASCADE,
      trigger_message_id bigint NOT NULL,
      worker_id text NOT NULL DEFAULT '',
      claim_token text NOT NULL UNIQUE,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (thread_id, trigger_message_id)
    )`

  // The message itself is the event. This index also covers pre-deploy history.
  await sql`
    CREATE INDEX IF NOT EXISTS nb_urgent_events_idx
    ON public.nb_urgent_messages (id)
    WHERE role = 'visitor' OR (role = 'leak' AND kind = 'comando' AND content = '@muza')`

  schemaReady = true
}
