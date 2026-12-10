import { requireApiKey } from '../_lib/auth.js'
import { json, methodNotAllowed } from '../_lib/http.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])

  const auth = await requireApiKey(req)
  if (auth.error) return json(res, auth.status, { error: auth.error })

  json(res, 200, {
    ok: true,
    key: { name: auth.key.name, prefix: auth.key.prefix },
    workspace: 'NB Professional',
  })
}
