import { maxSeconds, sampleRate } from '../shared/voice.js'

export function spoken(text) {
  return text.replace(/@(muza|leak|mikael|encerrar)\b/gi, '')
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/(?:https?:\/\/|www\.)\S+|<[^>]*>/gi, '')
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f*_~#>|`]/gu, '')
    .replace(/^\s*[-+]\s+/gm, '').replace(/\s+/g, ' ').trim()
}

export function phrases(text, lang) {
  const sentences = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(text), s => s.segment)
    : text.split(/(?<=[.!?])\s+/)
  return sentences.flatMap(sentence => {
    const result = []
    let part = ''
    for (const word of sentence.match(/\S+\s*/g) || []) {
      if (part && part.length + word.length > 145) {
        result.push(part.trim())
        part = ''
      }
      part += word
    }
    if (part.trim()) result.push(part.trim())
    return result
  })
}

export function chooseVoice(voices, lang, agent) {
  const female = /\b(female|feminina|luciana|francisca|maria|vitoria|fernanda|joana|camila|samantha|aria|jenny|zoe|zira|kate|helena|thalita)\b/i
  const male = /\b(male|masculina|daniel|antonio|antônio|felipe|fabio|ricardo|paulo|lucas|david|alex|guy|mark|aaron)\b/i
  function score(v) {
    const name = v.name.normalize('NFD').replace(/\p{Mark}/gu, '')
    const match = (agent === 'muza' ? female : male).test(name)
    const opposite = (agent === 'muza' ? male : female).test(name)
    return (match ? 10 : opposite ? -8 : 0) + (/natural|neural|enhanced|premium|aprimorada/i.test(name) ? 5 : 0)
      + (/^pt[-_]BR/i.test(v.lang) ? 4 : 0) + (v.localService ? 1 : 0)
  }
  return voices.filter(v => v.lang.toLowerCase().split(/[-_]/)[0] === lang).sort((a, b) => score(b) - score(a))[0]
}

// One utterance at a time. Browser cancellation does not always fire onend.
export function narrator(lang, caption, unavailable) {
  const synth = window.speechSynthesis
  let voices = []
  const refresh = () => { voices = synth?.getVoices() || [] }
  refresh()
  synth?.addEventListener?.('voiceschanged', refresh)
  let cancel
  function stop() {
    if (!cancel) return
    cancel(false)
    synth?.cancel()
  }
  async function say(text, agent) {
    const parts = phrases(text, lang)
    for (const [index, part] of parts.entries()) {
      caption(part)
      const clean = spoken(part)
      if (!clean) continue
      if (!synth || !window.SpeechSynthesisUtterance) { unavailable(); return }
      refresh()
      const ok = await new Promise(resolve => {
        let timer
        const finish = value => {
          if (cancel !== finish) return
          clearTimeout(timer)
          cancel = null
          resolve(value)
        }
        cancel = finish
        function failed() {
          if (cancel !== finish) return
          unavailable()
          stop()
        }
        try {
          const line = new SpeechSynthesisUtterance(clean)
          const voice = chooseVoice(voices, lang, agent)
          line.lang = voice?.lang || (lang === 'pt' ? 'pt-BR' : 'en-US')
          if (voice) line.voice = voice
          line.rate = agent === 'muza' ? 1 : .94
          line.pitch = agent === 'muza' ? 1.08 : .87
          timer = setTimeout(failed, 4500)
          line.onstart = () => {
            if (cancel !== finish) return
            clearTimeout(timer)
            timer = setTimeout(failed, 6000 + clean.length * 145)
          }
          line.onend = () => {
            if (cancel !== finish) return
            clearTimeout(timer)
            timer = setTimeout(() => finish(true), index === parts.length - 1 ? 0 : 185)
          }
          line.onerror = failed
          synth.speak(line)
        } catch { failed() }
      })
      if (!ok) return
    }
  }
  return { say, stop, destroy() { stop(); synth?.removeEventListener?.('voiceschanged', refresh) } }
}

// Original, quiet electric-piano loop. Schedule on the audio clock, never on the UI thread.
export function tones(ctx) {
  let bus
  let loop
  function stop() {
    clearInterval(loop)
    if (!bus) return
    const output = bus
    bus = null
    const now = ctx.currentTime
    output.gain.cancelScheduledValues(now)
    output.gain.setTargetAtTime(0, now, .036)
  }
  function play(mode) {
    stop()
    if (!ctx || !mode) return
    bus = ctx.createGain()
    bus.connect(ctx.destination)
    bus.gain.value = 0
    bus.gain.setTargetAtTime(mode === 'hold' ? .045 : .08, ctx.currentTime, .09)
    function note(pitch, when, length, level = 1) {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
      env.gain.setValueAtTime(0, when)
      env.gain.linearRampToValueAtTime(level, when + .04)
      env.gain.exponentialRampToValueAtTime(.0001, when + length)
      osc.connect(env).connect(bus)
      osc.start(when)
      osc.stop(when + length)
    }
    let time = ctx.currentTime
    if (mode === 'ring') {
      for (const offset of [0, .48]) {
        note(67, time + offset, .48)
        note(74, time + offset + .09, .45, .42)
      }
    } else if (mode === 'hold') {
      const bars = [[50,57,64,69,66,61], [47,54,62,66,73,69], [43,50,59,62,69,66], [45,52,61,71,64,62]]
      let bar = 0
      const schedule = () => {
        if (time > ctx.currentTime + .4) return
        time = Math.max(time, ctx.currentTime)
        bars[bar++ % bars.length].forEach((pitch, i) => {
          note(pitch, time + [0,.38,.76,1.52,1.9,2.66][i], i < 2 ? 3 : 1.9, i < 2 ? .65 : .85)
        })
        time += 3.04
      }
      schedule()
      loop = setInterval(schedule, 220)
    } else {
      note(mode === 'end' ? 65 : 69, time, .28)
      note(mode === 'end' ? 60 : 76, time + .1, .34, .55)
    }
  }
  return { play, stop }
}

// WebKit records AAC/MP4 and Chromium usually records Opus. Decode locally
// and send just one canonical PCM format with a verifiable sample count.
export async function encodeTurn(ctx, blob) {
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
  const count = Math.min(sampleRate * maxSeconds, Math.round(decoded.duration * sampleRate))
  const offline = new OfflineAudioContext(1, count, sampleRate)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  const samples = (await offline.startRendering()).getChannelData(0)
  const bytes = new Uint8Array(44 + count * 2)
  const data = new DataView(bytes.buffer)
  const tag = (at, word) => bytes.set(new TextEncoder().encode(word), at)
  tag(0, 'RIFF')
  tag(8, 'WAVEfmt ')
  tag(36, 'data')
  for (const [at, value] of [[4,bytes.length-8],[16,16],[24,sampleRate],[28,sampleRate*2],[40,count*2]]) data.setUint32(at, value, true)
  for (const [at, value] of [[20,1],[22,1],[32,2],[34,16]]) data.setUint16(at, value, true)
  samples.forEach((v, i) => data.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true))
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary)
}
