function authBaseUrl() {
  const base = process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL
  if (!base) throw new Error('NEON_AUTH_URL não configurada no deploy.')
  return base.replace(/\/+$/, '')
}

export async function signUpEmail({ email, password, name, origin }) {
  const response = await fetch(`${authBaseUrl()}/sign-up/email`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify({ email, password, name }),
  })

  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { message: text }
  }

  if (!response.ok) {
    const message = data?.message || data?.error?.message || 'Falha ao criar a conta no Neon Auth.'
    throw new Error(message)
  }

  return data
}
