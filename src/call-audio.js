import { maxSeconds, sampleRate } from '../shared/voice.js'

export function spoken(text) {
  return text.replace(/@(muza|leak|mikael|encerrar)\b/gi, '')
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/(?:https?:\/\/|www\.)\S+|<[^>]*>/gi, '')
    .replace(/[\p{Symbol}\p{Regional_Indicator}\u200d\ufe0f\u20e3*_#@|\[\]{}`]/gu, '')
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

// Só a primeira mensagem da Muza na chamada encerra a espera musical.
export function isMuzaMessage(message) {
  return Boolean(message) && message.role === 'assistant' && !message.command && !message.systemNotice &&
    (message.agentRole === 'muza' || message.agentRole === 'mikael' || message.fromMikael === true)
}

// Depois da primeira mensagem da Muza, a espera é silenciosa pelo resto da chamada.
export function holdMusic({ muzaEntered, paused, sound, waiting }) {
  return Boolean(waiting && sound && !paused && !muzaEntered)
}

export function chooseVoice(voices, lang, agent) {
  const female = /\b(female|microsoft ana|isabela|leticia|yara|elvira|jane|sara|nancy|feminina|feminino|luciana|francisca|maria|vitoria|fernanda|joana|camila|samantha|aria|jenny|zoe|zira|kate|helena|thalita|karen|moira|tessa|victoria|allison|susan|ava|emma|olivia|sonia|libby|natasha|catarina|ines|heloisa|raquel)\b/i
  const male = /\b(male|donato|julio|valerio|brazilian male|reed|andrew|masculino|masculina|daniel|antonio|felipe|fabio|ricardo|paulo|lucas|david|alex|guy|mark|aaron|fred|tom|george|james|ryan|brian|christopher|eric|roger|steffan|oliver|thomas|jorge|duarte|dinis|rodrigo|bruno|thiago)\b/i
  function score(v) {
    const name = String(v.name || '').normalize('NFD').replace(/\p{Mark}/gu, '')
    const match = (agent === 'muza' ? female : male).test(name)
    const opposite = (agent === 'muza' ? male : female).test(name)
    return (match ? 10 : opposite ? -8 : 0) + (/natural|neural|enhanced|premium|aprimorada|wavenet/i.test(name) ? 5 : 0)
      + (/^pt[-_]BR/i.test(v.lang) ? 4 : 0) + (v.localService ? 1 : 0)
  }
  const same = voices.filter(v => String(v.lang || '').toLowerCase().split(/[-_]/)[0] === lang)
  return same.sort((a, b) => score(b) - score(a))[0]
}

const defaultTiming = {
  voicesTimeout: 900,
  voicesLangTimeout: 160,
  startTimeout: 6000,
  retryTimeout: 4000,
  cancelGap: 90,
  phraseGap: 140,
  pollInterval: 220,
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

// One utterance at a time. The queue must survive a late voice list, a missing
// preferred voice, a lost event and a browser that drops speak right after cancel.
export function narrator(lang, caption, unavailable = () => {}, options = {}) {
  const synth = options.synth ?? globalThis.window?.speechSynthesis
  const Utterance = options.Utterance ?? globalThis.window?.SpeechSynthesisUtterance
  const timing = { ...defaultTiming, ...(options.timing || {}) }
  const langTag = lang === 'pt' ? 'pt-BR' : 'en-US'
  let voices = []
  let run = 0
  let active = null
  let waitAbort = null
  let lastCancelAt = 0
  let langWaited = false

  const refresh = () => {
    try { voices = synth?.getVoices?.() || [] } catch { voices = [] }
  }
  const onVoices = () => { refresh(); langWaited = false }
  refresh()
  synth?.addEventListener?.('voiceschanged', onVoices)

  function cancelSpeech() {
    lastCancelAt = Date.now()
    try { synth?.cancel?.() } catch { /* synthesis may be unavailable */ }
  }

  function stop() {
    run++
    waitAbort?.()
    const current = active
    active = null
    if (current) current.cancel()
    else cancelSpeech()
  }

  // Must run synchronously inside the click gesture. iOS/WebKit unlocks speech
  // only for an utterance started by the visitor, and mobile browsers may load
  // the voice list only after the first speak.
  function prime() {
    if (!synth || !Utterance) return
    refresh()
    try { if (synth.paused) synth.resume?.() } catch { /* resume is optional */ }
    try {
      const line = new Utterance(' ')
      line.lang = langTag
      line.volume = 0
      line.rate = 2
      synth.speak(line)
    } catch { /* synthesis may be unavailable */ }
  }

  function waitVoices(myRun, agent) {
    refresh()
    if (!synth || typeof synth.getVoices !== 'function') return Promise.resolve()
    const hasLanguage = voices.some(v => String(v.lang || '').toLowerCase().split(/[-_]/)[0] === lang)
    if (voices.length && (hasLanguage || langWaited)) return Promise.resolve()
    const timeout = voices.length ? timing.voicesLangTimeout : timing.voicesTimeout
    return new Promise(resolve => {
      let done = false
      let timer
      let poll
      const finish = () => {
        if (done) return
        done = true
        clearTimeout(timer)
        clearInterval(poll)
        synth.removeEventListener?.('voiceschanged', changed)
        if (waitAbort === finish) waitAbort = null
        resolve()
      }
      const changed = () => {
        refresh()
        if (voices.length) finish()
      }
      waitAbort = finish
      timer = setTimeout(() => {
        refresh()
        if (!hasLanguage) langWaited = true
        finish()
      }, timeout)
      poll = setInterval(() => {
        refresh()
        if (voices.length) finish()
      }, Math.max(30, Math.min(120, timeout / 3)))
      synth.addEventListener?.('voiceschanged', changed)
    })
  }

  function speakOnce(text, agent, fallback, myRun, announce) {
    return new Promise(resolve => {
      if (run !== myRun) return resolve('stopped')
      if (!synth || !Utterance) { unavailable(); return resolve('unavailable') }
      try { if (synth.paused) synth.resume?.() } catch { /* resume is optional */ }
      const voice = fallback ? null : chooseVoice(voices, lang, agent)
      let line
      try {
        line = new Utterance(text)
        line.lang = voice?.lang || langTag
        if (voice) line.voice = voice
        line.volume = 1
        const muza = agent === 'muza'
        line.rate = (lang === 'pt' ? .97 : .99) + (muza ? .02 : 0)
        line.pitch = muza ? 1.04 : .95
      } catch { return resolve('failed') }

      let settled = false
      let startedAt = 0
      let sawSpeaking = false
      let startTimer, endTimer, pollTimer
      const cleanup = () => {
        clearTimeout(startTimer)
        clearTimeout(endTimer)
        clearInterval(pollTimer)
      }
      const finish = result => {
        if (settled) return
        settled = true
        cleanup()
        if (startedAt) options.onSpeech?.(false)
        if (active === control) active = null
        resolve(result)
      }
      const control = {
        cancel() { cancelSpeech(); finish('stopped') },
      }
      active = control
      const abort = result => {
        if (settled) return
        finish(result)
        cancelSpeech()
      }

      startTimer = setTimeout(() => abort('failed'), fallback ? timing.retryTimeout : timing.startTimeout)
      line.onstart = () => {
        if (settled || run !== myRun) return
        startedAt = Date.now()
        announce()
        options.onSpeech?.(true)
        clearTimeout(startTimer)
        endTimer = setTimeout(() => abort('stalled'), Math.max(4000, 2500 + text.length * 190))
        if (typeof synth.speaking === 'boolean') {
          pollTimer = setInterval(() => {
            if (settled) return
            if (synth.speaking || synth.pending) { sawSpeaking = true; return }
            if (sawSpeaking && Date.now() - startedAt > timing.pollInterval) finish('done')
          }, timing.pollInterval)
        }
      }
      line.onboundary = event => {
        if (!settled && run === myRun && startedAt && event.name !== 'sentence') options.onSpeech?.(true, event)
      }
      line.onend = () => { if (!settled) finish('done') }
      line.onerror = event => {
        if (settled) return
        if (run !== myRun) { finish('stopped'); return }
        finish(event?.error === 'not-allowed' ? 'not-allowed' : 'failed')
      }
      try { synth.speak(line) } catch { abort('failed') }
    })
  }

  async function say(text, agent) {
    if (!synth || !Utterance) { unavailable(); return }
    const myRun = ++run
    if (active) {
      const previous = active
      active = null
      previous.cancel()
    }
    const parts = phrases(text, lang)
    let completed = false
    let failed = false
    for (const [index, part] of parts.entries()) {
      if (run !== myRun) return
      const announce = () => caption(part, parts, index)
      const clean = spoken(part)
      if (!clean) continue
      await waitVoices(myRun, agent)
      if (run !== myRun) return
      await wait(Math.max(0, timing.cancelGap - (Date.now() - lastCancelAt)))
      if (run !== myRun) return
      refresh()
      let result = await speakOnce(clean, agent, false, myRun, announce)
      if (run !== myRun) return
      if (result === 'failed') {
        // The preferred voice may be missing or invalid on this device. Retry
        // with the browser default voice for the language before moving on.
        await wait(Math.max(0, timing.cancelGap - (Date.now() - lastCancelAt)))
        if (run !== myRun) return
        refresh()
        result = await speakOnce(clean, agent, true, myRun, announce)
        if (run !== myRun) return
      }
      if (result === 'not-allowed' || result === 'unavailable') {
        unavailable()
        return
      }
      if (result === 'done') completed = true
      else {
        failed = true
        options.onMiss?.()
      }
      if (result === 'done' && index < parts.length - 1) {
        await wait(timing.phraseGap)
        if (run !== myRun) return
      }
    }
    if (failed && !completed && run === myRun) unavailable()
  }

  return {
    say, stop, prime,
    destroy() {
      stop()
      synth?.removeEventListener?.('voiceschanged', onVoices)
    },
  }
}

// Original, quiet electric-piano loop. Schedule on the audio clock, never on the UI thread.
export function tones(ctx) {
  let bus
  let loop
  function stop() {
    clearInterval(loop)
    loop = 0
    if (!bus) return
    const output = bus
    bus = null
    const now = ctx.currentTime
    output.gain.cancelScheduledValues(now)
    output.gain.setTargetAtTime(0, now, .036)
    setTimeout(() => {
      try { output.disconnect() } catch { /* the call may have closed the context */ }
    }, 360)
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
