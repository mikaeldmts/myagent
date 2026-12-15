import { json } from '../_lib/http.js'
import keys from '../_lib/admin/keys.js'
import users from '../_lib/admin/users.js'

const ROUTES = { keys, users }

function slugParts(req) {
  const raw = req.query && req.query.slug
  const list = Array.isArray(raw) ? raw : String(raw || '').split('/')
  return list
    .map((part) => {
      try {
        return decodeURIComponent(part)
      } catch {
        return part
      }
    })
    .filter(Boolean)
}

/** Single function for /api/admin/*. Routes by slug. */
export default async function handler(req, res) {
  const parts = slugParts(req)

  if (parts.length === 1 && Object.prototype.hasOwnProperty.call(ROUTES, parts[0])) {
    return ROUTES[parts[0]](req, res)
  }

  return json(res, 404, { error: 'Rota não encontrada.' })
}
