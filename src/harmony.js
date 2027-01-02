// Ré pentatônica maior. Os dois registros compartilham o lá e o ré da passagem.
// Cada nota indica altura MIDI, instante de entrada e duração em segundos.
const gestures = {
  enter: [[50, 0, 1.35], [57, .09, 1.22], [66, .23, 1.05], [76, .39, .83]],
  send: [[57, 0, .44], [64, .045, .52], [69, .105, .48]],
  reply: [[62, 0, .89], [66, .075, .82], [71, .18, .74]],
  settle: [[66, 0, .76], [62, .085, .97], [57, .15, .88]],
  work: [[59, 0, .72], [66, .14, .78]],
  error: [[59, 0, .71], [54, .1, .83], [50, .23, .92]],
  close: [[69, 0, .95], [66, .12, 1.12], [57, .23, 1.23], [50, .32, 1.42]],
}
// Muza responde um grau abaixo, sempre dentro da mesma pentatônica.
const amber = { 50: 47, 54: 50, 57: 54, 59: 57, 62: 59, 64: 62, 66: 64, 69: 66, 71: 69, 76: 71 }
const colors = {
  // Leak: ataque vítreo com uma quinta aérea. Muza: corpo de cordas e oitavas.
  leak: { spectrum: [0, 1, .09, .23, .035, .044], attack: .035, pad: [50, 57, 64, 69] },
  muza: { spectrum: [0, 1, .46, .09, .12, .02], attack: .085, pad: [47, 54, 57, 62] },
}

function gain(ctx, output, initial = 0) {
  const node = ctx.createGain()
  node.gain.value = initial
  node.connect(output)
  return node
}

function instrument(ctx) {
  const master = gain(ctx, ctx.destination)
  const pad = gain(ctx, master)
  const shade = ctx.createBiquadFilter()
  shade.type = 'lowpass'
  shade.Q.value = -.5
  shade.frequency.value = 620
  shade.connect(pad)
  const swell = gain(ctx, shade, 1)
  const waves = {}
  for (const [key, { spectrum }] of Object.entries(colors)) {
    waves[key] = ctx.createPeriodicWave(new Float32Array(spectrum.length), new Float32Array(spectrum))
  }
  // Duas reflexões curtas sem realimentação. Somente os acentos entram na sala.
  const keys = gain(ctx, master, .068)
  for (const [time, level] of [[.087, .16], [.173, .08]]) {
    const echo = ctx.createDelay(.2)
    echo.delayTime.value = time
    keys.connect(echo)
    echo.connect(gain(ctx, master, level))
  }

  function voice(output, key, pitch, when, cents = 0) {
    const osc = ctx.createOscillator()
    osc.setPeriodicWave(waves[key])
    osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
    osc.detune.value = cents
    osc.connect(output)
    osc.start(when)
    return osc
  }

  function note(key, pitch, offset, length, level) {
    const when = ctx.currentTime + offset
    const peak = when + colors[key].attack
    // Os parciais mais altos decaem antes do corpo da nota.
    const filter = ctx.createBiquadFilter()
    filter.Q.value = -2
    filter.frequency.setValueAtTime(key === 'leak' ? 2600 : 1450, when)
    filter.frequency.exponentialRampToValueAtTime(460, peak + length * .55)
    filter.connect(keys)
    const env = gain(ctx, filter)
    env.gain.setValueAtTime(0, when)
    env.gain.linearRampToValueAtTime(level, peak)
    env.gain.exponentialRampToValueAtTime(level * .24, peak + length * .28)
    env.gain.exponentialRampToValueAtTime(.0001, when + length)
    voice(env, key, pitch, when).stop(when + length)
  }

  let bed
  function ambient(key) {
    if (bed?.key === key) return
    const now = ctx.currentTime
    if (bed) {
      bed.bus.gain.setTargetAtTime(0, now, .23)
      for (const osc of bed.voices) osc.stop(now + 1.8)
      bed = null
    }
    if (!key) return
    const bus = gain(ctx, swell)
    bus.gain.setTargetAtTime(.018, now, .55)
    const voices = colors[key].pad.map((pitch, i) =>
      voice(gain(ctx, bus, [1, .6, .34, .22][i]), key, pitch, now, [0, -2, 1, 3][i]))
    bed = { key, bus, voices }
  }

  let nextBreath = 0
  return {
    mix(level, key, depth) {
      const now = ctx.currentTime
      master.gain.setTargetAtTime(level, now, level ? .028 : .008)
      pad.gain.setTargetAtTime(depth, now, .18)
      ambient(key)
    },
    breathe(value) {
      if (!bed || ctx.currentTime < nextBreath) return
      nextBreath = ctx.currentTime + .1
      const cutoff = bed.key === 'leak' ? 720 : 490
      shade.frequency.setTargetAtTime(cutoff * (1 + .28 * value), ctx.currentTime, .1)
      swell.gain.setTargetAtTime(1 + .31 * value, ctx.currentTime, .08)
    },
    play(kind, key, from) {
      if (kind === 'handoff') {
        // A nota comum muda de timbre no centro do gesto.
        note(from, from === 'leak' ? 69 : 54, 0, .86, .75)
        note(from, 62, .085, .92, .57)
        note(key, 62, .27, 1.04, .64)
        note(key, key === 'muza' ? 57 : 69, .37, 1.16, .8)
        note(key, key === 'muza' ? 54 : 76, .51, .99, .48)
        return
      }
      gestures[kind].forEach(([pitch, offset, length], i) => {
        note(key, key === 'muza' ? amber[pitch] : pitch, offset, length, .87 - .12 * i)
      })
    },
  }
}

const defaultVolume = 24
const enabledKey = 'nb_ot_audio'
const volumeKey = 'nb_ot_volume'
let enabled = true
let volume = defaultVolume
try {
  enabled = localStorage.getItem(enabledKey) !== 'off'
  const saved = localStorage.getItem(volumeKey)
  if (saved && /^\d{1,3}$/.test(saved) && Number(saved) <= 100) volume = Number(saved)
} catch { /* Navegação privada: as preferências duram até recarregar. */ }

export function bindHarmony(page, reduced, paint) {
  const button = page.querySelector('#ot-audio-toggle')
  const slider = page.querySelector('#ot-volume')
  const events = new AbortController()
  const options = { signal: events.signal }
  let ctx, synth, agent, motion
  let mix = 1
  let entered = false
  let failed = false
  let shutdown
  const audible = () => enabled && volume > 0 && !document.hidden

  function close() {
    clearTimeout(shutdown)
    ctx?.close().catch(() => {})
    ctx = synth = null
  }

  // Uma falha de áudio nunca deve interromper o envio ou a escuta.
  function safely(run) {
    try { run() } catch {
      failed = true
      close()
      slider.disabled = button.disabled = true
    }
  }

  function sync() {
    if (!synth) return
    clearTimeout(shutdown)
    const on = audible()
    const bed = on && !reduced.matches && motion !== 'done' ? agent : null
    const depth = { speaking: .32, thinking: .68, executing: .68, waiting: .75 }[motion] ?? 1
    synth.mix(on ? volume / 100 * mix : 0, bed, depth)
    if (!on) shutdown = setTimeout(() => {
      if (!enabled || !volume) close()
      else ctx?.suspend().catch(() => {})
    }, 120)
  }

  function play(kind, key = agent, from) {
    if (synth && audible() && mix) safely(() => synth.play(kind, key, from))
  }

  function unlock(event, cue = 'enter', key = agent) {
    if (!event.isTrusted || failed || !agent || !audible()) return
    if (event.currentTarget === window && event.target.closest?.('#ot-audio-toggle, #ot-volume')) return
    if (ctx?.state === 'running') return
    safely(() => {
      if (!ctx) {
        const Audio = window.AudioContext || window.webkitAudioContext
        ctx = new Audio()
        synth = instrument(ctx)
        sync()
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      if (!entered && motion !== 'done') {
        entered = true
        play(cue, key)
      }
    })
  }

  function change(event) {
    if (event.target === slider) {
      volume = slider.valueAsNumber
      enabled = volume > 0
    } else {
      enabled = !(enabled && volume)
      if (enabled && !volume) volume = defaultVolume
    }
    try {
      localStorage.setItem(enabledKey, enabled ? 'on' : 'off')
      localStorage.setItem(volumeKey, String(volume))
    } catch { /* O controle continua funcional sem armazenamento. */ }
    paint(enabled && volume > 0, volume)
    safely(sync)
    if (enabled) unlock(event)
  }

  paint(enabled && volume > 0, volume)
  button.addEventListener('click', change, options)
  slider.addEventListener('input', change, options)
  for (const type of ['pointerup', 'keydown', 'click']) window.addEventListener(type, unlock, options)
  reduced.addEventListener('change', () => safely(sync), options)
  document.addEventListener('visibilitychange', () => safely(() => {
    sync()
    if (audible() && ctx?.state === 'suspended') ctx.resume().catch(() => {})
  }), options)
  window.addEventListener('pagehide', close, options)

  return {
    play, unlock,
    breathe(value) {
      if (synth && mix) synth.breathe(value)
    },
    update(next, state, level = 1) {
      if (agent === next && motion === state && mix === level) return
      const before = agent
      const previous = motion
      const wasChat = mix === 1
      agent = next
      motion = state
      mix = level
      safely(sync)
      if (!before || !wasChat || mix !== 1) return
      if (motion === 'done') play('close', before)
      else if (before !== agent) play('handoff', agent, before)
      else if (motion === 'speaking') play('reply')
      else if (previous === 'speaking' && motion !== 'thinking') play('settle')
      else if (motion === 'executing') play('work')
    },
    destroy() {
      events.abort()
      close()
    },
  }
}
