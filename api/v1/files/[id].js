import { requireApiKey } from '../../_lib/auth.js'
import { sendAttachment } from '../../_lib/files.js'
import { json } from '../../_lib/http.js'

/** Download an attachment with an API key. */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return json(res, 405, { error: 'Método não permitido.' })
  }

  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  const id = String((req.query && req.query.id) || '')
  if (!id) return json(res, 400, { error: 'Informe o id do anexo.' })

  try {
    await sendAttachment(res, id)
  } catch (error) {
    return json(res, 500, { error: error.message })
  }
}
