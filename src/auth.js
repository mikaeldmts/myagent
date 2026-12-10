import { createAuthClient } from '@neondatabase/neon-js/auth'

const authUrl = import.meta.env.VITE_NEON_AUTH_URL

export const authConfigured = Boolean(authUrl)

export const authClient = authUrl ? createAuthClient(authUrl) : null
