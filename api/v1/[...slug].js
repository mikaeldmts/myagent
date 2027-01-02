import { json } from '../_lib/http.js'
import me from '../_lib/v1/me.js'
import activities from '../_lib/v1/activities.js'
import attachments from '../_lib/v1/attachments.js'
import notes from '../_lib/v1/notes.js'
import urgent, { claimUrgent, urgentEvents, urgentNotice } from '../_lib/v1/urgent.js'
import file from '../_lib/v1/files.js'

const ROUTES = { me, activities, attachments, notes, urgent, 'urgent-claim': claimUrgent, 'urgent-events': urgentEvents, 'urgent-notice': urgentNotice }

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
  const prefix = '/api/v1/'
  const fromPath = decodeParts(
    pathname.startsWith(prefix) ? pathname.slice(prefix.length).split('/') : []
  )
  if (fromPath.length) return fromPath

  const raw = req.query && req.query.slug
  const list = Array.isArray(raw) ? raw : String(raw || '').split('/')
  return decodeParts(list)
}

/** Give the handler a query with no extra slug field clobbering its own keys. */
function withQuery(req, extra) {
  const query = { ...(req.query || {}), ...extra }
  try {
    req.query = query
    return req
  } catch {
    const copy = Object.create(req)
    copy.query = query
    return copy
  }
}

/** Single function for /api/v1/*. Routes by slug. */
export default async function handler(req, res) {
  const [name, ...rest] = slugParts(req)

  if (name === 'files') {
    if (rest.length !== 1) return json(res, 404, { error: 'Rota não encontrada.' })
    return file(withQuery(req, { id: rest[0] }), res)
  }

  if (!rest.length && Object.prototype.hasOwnProperty.call(ROUTES, name)) {
    return ROUTES[name](req, res)
  }

  return json(res, 404, { error: 'Rota não encontrada.' })
}
