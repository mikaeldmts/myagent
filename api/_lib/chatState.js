export const CHAT_PAUSED_MANUAL = 'O chat com o Overthinker está pausado no momento. Volte mais tarde.'
export const CHAT_PAUSED_SECURITY =
  'O chat com o Overthinker foi pausado por segurança após um volume alto de mensagens. Volte mais tarde.'
export const CHAT_PAUSED_MANUAL_EN = 'The chat with Overthinker is paused right now. Come back later.'
export const CHAT_PAUSED_SECURITY_EN =
  'The chat with Overthinker was paused for security after a high volume of messages. Come back later.'

/** Warning shown to visitors while the public chat is paused. */
export function chatPausedMessage(reason, lang = 'pt') {
  if (lang === 'en') return reason === 'rate_limit' ? CHAT_PAUSED_SECURITY_EN : CHAT_PAUSED_MANUAL_EN
  return reason === 'rate_limit' ? CHAT_PAUSED_SECURITY : CHAT_PAUSED_MANUAL
}

/** Public chat lock state from the nb_settings rows. Enabled unless saved as 'false'. */
export function chatStateFrom(rows, lang = 'pt') {
  const values = Object.fromEntries((rows || []).map((row) => [row.key, row.value]))
  const enabled = values.chat_enabled !== 'false'
  const reason = enabled ? '' : values.chat_paused_reason || 'manual'
  return {
    enabled,
    reason,
    pausedAt: enabled ? null : values.chat_paused_at || null,
    message: enabled ? '' : chatPausedMessage(reason, lang),
  }
}

export async function getChatState(sql, lang = 'pt') {
  const rows = await sql`
    SELECT key, value FROM public.nb_settings
    WHERE key IN ('chat_enabled', 'chat_paused_reason', 'chat_paused_at')`
  return chatStateFrom(rows, lang)
}

/** Pause or enable the public chat. Only the admin panel calls this with enabled = true. */
export async function setChatState(sql, enabled, reason = '', lang = 'pt') {
  const value = enabled ? 'true' : 'false'
  const why = enabled ? '' : reason || 'manual'
  const at = enabled ? '' : new Date().toISOString()
  await sql`
    INSERT INTO public.nb_settings (key, value) VALUES
      ('chat_enabled', ${value}),
      ('chat_paused_reason', ${why}),
      ('chat_paused_at', ${at})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
  return getChatState(sql, lang)
}
