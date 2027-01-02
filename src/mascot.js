/* Uma curva por agente. O brilho e a luz móvel usam a mesma geometria.
   Os estados visuais vêm do data-state do SVG, sem timers de conversa. */

export const AGENTS = {
  leak: { name: 'Leak' },
  muza: { name: 'Muza' },
}

let lineUid = 0

const VIEW_W = 120
const VIEW_H = 36
const MID_Y = VIEW_H / 2
const STEP = 2
const TAU = Math.PI * 2

/* Temperamento de cada agente: o mesmo motor, ritmos diferentes. */
const TUNING = {
  leak: {
    seed: 1.37,
    tempo: 1,
    callDirection: 1,
    breatheHz: 0.19,
    amp: 2.65,
    cycles: [1.75, 2.65, 4.15],
    weights: [0.56, 0.28, 0.16],
    speechCycles: [5.8, 8.6, 12.4],
    speechWeights: [0.42, 0.34, 0.24],
    speechRate: 1.05,
    phase: 0.65,
  },
  muza: {
    seed: 4.91,
    tempo: 0.68,
    callDirection: -1,
    breatheHz: 0.125,
    amp: 3.25,
    cycles: [1.3, 2.05, 3.2],
    weights: [0.58, 0.27, 0.15],
    speechCycles: [4.3, 6.9, 10.1],
    speechWeights: [0.46, 0.32, 0.22],
    speechRate: 0.8,
    phase: 2.45,
  },
}

const STATES = ['idle', 'waiting', 'thinking', 'typing', 'speaking', 'executing', 'calling', 'done']

/* ---------- Ruído e curvas ---------- */

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

/* Ruído de valor suave em [-1, 1]: contínuo, sem saltos. */
function signedNoise(x) {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return (hash(i) * (1 - u) + hash(i + 1) * u) * 2 - 1
}

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function fract(v) {
  return v - Math.floor(v)
}

/* Curva suave por pontos médios: nunca estoura a
   amplitude e dá a leitura fluida da linha em qualquer tamanho. */
function buildPath(ys) {
  let d = `M0 ${ys[0].toFixed(2)}`
  for (let i = 1; i < ys.length - 1; i++) {
    const mid = (ys[i] + ys[i + 1]) / 2
    d += ` Q${i * STEP} ${ys[i].toFixed(2)} ${(i + 0.5) * STEP} ${mid.toFixed(2)}`
  }
  return d + ` L${VIEW_W} ${ys[ys.length - 1].toFixed(2)}`
}

function lineState(state) {
  if (state === 'voice') return 'speaking'
  if (state === 'tools' || state === 'tool') return 'executing'
  if (state === 'working') return 'thinking'
  return STATES.includes(state) ? state : 'idle'
}

/* A versão estática mantém a silhueta de cada atividade. */
const stills = new Map()
function stillPath(key, state) {
  const id = key + state
  if (!stills.has(id)) {
    const motion = newMotion(state)
    motion.energy = 0.72
    motion.callTime = 0.48
    motion.doneTime = 0.32
    stills.set(id, frame(motion, TUNING[key], 0).d)
  }
  return stills.get(id)
}

/* ---------- SVG ---------- */

export function agentMascotSVG(agentKey = 'leak', state = 'idle', size = 24) {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const uid = `otl${++lineUid}`
  const current = lineState(state)
  const height = Math.max(12, Math.round(Number(size) || 24))
  const width = Math.round(height * 1.9)
  const d = stillPath(key, canMove && !reduceQuery?.matches ? 'idle' : current)
  return `<svg id="${uid}" class="ot-line ot-line-${key}" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="none" data-agent="${key}" data-state="${current}" role="img" aria-label="${AGENTS[key].name}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
      <defs>
        <path id="${uid}-curve" d="${d}" vector-effect="non-scaling-stroke"/>
        <linearGradient id="${uid}-light" gradientUnits="userSpaceOnUse" x1="-17" x2="17">
          <stop stop-color="currentColor" stop-opacity="0"/>
          <stop offset=".5" stop-color="currentColor"/>
          <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <use href="#${uid}-curve" class="ot-line-glow" stroke-width="5" stroke-opacity="0.12"/>
      <use href="#${uid}-curve" class="ot-line-stroke" stroke-width="1.65"/>
      <use href="#${uid}-curve" class="ot-line-spark" stroke="url(#${uid}-light)" stroke-width="4" stroke-opacity="0"/>
    </svg>`
}

/* Invólucro usado em cabeçalhos, mensagens, comandos e marcas. */
export function mascotSVG(size = 24, agentKey = 'leak', state = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const current = lineState(state)
  return `<span class="ot-mascot ot-mascot-${key}" data-agent="${key}" data-state="${current}" aria-hidden="true">${agentMascotSVG(key, state, size)}</span>`
}

// Os fios e os pontos luminosos compartilham a curva viva do agente.
function addTrails(line) {
  const curve = line.querySelector('path')
  const count = 24
  const trails = Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count
    const scale = 1 - 1.55 * t
    const dx = (line.dataset.agent === 'leak' ? -1 : 1) * 14 * t
    return `<use href="#${curve.id}" transform="translate(${dx} ${MID_Y * (1 - scale)}) scale(1 ${scale})" stroke-width=".85" opacity="${.42 - .32 * t}"/>`
  })
  line.querySelector('defs').insertAdjacentHTML('afterend', trails.join(''))
  line.insertAdjacentHTML('beforeend', `
    <use href="#${curve.id}" class="wave-sparks" stroke-width="3.5" stroke-dasharray=".1 193 .1 73 .1 137"/>
    <use href="#${curve.id}" class="wave-glint" stroke-width="2" stroke-dasharray="34 480"/>`)
}

const breathListeners = new WeakMap()
export function bindWaves(waves, onBreath) {
  if (onBreath) breathListeners.set(waves, onBreath)
  const lines = waves.querySelectorAll('.ot-line')
  lines.forEach(addTrails)
  function excite(event) {
    for (const line of lines) {
      const { left, width } = line.getBoundingClientRect()
      const x = (event.clientX - left) / width
      if (x >= 0 && x <= 1) pulseLine(line, x)
    }
  }
  waves.onpointerdown = excite
  waves.onpointermove = excite
  return lines
}

/* ---------- Motor de movimento orgânico ---------- */

const canMove =
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  typeof requestAnimationFrame === 'function'

const lines = new Map()
const visible = new Set()
let clock = 0

let rafId = 0
let lastTick = 0
let onScreen = null
let reduceQuery = null

/* Sílaba: intervalo curto de fala com altura e duração próprias; de vez em
   quando entra uma pausa maior, como quem respira entre frases. Usada quando
   não há digitação acontecendo (janela curta de fala da resposta pronta). */
function makeSyllable(inst, P, from) {
  const base = P.seed * 11.3
  const r = (n) => hash(base + inst.syllCount * 5.7 + n * 2.3)
  inst.syllCount += 1
  let gap = 0.025 + r(1) * 0.06
  if (r(2) > 0.85) gap += (0.22 + r(3) * 0.4) / P.speechRate
  const dur = (0.15 + r(4) * 0.3) / P.speechRate
  const amp = 0.5 + r(5) * 0.5
  const start = from + gap
  return { start, end: start + dur, dur, amp, tone: r(6) }
}

function speechEnvelope(inst, sp, P) {
  if (!inst.syllable) inst.syllable = makeSyllable(inst, P, sp)
  let s = inst.syllable
  let guard = 0
  while (sp >= s.end && guard < 12) {
    s = makeSyllable(inst, P, s.end)
    guard += 1
  }
  inst.syllable = s
  if (sp < s.start) return 0.11
  const u = (sp - s.start) / s.dur
  if (u >= 1) return 0.11
  const attack = smoothstep(0, 0.16, u)
  const release = 1 - smoothstep(0.68, 1, u)
  const flutter = 0.84 + 0.16 * Math.sin(u * TAU * 1.5 + s.tone * 6.3)
  return Math.max(0.11, s.amp * attack * release * flutter)
}

/* Micro-pausa depois de um caractere: espaços e pontuação seguram a voz por
   um instante, como quem respira entre palavras e frases. */
function breakAfter(ch, r) {
  if (ch === '\n') return 0.22 + r * 0.1
  if (ch === '.' || ch === '!' || ch === '?' || ch === '…') return 0.2 + r * 0.14
  if (ch === ',' || ch === ';' || ch === ':') return 0.12 + r * 0.08
  if (ch === ' ' || ch === '\t') return 0.07 + r * 0.07
  return 0
}

/* Força de cada caractere novo: letras valem quase cheio, espaços e
   pontuação valem menos (a voz abaixa ali). */
function chunkEnergy(text, from, to, seed) {
  let peak = 0
  for (let i = from; i < to; i++) {
    const ch = text[i]
    const r = hash(seed * 37.1 + i * 1.73)
    let w
    if (ch === ' ' || ch === '\t' || ch === '\n') w = 0.3
    else if ('.!?…,;:—–-'.includes(ch)) w = 0.3
    else if ('()[]"\'`*#/\\|<>{}'.includes(ch)) w = 0.5
    else w = 0.7 + r * 0.3
    if (w > peak) peak = w
  }
  return peak
}

/* Envelope da fala. Com texto sendo digitado, segue os caracteres que
   aparecem (energia + micro-pausas). Sem texto (janela de fala da resposta
   pronta), usa as sílabas sorteadas. */
function speechEnv(inst, P, t, dt, sp, typedText) {
  const typingNow = typedText.length > 0
  if (typingNow) {
    inst.typingOn = true
    const len = typedText.length
    if (len !== inst.typingLen) {
      if (len > inst.typingLen) {
        const from = Math.max(inst.typingLen, len - 24)
        const peak = chunkEnergy(typedText, from, len, P.seed)
        inst.charEnergy = Math.max(inst.charEnergy * 0.5, peak)
        const tail = typedText[len - 1]
        const pause = breakAfter(tail, hash(P.seed * 17.3 + len * 0.71))
        if (pause > 0) {
          inst.pauseUntil = Math.max(inst.pauseUntil, t + pause / P.speechRate)
          inst.charEnergy *= tail === ' ' || tail === '\t' || tail === '\n' ? 0.5 : 0.62
        }
      } else {
        /* Texto novo (outra resposta): recomeça a energia. */
        inst.charEnergy = 0
        inst.pauseUntil = 0
      }
      inst.typingLen = len
    }
    inst.charEnergy += (0 - inst.charEnergy) * (1 - Math.exp(-dt / 0.12))
    let env
    if (t < inst.pauseUntil) {
      env = 0.08 + 0.03 * inst.charEnergy
    } else {
      const tone = 0.72 + 0.28 * Math.sin(sp * TAU * P.speechRate * 1.65 + P.phase * 2 + inst.charEnergy * 2.4)
      env = 0.08 + inst.charEnergy * 0.92 * tone
    }
    return clamp(env, 0.08, 1)
  }
  if (inst.typingOn) {
    inst.typingOn = false
    inst.typingLen = 0
    inst.charEnergy = 0
    inst.pauseUntil = 0
  }
  return speechEnvelope(inst, sp, P)
}

function newMotion(state = 'idle') {
  return {
    target: state, callTime: 0, doneTime: 0,
    w: Object.fromEntries(STATES.map(s => [s, Number(s === state)])),
    syllable: null, syllCount: 0, energy: 0, mic: 0,
    typingOn: false, typingLen: 0, charEnergy: 0, pauseUntil: 0,
  }
}

// Native SpeechSynthesis has no PCM output. Align the envelope to actual
// word events when supplied, falling back to the existing motion between
// start and end on engines without boundaries.
export function speechPulse(el, playing, boundary) {
  const inst = lines.get(el)
  if (!inst) return
  inst.playing = playing
  inst.wordAt = boundary ? performance.now() : null
}

export function microphoneLevel(el, value) {
  const inst = lines.get(el)
  if (inst) inst.micTarget = clamp(value, 0, 1)
}

/* Mesma constante para todos os pesos: a soma continua em 1 mesmo se a
   atividade mudar de novo durante a transição. O repouso assenta devagar. */
function advance(motion, target, dt) {
  const w = motion.w
  // Deixa o gesto terminar durante a mistura, inclusive se a próxima
  // chamada começar antes de o peso anterior chegar a zero.
  if (motion.target !== target) {
    if (target === 'calling') motion.callTime = 0
    if (target === 'done') motion.doneTime = 0
    motion.target = target
  }
  if (target === 'calling' || w.calling) motion.callTime += dt
  if (target === 'done' || w.done) motion.doneTime += dt
  if (w[target] === 1) return
  const tau = target === 'idle' || target === 'waiting' ? 0.24 : 0.11
  const blend = 1 - Math.exp(-dt / tau)
  for (const state of STATES) {
    w[state] += (Number(state === target) - w[state]) * blend
  }
  if (w[target] > 0.998) {
    for (const state of STATES) w[state] = Number(state === target)
  }
}

/* O pulso e a ondulação viajam juntos, sem arredondar a posição da luz
   para o ponto mais próximo da curva. */
function packet(x, center, width) {
  const dx = (x - center) / width
  return Math.exp(-dx * dx) * Math.sin(dx * 3)
}

// Impulso local do ponteiro/toque. Usa o mesmo relógio da fala e da respiração.
export function pulseLine(el, position) {
  const inst = lines.get(el)
  if (!inst || reduceQuery?.matches) return
  const target = position * VIEW_W
  inst.pulse ??= { x: target, strength: 0 }
  inst.pulse.target = target
  inst.pulse.until = clock + .12
}

function frame(motion, P, t, pulse, stage = false) {
  const { w, energy, callTime, doneTime } = motion
  const { seed, phase } = P
  const sp = t * P.tempo
  const breath = Math.sin(sp * TAU * P.breatheHz + phase + 0.45 * signedNoise(sp * 0.16 + seed))
  const drift = signedNoise(sp * 0.12 + seed)
  const ph = phase + 0.6 * drift
  const amp = P.amp * (0.9 + 0.18 * breath + 0.16 * signedNoise(sp * 0.3 + seed))
  const inhale = Math.pow(0.5 + 0.5 * breath, 4)
  const scan = 0.5 - 0.5 * Math.cos(sp * 1.95 + phase)
  const run = fract(sp * 0.52 + seed)
  const runFade = smoothstep(0, 0.12, run) * (1 - smoothstep(0.88, 1, run))

  // Chamada: um impulso principal e um eco menor na direção da troca.
  const echo = callTime > 1
  const progress = Math.min(1, echo ? callTime - 1 : callTime)
  const callX = VIEW_W * (P.callDirection > 0 ? progress : 1 - progress)
  const callStrength = Math.sin(Math.PI * progress) * (echo ? 0.52 : 1)
  const settle = w.done * Math.sin(5 * doneTime) * Math.exp(-2.7 * doneTime)

  const voiceAmp = (P.amp + 10) * (0.18 + 0.82 * energy)
  const tap = 0.5 + 0.5 * Math.sin(TAU * sp * 3.4 + phase)
  const typeX = VIEW_W * (0.5 + 0.27 * Math.sin(sp * 3 + phase))
  const thinkX = 14 + 92 * scan
  const runX = VIEW_W * run
  const calmWeight =
    w.idle + w.waiting + w.done + w.calling + 0.68 * w.thinking + 0.52 * w.executing + 0.36 * w.typing
  // Amplify only the curve around MID_Y. Scaling the entire SVG also
  // multiplies its translateY(-50%) and moves it outside the stage.
  const micGain = stage ? .24 * motion.mic * w.idle : 0
  const ys = []
  for (let x = 0; x <= VIEW_W; x += STEP) {
    const u = x / VIEW_W
    let wave = 0
    let voice = 0
    for (let i = 0; i < 3; i++) {
      const dir = i === 1 ? 1 : -1
      wave += P.weights[i] * Math.sin(TAU * P.cycles[i] * u + ph * (i + 1) + sp * dir * (0.85 + i * 0.5))
      if (w.speaking) {
        voice += P.speechWeights[i] * Math.sin(
          TAU * P.speechCycles[i] * u + phase * (i + 1) + sp * P.speechRate * dir * (5 + i * 2.5),
        )
      }
    }
    const calm = wave * amp + 0.5 * drift
    let y = calm * calmWeight
    if (w.waiting) y += w.waiting * inhale * (1.6 * wave - 1)
    if (w.thinking) y += w.thinking * 5 * packet(x, thinkX, 15)
    if (w.executing) y += w.executing * (6.5 * runFade * packet(x, runX, 13) + 1.6 * Math.sin(TAU * 4 * u - sp * 6))
    if (w.typing) {
      const ripple = packet(x, typeX, 10) + 0.45 * (1 - tap) * packet(x, typeX - 16, 9)
      y += w.typing * (2 + 6 * energy + 2 * tap) * ripple
    }
    if (w.speaking) {
      const envelope = 0.28 + 0.72 * Math.sin(Math.PI * u)
      y += w.speaking * voice * voiceAmp * envelope
    }
    if (w.calling) y += w.calling * 11 * callStrength * packet(x, callX, 18)
    if (w.done) y += 9 * settle * packet(x, 60, 24)
    if (stage) {
      y *= 1 + .32 * w.waiting - .72 * w.done
      if (micGain) y *= 1 + micGain * (1 - smoothstep(2.4, 4, Math.abs(y)))
    }
    if (pulse) y += 2.6 * pulse.strength * packet(x, pulse.x, 14)
    ys.push(MID_Y + y)
  }

  const scanLight = w.thinking * 0.55
  const runLight = w.executing * runFade * 0.68
  const typeLight = w.typing * (0.18 + 0.4 * energy + 0.2 * tap)
  const callLight = w.calling * callStrength
  const pulseLight = pulse?.strength || 0
  const light = scanLight + runLight + typeLight + callLight + pulseLight
  const glow = 0.105 + 0.025 * breath + 0.07 * w.waiting * inhale +
    0.12 * w.speaking * energy + 0.07 * light + 0.14 * settle
  return {
    d: buildPath(ys), breath,
    glow: glow.toFixed(3),
    light: Math.min(1, light).toFixed(3),
    x: light ? (thinkX * scanLight + runX * runLight + typeX * typeLight + callX * callLight + (pulse?.x || 0) * pulseLight) / light : 0,
  }
}

function paint(inst, next) {
  const prev = inst.last
  if (prev?.d !== next.d) inst.curve.setAttribute('d', next.d)
  if (prev?.glow !== next.glow) inst.glow.setAttribute('stroke-opacity', next.glow)
  if (prev?.light !== next.light) inst.spark.setAttribute('stroke-opacity', next.light)
  if (next.light !== '0.000') inst.gradient.setAttribute('gradientTransform', `translate(${next.x.toFixed(2)} 0)`)
  inst.last = next
}

function freeze(inst) {
  inst.pulse = null
  inst.motion = newMotion(inst.target)
  paint(inst, { d: stillPath(inst.key, inst.target), glow: '0.12', light: '0.000' })
}

function syncFrames() {
  if (document.hidden || reduceQuery?.matches || !visible.size) {
    if (rafId) cancelAnimationFrame(rafId)
    rafId = 0
  } else if (!rafId) {
    lastTick = performance.now()
    rafId = requestAnimationFrame(tick)
  }
}

function tick(now) {
  const dt = clamp((now - lastTick) / 1000, 0, 0.05)
  lastTick = now
  clock += dt
  // No histórico, todas as linhas em repouso do mesmo agente compartilham o quadro.
  const idle = {}
  let typed
  for (const inst of visible) {
    const { key, motion, target } = inst
    advance(motion, target, dt)
    const pulse = inst.pulse
    if (pulse) {
      const active = clock < pulse.until
      pulse.x += (pulse.target - pulse.x) * (1 - Math.exp(-dt / .07))
      pulse.strength += (Number(active) - pulse.strength) * (1 - Math.exp(-dt / (active ? .06 : .22)))
      if (!active && pulse.strength < .005) inst.pulse = null
    }
    // No palco, o ritmo de espera e de encerramento muda sem saltos de fase.
    if (inst.stage) {
      const mic = target === 'idle' ? inst.micTarget ?? 0 : 0
      const tau = mic > motion.mic ? .095 : .26
      motion.mic += (mic - motion.mic) * (1 - Math.exp(-dt / tau))
      const speed = 1 - .58 * motion.w.waiting - .88 * motion.w.done
      inst.time += dt * speed
    } else if (!pulse && motion.w.idle === 1) {
      idle[key] ??= frame(motion, TUNING[key], clock)
      paint(inst, idle[key])
      continue
    }
    const P = TUNING[key]
    if (target === 'speaking' || target === 'typing') {
      typed ??= document.querySelector('#ot-messages [data-type]')?.dataset.type || ''
      const level = inst.playing === false ? 0
        : inst.wordAt != null ? Math.exp(-(performance.now() - inst.wordAt) / 185)
          : speechEnv(motion, P, clock, dt, clock * P.tempo, typed)
      // Ataque curto e queda macia preservam as pausas entre sílabas.
      const tau = level > motion.energy ? 0.038 : 0.115
      motion.energy += (level - motion.energy) * (1 - Math.exp(-dt / tau))
    } else if (motion.w.speaking || motion.w.typing) {
      motion.energy *= Math.exp(-dt / 0.16)
      motion.syllable = null
      motion.typingLen = 0
      motion.charEnergy = 0
      motion.pauseUntil = 0
    }
    const next = frame(motion, P, inst.time ?? clock, pulse, inst.stage)
    paint(inst, next)
    if (inst.stage) breathListeners.get(inst.waves)?.(next.breath)
  }
  rafId = requestAnimationFrame(tick)
}

/* paintChat recria os SVGs com innerHTML. Reaproveita a fase, a energia e
   o último quadro somente na mesma posição e para o mesmo agente. */
function addLine(el, removed) {
  if (!el.isConnected || lines.has(el)) return
  const key = el.dataset.agent
  const stage = el.parentElement.classList.contains('ot-waves')
  const host = el.closest('[data-line-slot]')
  const slot = host && key + ':' + (host.dataset.lineSlot || host.id)
  const previous = removed?.get(slot)
  const inst = {
    key, slot, stage, waves: stage ? el.parentElement : null, time: stage ? clock : null,
    target: lineState(el.dataset.state),
    motion: previous?.motion || newMotion(),
    curve: el.querySelector('path'),
    gradient: el.querySelector('linearGradient'),
    glow: el.querySelector('.ot-line-glow'),
    spark: el.querySelector('.ot-line-spark'),
  }
  lines.set(el, inst)
  if (reduceQuery?.matches) freeze(inst)
  else if (previous?.last) paint(inst, previous.last)
  if (onScreen) onScreen.observe(el)
  else visible.add(inst)
}

function eachLine(nodes, visit) {
  for (const node of nodes) {
    if (node.nodeType !== 1) continue
    if (node.matches('.ot-line')) visit(node)
    else node.querySelectorAll('.ot-line').forEach(visit)
  }
}

function handleMutations(records) {
  const removed = new Map()
  for (const record of records) {
    eachLine(record.removedNodes, el => {
      const inst = lines.get(el)
      if (!inst) return
      if (inst.slot) removed.set(inst.slot, inst)
      onScreen?.unobserve(el)
      visible.delete(inst)
      lines.delete(el)
    })
  }
  for (const record of records) {
    eachLine(record.addedNodes, el => addLine(el, removed))
    if (record.type === 'attributes') {
      const inst = lines.get(record.target)
      if (inst) {
        inst.target = lineState(record.target.dataset.state)
        if (reduceQuery?.matches) freeze(inst)
      }
    }
  }
  syncFrames()
}

function initMotion() {
  reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  reduceQuery?.addEventListener?.('change', () => {
    if (reduceQuery.matches) lines.forEach(freeze)
    syncFrames()
  })
  document.addEventListener('visibilitychange', syncFrames)
  if (typeof IntersectionObserver === 'function') {
    onScreen = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const inst = lines.get(entry.target)
        if (!inst) continue
        if (entry.isIntersecting) visible.add(inst)
        else visible.delete(inst)
      }
      syncFrames()
    })
  }
  new MutationObserver(handleMutations).observe(document.documentElement, {
    childList: true, subtree: true, attributeFilter: ['data-state'],
  })
  document.querySelectorAll('.ot-line').forEach(el => addLine(el))
  syncFrames()
}

export const LINE_TUNING = TUNING
export const LINE_VIEW = { width: VIEW_W, height: VIEW_H }

if (canMove) initMotion()
