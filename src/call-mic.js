import { maxSeconds, audioMime } from '../shared/voice.js'

export const micDefaults = {
  minFloor: 0.0065,
  noiseRatio: 2,
  maxThreshold: 0.06,
  maxInitialNoise: 0.012,
  speechFrames: 3,
  silenceMs: 1500,
  settleMs: 380,
  maxMs: maxSeconds * 1000,
  idleResetMs: 4000,
  quietMs: 8000,
  interval: 50,
  bargeLevel: 0.045,
  bargeFrames: 3,
}

// Pure voice gate: adaptive floor for phone microphones, short pauses do not
// cut a sentence, and a long turn closes gracefully at maxMs.
export function createGate(options = {}) {
  const cfg = { ...micDefaults, ...options }
  let noise = null
  let threshold = Math.max(cfg.minFloor, cfg.maxInitialNoise * cfg.noiseRatio)
  let turnThreshold = threshold
  let above = 0
  let hadSpeech = false
  let firstSpeech = 0
  let lastSpeech = 0
  let hesitated = false
  let visualFloor = 0
  let previousRms = 0

  function updateThreshold() {
    threshold = Math.min(cfg.maxThreshold, Math.max(cfg.minFloor, noise * cfg.noiseRatio))
    turnThreshold = threshold
  }

  return {
    get threshold() { return hadSpeech ? turnThreshold : threshold },
    get noise() { return noise ?? 0 },
    get hadSpeech() { return hadSpeech },
    get lastSpeech() { return lastSpeech },
    get firstSpeech() { return firstSpeech },
    reset() {
      noise = null
      above = 0
      hesitated = false
      hadSpeech = false
      firstSpeech = lastSpeech = 0
    },
    restart() {
      above = 0
      hesitated = false
      hadSpeech = false
      firstSpeech = lastSpeech = 0
      if (noise !== null) updateThreshold()
    },
    push(rms, now, recordStart = now) {
      const out = { level: 0, hearing: false, end: false, restart: false }
      if (noise === null) {
        noise = Math.min(cfg.maxInitialNoise, Math.max(0, rms))
        updateThreshold()
        return out
      }
      if (!hadSpeech) {
        if (rms < threshold) {
          noise = noise > rms ? noise * 0.85 + rms * 0.15 : noise * 0.985 + rms * 0.015
          above = 0
          updateThreshold()
        } else if (++above >= cfg.speechFrames) {
          visualFloor = noise
          previousRms = 0
          hadSpeech = true
          firstSpeech = now
          lastSpeech = now
          turnThreshold = threshold
          out.hearing = true
        }
      } else if (rms >= turnThreshold) {
        if (now - lastSpeech >= 400) hesitated = true
        lastSpeech = now
      }
      if (hadSpeech) {
        // Visual meter only. Ignore isolated peaks and gradually absorb
        // steady noise without raising the threshold for quiet speech.
        const sustained = Math.min(previousRms, rms)
        previousRms = rms
        visualFloor += (sustained - visualFloor) * (sustained < visualFloor ? .4 : .08)
        const excess = Math.max(0, sustained - Math.max(turnThreshold, visualFloor * 1.2))
        out.level = excess / (excess + .025)

        // Give hesitant speakers more time. Count the silent lead-in too,
        // since the server limits the duration of the entire container.
        const pause = hesitated ? cfg.silenceMs : Math.min(1050, cfg.silenceMs)
        if (now - lastSpeech >= pause || now - recordStart >= cfg.maxMs) out.end = true
      } else if (!above && now - recordStart >= cfg.idleResetMs) {
        out.restart = true
      }
      return out
    },
  }
}

// Only retain audio from a candidate visitor onset. Unconfirmed candidates
// are discarded locally, and without confirmed AEC interruption is manual.
export function microphone(ctx, stream, { onTurn, onError, onLevel = () => {}, onInterrupt, onState = () => {}, playingHold = () => false, onHoldEcho = () => {} }, options = {}) {
  const cfg = { ...micDefaults, ...options }
  const input = ctx.createMediaStreamSource(stream)
  const meter = ctx.createAnalyser()
  meter.fftSize = 1024
  input.connect(meter)
  const samples = new Float32Array(meter.fftSize)
  const track = stream.getAudioTracks()[0]
  let echoCancelled = false
  try { echoCancelled = track.getSettings?.().echoCancellation === true } catch { echoCancelled = false }
  const mimeType = pickMime()
  let mode = 'off'
  let recorder = null
  let chunks = []
  let recordStart = 0
  let listenStart = 0
  let settleUntil = 0
  let timer = null
  let stopTimer
  let residual = 0
  let barge = 0
  let closed = false
  let quietSent = false
  let lastState = ''
  let checkHold = false
  let postFadeFrames = 0
  let gate = createGate(cfg)

  function pickMime() {
    if (typeof window === 'undefined' || !window.MediaRecorder) return ''
    const list = ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']
    for (const type of list) {
      try { if (window.MediaRecorder.isTypeSupported?.(type)) return type } catch { /* keep trying */ }
    }
    return ''
  }

  function emit(state) {
    if (state === lastState) return
    lastState = state
    onState(state)
  }

  function discard() {
    const rec = recorder
    recorder = null
    chunks = []
    if (!rec) return
    rec.ondataavailable = rec.onstop = rec.onerror = null
    try { if (rec.state !== 'inactive') rec.stop() } catch { /* already stopped */ }
  }

  function fail(kind) {
    if (closed) return
    clearTimeout(stopTimer)
    clearInterval(timer)
    timer = null
    onLevel(0)
    emit('')
    discard()
    mode = 'off'
    onError?.(kind)
  }

  function startRecorder(now) {
    chunks = []
    recordStart = now
    gate.restart()
    checkHold = false
    let rec = null
    const candidates = mimeType ? [{ mimeType }, {}] : [{}]
    for (const opts of candidates) {
      try {
        rec = new window.MediaRecorder(stream, opts)
        break
      } catch { rec = null }
    }
    if (!rec) return false
    recorder = rec
    rec.ondataavailable = event => { if (event.data?.size) chunks.push(event.data) }
    rec.onstop = () => {}
    rec.onerror = () => fail('recorder')
    try {
      rec.start(250)
    } catch {
      try { rec.start() } catch {
        recorder = null
        chunks = []
        return false
      }
    }
    return true
  }

  function finishTurn(now) {
    const rec = recorder
    if (!rec) { fail('recorder'); return }
    const duration = Math.max(0, (now - recordStart) / 1000)
    const heard = gate.hadSpeech
    clearInterval(timer)
    timer = null
    mode = 'finishing'
    stopTimer = setTimeout(() => fail('recorder'), 2500)
    onLevel(0)
    const type = audioMime(rec.mimeType || mimeType || chunks[0]?.type || '')
    rec.ondataavailable = event => { if (event.data?.size) chunks.push(event.data) }
    rec.onerror = () => fail('recorder')
    rec.onstop = () => {
      if (closed || recorder !== rec) return
      clearTimeout(stopTimer)
      recorder = null
      mode = 'off'
      const parts = chunks
      chunks = []
      const blob = type ? new Blob(parts, { type }) : new Blob(parts)
      if (!heard || blob.size < 400 || duration < 0.2) {
        onError?.('empty')
        return
      }
      onTurn(blob, duration)
    }
    try { rec.stop() } catch { fail('recorder') }
  }

  function set(next) {
    if (closed || mode === next) return
    if (mode === 'finishing') return
    clearInterval(timer)
    timer = null
    discard()
    onLevel(0)
    barge = 0
    mode = next
    emit('')
    if (next === 'input') {
      listenStart = performance.now()
      settleUntil = listenStart + cfg.settleMs
      quietSent = false
      gate = createGate(cfg)
      if (!startRecorder(listenStart)) {
        mode = 'off'
        onError?.('recorder')
        return
      }
      timer = setInterval(sample, cfg.interval)
    } else if (next === 'output') {
      if (echoCancelled) {
        residual = 0
        settleUntil = performance.now() + 120
        timer = setInterval(sampleOutput, cfg.interval)
      }
    }
  }

  function readRms() {
    meter.getFloatTimeDomainData(samples)
    let sum = 0
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i]
    return Math.sqrt(sum / samples.length)
  }

  function sampleOutput() {
    if (closed || mode !== 'output') return
    const now = performance.now()
    if (now < settleUntil) return
    try {
      if (ctx.state !== 'running') { fail('context'); return }
      if (track.readyState === 'ended') { fail('ended'); return }
      const rms = readRms()
      if (rms < Math.max(cfg.bargeLevel, residual * 3)) {
        residual = residual * .9 + rms * .1
        if (barge) discard()
        barge = 0
        return
      }
      if (!barge) {
        gate = createGate(cfg)
        if (!startRecorder(now)) { fail('recorder'); return }
        gate.push(residual, now, now)
      }
      gate.push(rms, now, recordStart)
      if (++barge < cfg.bargeFrames) return
      // Keep the initial consonants and skip the normal capture warm-up.
      clearInterval(timer)
      mode = 'input'
      listenStart = now
      quietSent = false
      timer = setInterval(sample, cfg.interval)
      onInterrupt?.()
      if (!closed && mode === 'input') emit('hearing')
    } catch {
      fail('recorder')
    }
  }

  function sample() {
    if (closed || mode !== 'input') return
    const now = performance.now()
    if (now < settleUntil) return
    try {
      if (ctx.state !== 'running') { fail('context'); return }
      if (track.readyState === 'ended') { fail('ended'); return }
      const rms = readRms()
      const result = gate.push(rms, now, recordStart)
      if (result.hearing) {
        quietSent = false
        // Entering 'hearing' fades the hold audio. Keep the original recorder
        // for real speech, but require activity after the speaker tail dies.
        checkHold = playingHold()
        postFadeFrames = 0
        emit('hearing')
      }
      if (checkHold && now - gate.firstSpeech >= 180) {
        if (rms >= gate.threshold) postFadeFrames++
        if (postFadeFrames >= 2) checkHold = false
        else if (now - gate.firstSpeech >= 450) {
          discard()
          onHoldEcho()
          if (!startRecorder(now)) { fail('recorder'); return }
          emit('')
          return
        }
      }
      onLevel(checkHold ? 0 : result.level)
      if (!gate.hadSpeech && !quietSent && now - listenStart >= cfg.quietMs) {
        quietSent = true
        emit('quiet')
      }
      if (!recorder) {
        if (!startRecorder(now)) { fail('recorder'); return }
        return
      }
      if (result.restart && !gate.hadSpeech) {
        // Start a fresh container during a long silent wait so the next turn
        // does not carry seconds of silence to Whisper.
        discard()
        if (!startRecorder(now)) { fail('recorder'); return }
        return
      }
      if (result.end) finishTurn(now)
    } catch {
      fail('recorder')
    }
  }

  track.onended = () => fail('ended')
  return {
    set,
    close() {
      closed = true
      clearTimeout(stopTimer)
      clearInterval(timer)
      timer = null
      track.onended = null
      discard()
      try { input.disconnect() } catch { /* already disconnected */ }
      stream.getTracks().forEach(t => t.stop())
      onLevel(0)
      emit('')
    },
  }
}
