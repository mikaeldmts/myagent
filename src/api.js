export async function health() {
  try {
    const response = await fetch('/api/health', { headers: { accept: 'application/json' } })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  }
}

export async function callApi(path, token, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('nb:unauthorized'))
    }
    const error = new Error(data.error || 'Falha na API.')
    error.status = response.status
    error.diag = data.diag || null
    error.data = data
    throw error
  }
  return data
}
