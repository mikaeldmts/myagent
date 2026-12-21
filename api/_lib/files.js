import { db } from './db.js'

// Only these types open in the browser. Anything else downloads as a file.
const INLINE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
])

/** Send one attachment as a file download. */
export async function sendAttachment(res, id) {
  const sql = db()
  const rows = await sql`
    SELECT filename, content_type, encode(data, 'base64') AS b64
    FROM public.nb_attachments
    WHERE id = ${id}
    LIMIT 1`

  const row = rows[0]
  if (!row) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Anexo não encontrado.' }))
    return
  }

  const name = String(row.filename || 'arquivo').replace(/["\\\r\n]/g, '')
  const type = String(row.content_type || 'application/octet-stream').split(';')[0].trim().toLowerCase()
  const inline = INLINE_TYPES.has(type)
  const buffer = Buffer.from(row.b64, 'base64')

  res.statusCode = 200
  res.setHeader('Content-Type', inline ? type : 'application/octet-stream')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Length', String(buffer.length))
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${name}"`)
  res.setHeader('Cache-Control', 'private, max-age=300')
  res.end(buffer)
}
