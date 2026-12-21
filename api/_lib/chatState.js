export const CHAT_PAUSED_MANUAL = 'O chat com o Overthinker está pausado no momento. Volte mais tarde.'
export const CHAT_PAUSED_SECURITY =
  'O chat com o Overthinker foi pausado por segurança após um volume alto de mensagens. Volte mais tarde.'

/** Public chat lock state from the nb_settings rows. Enabled unless saved as 'false'. */
export function chatStateFrom(rows) {
  const values = Object.fromEntries((rows || []).map((row) => [row.key, row.value]))
  const enabled = values.chat_enabled !== 'false'
  const reason = enabled ? '' : values.chat_paused_reason || 'manual'
  return {
    enabled,
    reason,
    pausedAt: enabled ? null : values.chat_paused_at || null,
    message: enabled ? '' : reason === 'rate_limit' ? CHAT_PAUSED_SECURITY : CHAT_PAUSED_MANUAL,
  }
}

export async function getChatState(sql) {
  const rows = await sql`
    SELECT key, value FROM public.nb_settings
    WHERE key IN ('chat_enabled', 'chat_paused_reason', 'chat_paused_at')`
  return chatStateFrom(rows)
}

/** Pause or enable the public chat. Only the admin panel calls this with enabled = true. */
export async function setChatState(sql, enabled, reason = '') {
  const value = enabled ? 'true' : 'false'
  const why = enabled ? '' : reason || 'manual'
  const at = enabled ? '' : new Date().toISOString()
  await sql`
    INSERT INTO public.nb_settings (key, value) VALUES
      ('chat_enabled', ${value}),
      ('chat_paused_reason', ${why}),
      ('chat_paused_at', ${at})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
  return getChatState(sql)
}
