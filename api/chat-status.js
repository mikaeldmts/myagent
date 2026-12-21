import { db, ensureSchema } from './_lib/db.js'
import { getChatState } from './_lib/chatState.js'
import { json, methodNotAllowed } from './_lib/http.js'

/** Public status of the visitor chat: enabled or paused, with the warning message. */
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  try {
    await ensureSchema()
    const lang = String(req.query?.lang || '') === 'en' ? 'en' : 'pt'
    const state = await getChatState(db(), lang)
    return json(res, 200, {
      enabled: state.enabled,
      reason: state.reason,
      pausedAt: state.pausedAt,
      message: state.message,
    })
  } catch (error) {
    console.error('[chat-status] failed', error)
    return json(res, 200, { enabled: true, reason: '', pausedAt: null, message: '' })
  }
}
