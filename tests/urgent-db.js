// In-memory model for the chat unit tests. PostgreSQL tests run the real CTEs.
export function replyRows(state, addMessage, values) {
  const [threadId, body, cmd, key, cmdKey, triggerId, token] = values
  const thread = state.threads.find(t => t.id === threadId)
  const history = state.messages.filter(m => m.thread_id === threadId)
  if (!thread || thread.status !== 'open' || (key && history.some(m => m.idempotency_key === key))) return []
  if (token && !state.claims.some(c => c.claim_token === token && c.expires_ms > state.now)) return []
  if (triggerId && (thread.active_agent !== 'muza' || history.at(-1)?.id !== triggerId)) return []
  const command = cmd === '@leak' && thread.active_agent !== 'muza' ? '' : cmd
  const rows = []
  if (body) rows.push(addMessage(threadId, 'mikael', body, { kind: 'agente', idempotency_key: key }))
  if (command) rows.push(addMessage(threadId, 'mikael', command, { kind: 'comando', idempotency_key: cmdKey }))
  if (command === '@leak') thread.active_agent = 'leak'
  thread.needs_mikael = command === '@mikael'
  return rows.map(row => ({
    ...row, created_at: new Date(row.created_ms).toISOString(),
    active_agent: thread.active_agent, needs_mikael: thread.needs_mikael,
  }))
}
