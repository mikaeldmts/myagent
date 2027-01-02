import { randomBytes } from 'node:crypto'
import { db, ensureSchema } from '../db.js'
import { requireApiKey } from '../auth.js'
import {
  CLAIM_TTL_SECONDS,
  extractCommands,
  MUZA_COMMANDS,
  cleanIdempotencyKey,
  urgentMuzaReply,
  pendingTrigger,
  lockThread,
  urgentPendingThreads,
} from '../urgent.js'
import { json, readBody, methodNotAllowed } from '../http.js'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_REPLY = 2000
const MAX_PREVIEW = 200
const MAX_MESSAGES = 50

function cleanId(value) {
  const id = String(value ?? '').trim()
  return UUID_RE.test(id) ? id : ''
}

function cleanTriggerId(value) {
  const raw = String(value ?? '').trim()
  if (!/^\d{1,19}$/.test(raw)) return ''
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 ? id : ''
}

function searchParams(req) {
  try {
    return new URL(req.url || '/', 'http://localhost').searchParams
  } catch {
    return new URLSearchParams()
  }
}

function idFromQuery(req) {
  const fromQuery = req.query && req.query.id
  if (fromQuery) return String(fromQuery)
  return searchParams(req).get('id') || ''
}

function wantsAll(req) {
  const fromQuery = req.query && req.query.all
  const value = fromQuery ? String(fromQuery) : searchParams(req).get('all')
  return value === '1' || value === 'true'
}

function messageView(row) {
  return {
    id: Number(row.id),
    role: row.role,
    kind: row.kind || null,
    content: row.content,
    created_at: row.created_at,
  }
}

function previewOf(value) {
  return String(value ?? '').trim().slice(0, MAX_PREVIEW)
}

export async function urgentEvents(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  const after = String(req.query?.after ?? searchParams(req).get('after') ?? '0')
  if (!/^\d{1,19}$/.test(after) || BigInt(after) > 9223372036854775807n) {
    return json(res, 400, { error: 'Cursor inválido.' })
  }
  try {
    await ensureSchema()
    const sql = db()
    const events = await sql`
      SELECT id::text AS event_id, thread_id, id::text AS trigger_message_id,
             CASE WHEN role = 'visitor' THEN 'visitor' ELSE 'muza_requested' END AS type,
             created_at
      FROM public.nb_urgent_messages
      WHERE id > ${after}::bigint
        AND (role = 'visitor' OR (role = 'leak' AND kind = 'comando' AND content = '@muza'))
      ORDER BY id ASC LIMIT 100`
    return json(res, 200, { events, next_after: events.at(-1)?.event_id ?? after })
  } catch (error) {
    console.error('[v1/urgent-events] failed', error)
    return json(res, 500, { error: 'Falha ao consultar eventos.' })
  }
}

/**
 * Atomic claim of a Muza activation (POST /api/v1/urgent-claim).
 * Body: { thread_id, trigger_message_id, worker_id }. Only one verifier wins
 * each (thread_id, trigger_message_id); the winner gets a short-lived claim_token.
 */
export async function claimUrgent(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  try {
    await ensureSchema()
    const sql = db()
    const body = await readBody(req)
    const id = cleanId(body.thread_id ?? body.id)
    if (!id) return json(res, 400, { error: 'Informe o thread_id da conversa.' })
    const triggerId = cleanTriggerId(body.trigger_message_id ?? body.message_id)
    if (!triggerId) {
      return json(res, 400, { error: 'Informe o trigger_message_id (id da mensagem que gerou a pendência).' })
    }
    const workerId = String(body.worker_id ?? '').trim().slice(0, 100) || 'worker'

    const threads = await sql`
      SELECT id, status
      FROM public.nb_urgent_threads
      WHERE id = ${id}::uuid
      LIMIT 1`
    if (!threads.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
    if (threads[0].status !== 'open') {
      return json(res, 409, { error: 'Conversa encerrada. Não há o que reivindicar.' })
    }

    const trigger = await sql`
      SELECT id
      FROM public.nb_urgent_messages
      WHERE id = ${triggerId} AND thread_id = ${id}::uuid
      LIMIT 1`
    if (!trigger.length) {
      return json(res, 400, { error: 'Mensagem de acionamento não encontrada nesta conversa.' })
    }

    const token = randomBytes(24).toString('hex')
    // Conditional upsert: inserts a new claim or takes over an expired one, atomically.
    const [, claimed] = await sql.transaction([
      lockThread(sql, id),
      sql`
        INSERT INTO public.nb_urgent_claims (thread_id, trigger_message_id, worker_id, claim_token, expires_at)
        SELECT ${id}::uuid, ${triggerId}::bigint, ${workerId}, ${token}, clock_timestamp() + (${CLAIM_TTL_SECONDS}::int * interval '1 second')
        FROM public.nb_urgent_threads t
        WHERE t.id = ${id}::uuid AND (${pendingTrigger(sql)}) = ${triggerId}::bigint
        ON CONFLICT (thread_id, trigger_message_id) DO UPDATE
          SET worker_id = EXCLUDED.worker_id,
              claim_token = EXCLUDED.claim_token,
              expires_at = EXCLUDED.expires_at,
              created_at = now()
          WHERE public.nb_urgent_claims.expires_at <= clock_timestamp()
        RETURNING trigger_message_id, worker_id, claim_token, expires_at`,
    ])
    if (claimed.length) {
      return json(res, 200, {
        ok: true,
        claimed: true,
        thread_id: id,
        trigger_message_id: Number(claimed[0].trigger_message_id),
        worker_id: claimed[0].worker_id,
        claim_token: claimed[0].claim_token,
        expires_at: claimed[0].expires_at,
      })
    }

    const current = await sql`
      SELECT worker_id, expires_at,
        GREATEST(0, CEIL(EXTRACT(EPOCH FROM (expires_at - now()))))::int AS retry_after_seconds
      FROM public.nb_urgent_claims
      WHERE thread_id = ${id}::uuid AND trigger_message_id = ${triggerId}
      LIMIT 1`
    if (!current.length || !Number(current[0].retry_after_seconds)) {
      return json(res, 409, { ok: false, claimed: false, code: 'not_pending', error: 'Acionamento sem pendência atual.' })
    }
    return json(res, 409, {
      ok: false,
      claimed: false,
      error: 'Já reivindicado por outro verificador. Não responda esta conversa.',
      thread_id: id,
      trigger_message_id: triggerId,
      worker_id: current[0]?.worker_id || '',
      expires_at: current[0]?.expires_at || null,
      retry_after_seconds: Number(current[0]?.retry_after_seconds) || 0,
    })
  } catch (error) {
    console.error('[v1/urgent-claim] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}

/**
 * Urgent chat for external apps (API key), read and reply.
 * Only open threads and messages are exposed; visitor token and conversation_id stay private.
 */
export default async function handler(req, res) {
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  try {
    await ensureSchema()
    const sql = db()

    if (req.method === 'GET') {
      const rawId = idFromQuery(req)
      if (rawId) {
        const id = cleanId(rawId)
        if (!id) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
        const threads = await sql`
          SELECT id, status
          FROM public.nb_urgent_threads
          WHERE id = ${id}::uuid
          LIMIT 1`
        if (!threads.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })

        const messages = await sql`
          SELECT id, role, content, kind, created_at
          FROM public.nb_urgent_messages
          WHERE thread_id = ${id}::uuid
          ORDER BY id DESC
          LIMIT ${MAX_MESSAGES}`
        return json(res, 200, {
          thread: { id: threads[0].id, status: threads[0].status },
          messages: messages.reverse().map(messageView),
        })
      }

      if (wantsAll(req)) {
        const rows = await sql`
          WITH last_mikael AS (
            SELECT thread_id, max(id) AS id
            FROM public.nb_urgent_messages
            WHERE role = 'mikael'
            GROUP BY thread_id
          ),
          last_msg AS (
            SELECT DISTINCT ON (m.thread_id)
                   m.thread_id, m.role, m.content, m.created_at
            FROM public.nb_urgent_messages m
            JOIN public.nb_urgent_threads t ON t.id = m.thread_id
            WHERE t.status = 'open'
            ORDER BY m.thread_id, m.id DESC
          ),
          unanswered AS (
            SELECT m.thread_id, count(*)::int AS n
            FROM public.nb_urgent_messages m
            JOIN public.nb_urgent_threads t ON t.id = m.thread_id
            LEFT JOIN last_mikael lm ON lm.thread_id = m.thread_id
            WHERE t.status = 'open' AND m.role = 'visitor' AND m.id > COALESCE(lm.id, 0)
            GROUP BY m.thread_id
          )
          SELECT t.id AS thread_id,
                 t.status,
                 (${pendingTrigger(sql)}) IS NOT NULL AS pending,
                 COALESCE(u.n, 0)::int AS unanswered_count,
                 COALESCE(last.role, '') AS last_message_role,
                 last.content,
                 COALESCE(last.created_at, t.updated_at, t.created_at) AS last_message_at
          FROM public.nb_urgent_threads t
          LEFT JOIN last_msg last ON last.thread_id = t.id
          LEFT JOIN unanswered u ON u.thread_id = t.id
          WHERE t.status = 'open'
          ORDER BY last_message_at DESC, t.updated_at DESC
          LIMIT 50`

        const threads = rows.map((row) => {
          const unansweredCount = Number(row.unanswered_count) || 0
          return {
            thread_id: row.thread_id,
            status: row.status,
            pending: row.pending,
            unanswered_count: unansweredCount,
            last_message_at: row.last_message_at,
            last_message_role: row.last_message_role || '',
            preview: previewOf(row.content),
          }
        })
        return json(res, 200, { threads, threads_count: threads.length })
      }

      const rows = await urgentPendingThreads(sql, 50)
      const pending = rows.map((row) => ({
        thread_id: row.thread_id,
        last_visitor_message_at: row.last_visitor_message_at,
        unanswered_count: Number(row.unanswered_count) || 0,
        preview: previewOf(row.preview),
      }))
      return json(res, 200, { pending, pending_count: pending.length })
    }

    if (req.method === 'POST') {
      const body = await readBody(req)
      const id = cleanId(body.thread_id ?? body.id)
      if (!id) return json(res, 400, { error: 'Informe o thread_id da conversa.' })

      const threads = await sql`
        SELECT id, status, COALESCE(active_agent, 'leak') AS active_agent
        FROM public.nb_urgent_threads
        WHERE id = ${id}::uuid
        LIMIT 1`
      if (!threads.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
      if (threads[0].status !== 'open') {
        return json(res, 409, { error: 'Conversa encerrada. Reabra para responder.' })
      }

      const content = String(body.content ?? '').trim().slice(0, MAX_REPLY)
      if (!content) return json(res, 400, { error: 'Escreva uma resposta.' })

      const headerKey = req.headers && (req.headers['idempotency-key'] || req.headers['Idempotency-Key'])
      let idemKey = cleanIdempotencyKey(body.idempotency_key || headerKey)
      if (idemKey) idemKey = `k:${idemKey}`
      const triggerId = cleanTriggerId(body.trigger_message_id)
      const claimToken = String(body.claim_token ?? '').trim()
      if (body.trigger_message_id != null && !triggerId) return json(res, 400, { error: 'Acionamento inválido.' })
      let claim = null
      if (claimToken) {
        const claims = await sql`
          SELECT trigger_message_id, worker_id, expires_at, (expires_at > now()) AS valid
          FROM public.nb_urgent_claims
          WHERE thread_id = ${id}::uuid AND claim_token = ${claimToken}
          LIMIT 1`
        if (!claims.length) {
          return json(res, 409, {
            error: 'Claim inválido. Reivindique a conversa antes de responder.',
            code: 'claim_invalid',
          })
        }
        claim = claims[0]
        if (triggerId && triggerId !== Number(claim.trigger_message_id)) {
          return json(res, 409, { code: 'claim_invalid', error: 'Claim de outro acionamento.' })
        }
        if (!idemKey) idemKey = `t:${id}:${Number(claim.trigger_message_id)}`
      }
      if (!idemKey && triggerId) idemKey = `t:${id}:${triggerId}`

      // Reply from the Muza channel (external Muse agent / Mikael). @leak returns the chat to Leak.
      const saved = await urgentMuzaReply(sql, id, content, {
        idempotencyKey: idemKey,
        triggerId: claim?.trigger_message_id || triggerId,
        claimToken,
        markSeen: true,
      })
      if (saved?.conflict) {
        return json(res, 409, {
          code: claim && !claim.valid ? 'claim_expired' : 'not_pending',
          error: 'Claim expirado ou acionamento sem pendência atual.',
        })
      }
      if (!saved) return json(res, 500, { error: 'Não consegui salvar a resposta agora. Tente de novo.' })
      if (saved.duplicate) {
        return json(res, 200, {
          ok: true,
          duplicate: true,
          message: saved.message ? messageView(saved.message) : null,
          command: saved.command || undefined,
          active_agent: saved.active_agent,
        })
      }
      return json(res, 201, {
        ok: true,
        message: messageView(saved.message),
        command: saved.command || undefined,
        active_agent: saved.active_agent,
      })
    }

    if (req.method === 'DELETE') {
      let rawId = idFromQuery(req)
      if (!rawId) {
        const body = await readBody(req)
        rawId = body.thread_id || body.id || ''
      }
      const id = cleanId(rawId)
      if (!id) return json(res, 400, { error: 'Informe o id da conversa. Use GET /urgent para ver os ids.' })

      const rows = await sql`
        DELETE FROM public.nb_urgent_threads
        WHERE id = ${id}::uuid
        RETURNING id`
      if (!rows.length) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
      return json(res, 200, { ok: true, deleted: { id: rows[0].id } })
    }

    return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  } catch (error) {
    console.error('[v1/urgent] failed', error)
    return json(res, 500, { error: 'Falha ao falar com o banco agora. Tente de novo.' })
  }
}


// Explicit operator action, never a substitute for claiming a pending turn.
export async function urgentNotice(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  try {
    const body = await readBody(req)
    const id = cleanId(body?.thread_id)
    const content = typeof body?.content === 'string' ? body.content.trim() : ''
    if (!id || !content || content.length > MAX_REPLY || content.includes('\0') ||
        !extractCommands(content, MUZA_COMMANDS).clean) {
      return json(res, 400, { error: 'Informe thread_id e um recado de até 2000 caracteres.' })
    }
    const key = body.idempotency_key ?? req.headers?.['idempotency-key'] ?? req.headers?.['Idempotency-Key']
    if (key != null && (typeof key !== 'string' || !key.trim() || key.length > 200 || key.includes('\0'))) {
      return json(res, 400, { error: 'Chave de idempotência inválida.' })
    }
    const sql = db()
    const [thread] = await sql`SELECT status FROM public.nb_urgent_threads WHERE id = ${id}::uuid`
    if (!thread) return json(res, 404, { error: 'Conversa urgente não encontrada.' })
    if (thread.status !== 'open') return json(res, 409, { error: 'Conversa encerrada.' })

    const saved = await urgentMuzaReply(sql, id, content, {
      noticeKeyId: auth.key.id,
      idempotencyKey: key ? `notice:${key.trim()}` : null,
      markSeen: true,
    })
    if (saved?.conflict) return json(res, 409, { error: 'Conversa encerrada ou com pendência. Confira /urgent.' })
    return json(res, saved.duplicate ? 200 : 201, {
      ok: true, duplicate: Boolean(saved.duplicate), message: messageView(saved.message),
      command: saved.command || undefined, active_agent: saved.active_agent,
    })
  } catch (error) {
    console.error('[v1/urgent-notice] failed', error)
    return json(res, 500, { error: 'Falha ao salvar o recado.' })
  }
}
