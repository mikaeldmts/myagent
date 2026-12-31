// The same local greeting is spoken immediately and written by Leak on the server.
export const greeting = {
  pt: 'Oi, aqui é o Leak. Atendi sua ligação! Esse sistema é novo, então as respostas podem demorar um pouquinho. Vou chamar a Muza agora.',
  en: 'Hi, Leak here. Thanks for calling! This voice system is new, so replies may take a little time. I’ll get Muza for you now.',
}
export const callEvent = { pt: 'Chamada de voz', en: 'Voice call' }
export const sampleRate = 16000
export const maxSeconds = 24
// Real phone recordings are uploaded in the browser's native container.
export const audioLimits = {
  maxBytes: 2500000,
  minSeconds: 0.25,
  maxSeconds: maxSeconds + 2,
}

// Normalizes the MIME type of a MediaRecorder blob to the base type we upload.
export function audioMime(type) {
  const raw = String(type || '').toLowerCase()
  if (/mp4|m4a|aac/.test(raw)) return 'audio/mp4'
  if (/webm/.test(raw)) return 'audio/webm'
  if (/ogg|opus/.test(raw)) return 'audio/ogg'
  if (/wav|wave/.test(raw)) return 'audio/wav'
  return ''
}
