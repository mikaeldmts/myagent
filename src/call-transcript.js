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

// The transcription endpoint returns text without confidence scores. Keep
// plausible short replies available for confirmation instead of deleting them.
export function needsReview(text, voicedMs) {
  const key = words(text.normalize('NFD').replace(/\p{Mark}/gu, '')).join(' ')
  if (/^(sim|nao|yes|no|ok|okay)$/.test(key)) return false
  if (!key || voicedMs < 350) return true
  // Whisper can repeat a fragment within one result as well as across turns.
  const fragment = key.replace(/^(.+?)(?: \1)+$/, '$1')
  return /^(e ai|ai|oi|ola|tchau|ate mais|hey|hi|hello|bye)$/.test(fragment) ||
    /^(muito )?obrigad[oa]( por assistir)?$/.test(fragment) ||
    /^(thanks|thank you)( for watching)?$/.test(fragment)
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
