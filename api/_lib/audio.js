import { audioLimits, audioMime, maxSeconds, sampleRate } from '../../shared/voice.js'

const wavBytes = 44 + 2 * sampleRate * maxSeconds
const base64Limit = bytes => Math.ceil(bytes / 3) * 4

export const audioFormats = {
  wav: { mime: 'audio/wav', ext: 'wav' },
  webm: { mime: 'audio/webm', ext: 'webm' },
  ogg: { mime: 'audio/ogg', ext: 'ogg' },
  mp4: { mime: 'audio/mp4', ext: 'mp4' },
}
const formatOfMime = {
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'mp4',
}

// Only accept mono, uncompressed PCM. The number of samples bounds actual duration.
export function readWav(audio) {
  if (typeof audio !== 'string' || audio.length > base64Limit(wavBytes) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) return null
  return wavBuffer(Buffer.from(audio, 'base64'))
}

// Standard PCM WAV in the format Whisper accepts: mono, 16 kHz, 16-bit.
// Extra chunks such as LIST are allowed; the data size bounds the duration.
function wavInfo(b) {
  if (b.length < 44 || b.toString('latin1', 0, 4) !== 'RIFF' ||
      b.toString('latin1', 8, 12) !== 'WAVE' || b.readUInt32LE(4) !== b.length - 8) return null
  let pos = 12
  let fmt = false
  let dataSize = 0
  while (pos + 8 <= b.length) {
    const id = b.toString('latin1', pos, pos + 4)
    const size = b.readUInt32LE(pos + 4)
    const start = pos + 8
    if (start + size > b.length) return null
    if (id === 'fmt ') {
      if (size < 16 || b.readUInt16LE(start) !== 1 || b.readUInt16LE(start + 2) !== 1 ||
          b.readUInt32LE(start + 4) !== sampleRate || b.readUInt32LE(start + 8) !== sampleRate * 2 ||
          b.readUInt16LE(start + 12) !== 2 || b.readUInt16LE(start + 14) !== 16) return null
      fmt = true
    } else if (id === 'data') {
      dataSize += size
    }
    pos = start + size + (size % 2)
  }
  if (!fmt || dataSize < sampleRate / 2 || dataSize % 2) return null
  return dataSize
}

function wavBuffer(b) {
  if (!Buffer.isBuffer(b) || b.length < 44 + sampleRate / 2 || b.length > wavBytes || b.length % 2 ||
      b.toString('latin1', 0, 4) !== 'RIFF' || b.readUInt32LE(4) !== b.length - 8 ||
      b.toString('latin1', 8, 16) !== 'WAVEfmt ' || b.readUInt32LE(16) !== 16 ||
      b.readUInt16LE(20) !== 1 || b.readUInt16LE(22) !== 1 || b.readUInt32LE(24) !== sampleRate ||
      b.readUInt32LE(28) !== sampleRate * 2 || b.readUInt16LE(32) !== 2 || b.readUInt16LE(34) !== 16 ||
      b.toString('latin1', 36, 40) !== 'data' || b.readUInt32LE(40) !== b.length - 44) return null
  return b
}

function readVint(b, pos, keepMarker) {
  if (pos >= b.length) return null
  const first = b[pos]
  if (!first) return null
  let length = 1
  let mask = 0x80
  while (length <= 8 && !(first & mask)) {
    length++
    mask >>= 1
  }
  if (length > 8 || pos + length > b.length) return null
  let value = keepMarker ? first : first & (mask - 1)
  let unknown = !keepMarker && (first & (mask - 1)) === mask - 1
  for (let i = 1; i < length; i++) {
    const byte = b[pos + i]
    value = value * 256 + byte
    if (!keepMarker && byte !== 0xff) unknown = false
  }
  return { length, value, unknown: !keepMarker && unknown }
}

// Chrome records WebM with an unknown-size Segment and often no Duration.
// Read TimecodeScale/Duration when present; otherwise the client duration bounds it.
function readWebm(b) {
  if (b.length < 32 || b[0] !== 0x1a || b[1] !== 0x45 || b[2] !== 0xdf || b[3] !== 0xa3) return null
  let sawSegment = false
  let scale = 1000000
  let duration = 0
  function scan(start, end, depth) {
    let pos = start
    while (pos + 2 <= end && depth <= 4) {
      const id = readVint(b, pos, true)
      if (!id) return
      const size = readVint(b, pos + id.length, false)
      if (!size) return
      const dataStart = pos + id.length + size.length
      const dataEnd = size.unknown ? end : dataStart + size.value
      if (dataStart > end || (!size.unknown && dataEnd > end)) return
      if (id.value === 0x18538067) {
        sawSegment = true
        scan(dataStart, dataEnd, depth + 1)
      } else if (id.value === 0x1549a966 || id.value === 0x1a45dfa3) {
        scan(dataStart, dataEnd, depth + 1)
      } else if (id.value === 0x2ad7b1 && dataEnd - dataStart <= 8) {
        let value = 0
        for (let i = dataStart; i < dataEnd; i++) value = value * 256 + b[i]
        if (value > 0) scale = value
      } else if (id.value === 0x4489) {
        const bytes = dataEnd - dataStart
        if (bytes === 4) duration = b.readFloatBE(dataStart)
        else if (bytes === 8) duration = b.readDoubleBE(dataStart)
      }
      if (size.unknown) return
      pos = dataEnd
    }
  }
  scan(0, b.length, 0)
  if (!sawSegment) return null
  const seconds = duration > 0 && Number.isFinite(duration) ? (duration * scale) / 1e9 : 0
  return { duration: seconds }
}

// Ogg/Opus comes from some Android/Firefox builds. The last page granule
// gives the real duration.
function readOgg(b) {
  if (b.length < 28 || b.toString('latin1', 0, 4) !== 'OggS') return null
  let pos = 0
  let pages = 0
  let lastGranule = 0n
  let rate = 0
  let codec = ''
  while (pos + 27 <= b.length && pages < 2000) {
    if (b.toString('latin1', pos, pos + 4) !== 'OggS') break
    const segments = b[pos + 26]
    const tableEnd = pos + 27 + segments
    if (tableEnd > b.length) break
    let dataSize = 0
    for (let i = 0; i < segments; i++) dataSize += b[pos + 27 + i]
    const dataStart = tableEnd
    const dataEnd = dataStart + dataSize
    if (dataEnd > b.length) break
    if (pages === 0) {
      const head = b.toString('latin1', dataStart, Math.min(dataEnd, dataStart + 16))
      if (head.startsWith('OpusHead')) {
        codec = 'opus'
        rate = 48000
      } else if (head.startsWith('\x01vorbis') && dataEnd - dataStart >= 16) {
        codec = 'vorbis'
        rate = b.readUInt32LE(dataStart + 12)
      }
    }
    const granule = b.readBigUInt64LE(pos + 6)
    if (granule !== 0xffffffffffffffffn && granule > lastGranule) lastGranule = granule
    pos = dataEnd
    pages++
  }
  if (!pages || !codec || !rate) return null
  return { duration: lastGranule > 0n ? Number(lastGranule) / rate : 0 }
}

// Safari MediaRecorder writes fragmented MP4/AAC. Read mvhd when it carries
// duration; fragmented files often leave it at 0, so the client duration bounds it.
function readMp4(b) {
  if (b.length < 16 || b.toString('latin1', 4, 8) !== 'ftyp') return null
  let pos = 0
  let found = false
  let duration = 0
  while (pos + 8 <= b.length) {
    let size = b.readUInt32BE(pos)
    const type = b.toString('latin1', pos + 4, pos + 8)
    let header = 8
    if (size === 1) {
      if (pos + 16 > b.length) return null
      const big = b.readBigUInt64BE(pos + 8)
      if (big > BigInt(b.length)) break
      size = Number(big)
      header = 16
    } else if (size === 0) {
      size = b.length - pos
    }
    if (size < header || pos + size > b.length) return null
    if (type === 'moov') {
      found = true
      duration = readMoov(b, pos + header, pos + size)
    }
    pos += size
  }
  if (!found) return null
  return { duration: duration > 0 && Number.isFinite(duration) ? duration : 0 }
}

function readMoov(b, start, end) {
  let pos = start
  let duration = 0
  while (pos + 8 <= end) {
    const size = b.readUInt32BE(pos)
    const type = b.toString('latin1', pos + 4, pos + 8)
    if (size < 8 || pos + size > end) return duration
    if (type === 'mvhd' && size >= 24) {
      const version = b[pos + 8]
      if (version === 1 && size >= 40) {
        const scale = b.readUInt32BE(pos + 28)
        const value = b.readBigUInt64BE(pos + 32)
        if (scale > 0) duration = Number(value) / scale
      } else if (version === 0 && size >= 32) {
        const scale = b.readUInt32BE(pos + 20)
        const value = b.readUInt32BE(pos + 24)
        if (scale > 0) duration = value / scale
      }
    }
    pos += size
  }
  return duration
}

// Detects the real recording container from the bytes, never from the file name.
// Returns the validated buffer plus the exact MIME type and extension for Whisper.
export function inspectAudio(audio, declaredSeconds, mime) {
  if (typeof audio !== 'string' || !audio || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) return { ok: false, code: 'audio' }
  if (audio.length > base64Limit(audioLimits.maxBytes) + 4) return { ok: false, code: 'size' }
  const buffer = Buffer.from(audio, 'base64')
  if (!buffer.length) return { ok: false, code: 'audio' }
  if (buffer.length > audioLimits.maxBytes) return { ok: false, code: 'size' }
  let declared = 0
  if (declaredSeconds !== undefined && declaredSeconds !== null && declaredSeconds !== '') {
    declared = Number(declaredSeconds)
    if (!Number.isFinite(declared) || declared < 0 || declared > audioLimits.maxSeconds + 1) {
      return { ok: false, code: 'duration' }
    }
  }
  let format = ''
  let duration = 0
  if (buffer.length >= 12 && buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WAVE') {
    const dataSize = wavInfo(buffer)
    if (dataSize === null) return { ok: false, code: 'format' }
    format = 'wav'
    duration = dataSize / 2 / sampleRate
  } else if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    const webm = readWebm(buffer)
    if (!webm) return { ok: false, code: 'format' }
    format = 'webm'
    duration = webm.duration
  } else if (buffer.toString('latin1', 0, 4) === 'OggS') {
    const ogg = readOgg(buffer)
    if (!ogg) return { ok: false, code: 'format' }
    format = 'ogg'
    duration = ogg.duration
  } else if (buffer.length >= 16 && buffer.toString('latin1', 4, 8) === 'ftyp') {
    const mp4 = readMp4(buffer)
    if (!mp4) return { ok: false, code: 'format' }
    format = 'mp4'
    duration = mp4.duration
  } else {
    return { ok: false, code: 'format' }
  }
  const declaredMime = String(mime || '').trim()
  if (declaredMime) {
    const family = formatOfMime[audioMime(declaredMime)]
    if (!family || family !== format) return { ok: false, code: 'mime' }
  }
  const seconds = duration > 0 ? duration : declared
  if (!(seconds >= audioLimits.minSeconds && seconds <= audioLimits.maxSeconds)) {
    return { ok: false, code: 'duration' }
  }
  return {
    ok: true,
    buffer,
    format,
    mime: audioFormats[format].mime,
    ext: audioFormats[format].ext,
    seconds,
  }
}

export function readAudio(audio, declaredSeconds, mime) {
  const result = inspectAudio(audio, declaredSeconds, mime)
  return result.ok ? result : null
}
