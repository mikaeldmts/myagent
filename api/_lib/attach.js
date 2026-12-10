export const MAX_BYTES = 2 * 1024 * 1024

/** Keep only a plain base64 payload, with or without a data URL prefix. */
export function cleanBase64(value) {
  const raw = String(value || '')
  const withoutPrefix = raw.startsWith('data:') && raw.includes(',') ? raw.slice(raw.indexOf(',') + 1) : raw
  const compact = withoutPrefix.replace(/\s/g, '')
  if (!compact) return ''
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) return ''
  return compact
}

export function byteSize(base64) {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0
  return Math.floor((base64.length * 3) / 4) - padding
}

export function safeName(value) {
  const name = String(value || '').trim().replace(/[\r\n"]/g, '').slice(0, 160)
  return name || 'arquivo'
}
