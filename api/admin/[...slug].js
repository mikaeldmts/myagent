import { json } from '../_lib/http.js'
import keys from '../_lib/admin/keys.js'
import users from '../_lib/admin/users.js'
import chat from '../_lib/admin/chat.js'
import urgent from '../_lib/admin/urgent.js'
import urgentLimit from '../_lib/admin/urgentLimit.js'

const ROUTES = { keys, users, chat, urgent, 'urgent-limit': urgentLimit }

function decodeParts(list) {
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

/** Vercel Node functions do not fill req.query.slug, so read the path first. */
function slugParts(req) {
  let pathname = ''
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname
  } catch {
    pathname = ''
  }
  const prefix = '/api/admin/'
  const fromPath = decodeParts(
    pathname.startsWith(prefix) ? pathname.slice(prefix.length).split('/') : []
  )
  if (fromPath.length) return fromPath

  const raw = req.query && req.query.slug
  const list = Array.isArray(raw) ? raw : String(raw || '').split('/')
  return decodeParts(list)
}

/** Single function for /api/admin/*. Routes by slug. */
export default async function handler(req, res) {
  const parts = slugParts(req)

  if (parts.length === 1 && Object.prototype.hasOwnProperty.call(ROUTES, parts[0])) {
    return ROUTES[parts[0]](req, res)
  }

  return json(res, 404, { error: 'Rota não encontrada.' })
}
