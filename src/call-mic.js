import { maxSeconds } from '../shared/voice.js'

// Keep only this turn in memory. Never feed playback or a cancelled turn to Whisper.
export function microphone(ctx, stream, { onTurn, onError, onLevel, onInterrupt }) {
  const input = ctx.createMediaStreamSource(stream)
  const meter = ctx.createAnalyser()
  meter.fftSize = 1024
  input.connect(meter)
  const samples = new Float32Array(meter.fftSize)
  const track = stream.getAudioTracks()[0]
  const echoCancelled = track.getSettings?.().echoCancellation === true
  const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']
    .find(type => MediaRecorder.isTypeSupported?.(type))
  let mode = 'off'
  let recorder
  let since = 0
  let lastSpeech = 0
  let levels = 0
  let startAfter = 0
  let timer
  let closed = false

  function discard() {
    if (!recorder) return
    recorder.onstop = recorder.ondataavailable = recorder.onerror = null
    if (recorder.state !== 'inactive') recorder.stop()
    recorder = null
  }
  function set(next) {
    if (closed || mode === next || (mode === 'finishing' && next === 'input')) return
    discard()
    clearInterval(timer)
    levels = 0
    mode = next
    onLevel(0)
    startAfter = performance.now() + (mode === 'output' ? 400 : 270)
    if (mode === 'input' || (mode === 'output' && echoCancelled)) timer = setInterval(sample, 50)
  }
  function begin(now) {
    const chunks = []
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {})
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
    recorder.onerror = onError
    recorder.onstop = () => {
      recorder = null
      if (closed) return
      mode = 'off'
      if (!chunks.length) return onError()
      onTurn(new Blob(chunks, { type: chunks[0].type }))
    }
    recorder.start()
    since = now
    lastSpeech = levels = 0
  }
  function sample() {
    const now = performance.now()
    if (now < startAfter) return
    try {
      if (ctx.state !== 'running' || track.readyState === 'ended') return onError()
      meter.getFloatTimeDomainData(samples)
      let sum = 0
      for (const v of samples) sum += v * v
      const rms = Math.sqrt(sum / samples.length)
      if (mode === 'output') {
        // Only the level is sampled during playback. Barge-in needs sustained
        // near-field speech and confirmed hardware/browser echo cancellation.
        levels = rms > .09 ? levels + 1 : 0
        if (levels >= 5) onInterrupt()
        return
      }
      if (!recorder) begin(now)
      onLevel(Math.min(1, rms * 8))
      if (rms > .018) {
        if (++levels >= 3) lastSpeech = now
      } else levels = 0
      const age = now - since
      if (!lastSpeech && age > 4500 && !levels) return discard()
      if (lastSpeech && (now - lastSpeech > 950 || age > (maxSeconds - 1) * 1000)) {
        clearInterval(timer)
        mode = 'finishing'
        onLevel(0)
        recorder.stop()
      }
    } catch { onError() }
  }
  track.onended = onError
  return { set, close() {
    closed = true
    clearInterval(timer)
    track.onended = null
    discard()
    input.disconnect()
    stream.getTracks().forEach(t => t.stop())
    onLevel(0)
  } }
}
