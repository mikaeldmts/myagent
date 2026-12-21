import { requireApiKey } from '../auth.js'
import { sendAttachment } from '../files.js'
import { json } from '../http.js'

/** Fallback for when the runtime does not fill req.query.id from the path. */
function idFromPath(req) {
  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    const prefix = '/api/v1/files/'
    if (!pathname.startsWith(prefix)) return ''
    const rest = pathname.slice(prefix.length)
    if (!rest || rest.includes('/')) return ''
    return decodeURIComponent(rest)
  } catch {
    return ''
  }
}

/** Download an attachment with an API key. */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return json(res, 405, { error: 'Método não permitido.' })
  }

  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  const id = String((req.query && req.query.id) || idFromPath(req))
  if (!id) return json(res, 400, { error: 'Informe o id do anexo.' })

  try {
    await sendAttachment(res, id)
  } catch (error) {
    console.error('[v1/files] failed', error)
    return json(res, 500, { error: 'Não consegui abrir o anexo agora. Tente de novo.' })
  }
}
