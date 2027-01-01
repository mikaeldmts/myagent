import { greeting, callEvent } from '../shared/voice.js'
import { isMuzaMessage, phrases, spoken } from './call-audio.js'

function words(text) {
  return spoken(text).toLowerCase().match(/[\p{Letter}\p{Number}]+/gu) || []
}

// Only reject a contiguous fragment of recent playback. A short answer such
// as "sim" or a reply sharing a few topic words must still reach the chat.
export function playbackEcho(text, playback) {
  const tokens = words(text)
  return tokens.length >= 4 && (' ' + words(playback).join(' ') + ' ').includes(' ' + tokens.join(' ') + ' ')
}

// Only collapse adjacent voice turns while awaiting the first reply.
// Punctuation, capitalization and accents can vary between transcriptions.
export function repeatedHoldTurn(text, previous, elapsedMs) {
  if (!previous?.fromVoice || previous.role !== 'user' || elapsedMs > 45000) return false
  const key = value => words(value.normalize('NFD').replace(/\p{Mark}/gu, '')).join(' ')
  const current = key(text)
  return Boolean(current) && current === key(previous.content)
}

// Extract locally. Keep the first topic, latest request and most recent reply,
// without a second AI request or injection into the next visitor turn.
export function callSummary(messages, lang) {
  const pt = lang === 'pt'
  const turns = messages.filter(m => !m.systemNotice && !m.command &&
    m.content !== greeting[lang] && m.content !== callEvent[lang] && spoken(m.content))
  if (!turns.length) return ''
  const requests = turns.filter(m => m.role === 'user')
  const lastReply = turns.findLast(m => m.role === 'assistant')
  const selected = new Set([requests[0], requests.at(-1), lastReply])
  const lines = turns.filter(m => selected.has(m)).map(m => {
    const author = m.role === 'user' ? (pt ? 'Você' : 'You') : isMuzaMessage(m) ? 'Muza' : 'Leak'
    const parts = phrases(spoken(m.content), lang)
    const line = parts.find(p => words(p).length > 3) || parts[0]
    const excerpt = line.length > 104 ? line.slice(0, 104).replace(/\s+\S*$/, '') + '…' : line
    return author + ' · ' + excerpt
  })
  return [pt ? 'Resumo da chamada' : 'Call summary', ...lines].join('\n')
}
