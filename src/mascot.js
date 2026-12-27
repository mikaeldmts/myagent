/* Leak e Muza: linhas vivas em SVG inline.
   Não há bonequinhos: cada agente é UMA linha fluida na cor dele.
   Leak é esmeralda/verde-azulado; Muza é âmbar/amarelo.

   O desenho é um SVG com dois traços (brilho e linha) e o movimento é gerado
   em tempo real por um motor próprio, leve, com requestAnimationFrame:
   - a forma vem da soma de três ondas de frequências diferentes, com fases
     que derivam devagar e componentes que viajam em sentidos opostos;
   - um ruído suave (valor interpolado) muda amplitude, velocidade e brilho,
     e abre micro-pausas ocasionais, como respiração de verdade;
   - cada agente tem ritmo próprio: Leak é mais ágil e contido, Muza é mais
     lenta e ampla;
   - ao falar, os picos viram uma forma de onda de voz com sílabas de alturas
     e durações diferentes, intervalos curtos e pausas ocasionais; a mistura
     entre calmo e voz é contínua (acorda para falar e assenta ao terminar);
   - o motor pausa quando a aba fica oculta e quando a linha sai da tela, e
     não roda com prefers-reduced-motion (a linha fica estática).

   O estado chega pelo atributo `data-state` do próprio SVG (idle, waiting,
   working/thinking, speaking), escrito por quem renderiza a interface. */

export const AGENTS = {
  leak: { name: 'Leak', color: '#34d399' },
  muza: { name: 'Muza', color: '#fbbf24' },
}

let lineUid = 0

const VIEW_W = 120
const VIEW_H = 36
const MID_Y = VIEW_H / 2
const STEP = 2
const TAU = Math.PI * 2
const FRAME_MS = 32

/* Temperamento de cada agente: o mesmo motor, ritmos diferentes. */
const TUNING = {
  leak: {
    seed: 1.37,
    tempo: 1,
    breatheHz: 0.19,
    amp: 2.35,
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

/* Curva suave por pontos médios: nunca estoura a amplitude e dá a leitura
   fluida da linha em qualquer tamanho. */
function buildPath(ys) {
  let d = `M0 ${ys[0].toFixed(1)}`
  for (let i = 1; i < ys.length - 1; i++) {
    const mx = i * STEP + STEP / 2
    const my = (ys[i] + ys[i + 1]) / 2
    d += ` Q${i * STEP} ${ys[i].toFixed(1)} ${mx} ${my.toFixed(1)}`
  }
  d += ` L${(ys.length - 1) * STEP} ${ys[ys.length - 1].toFixed(1)}`
  return d
}

/* Onda calma no instante zero: usada como desenho inicial (sem JS ou com
   movimento reduzido), e o motor parte dela. */
function calmShape(key) {
  const P = TUNING[key]
  const ys = []
  for (let x = 0; x <= VIEW_W; x += STEP) {
    let y = 0
    for (let i = 0; i < 3; i++) {
      const dir = i === 1 ? 1 : -1
      y += P.weights[i] * Math.sin(TAU * P.cycles[i] * (x / VIEW_W) + P.phase * (i + 1))
    }
    ys.push(MID_Y + y * P.amp * 0.9)
  }
  return buildPath(ys)
}

const STATIC_D = {
  leak: calmShape('leak'),
  muza: calmShape('muza'),
}

function lineState(state) {
  if (state === 'speaking' || state === 'voice') return 'speaking'
  if (state === 'working' || state === 'thinking') return 'working'
  if (state === 'waiting') return 'waiting'
  return 'idle'
}

/* ---------- SVG ---------- */

export function agentMascotSVG(agentKey = 'leak', state = 'idle', size = 24) {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const uid = `otl${++lineUid}`
  const current = lineState(state)
  const height = Math.max(12, Math.round(Number(size) || 24))
  const width = Math.round(height * 1.9)
  const d = STATIC_D[key]
  return `<svg id="${uid}" class="ot-line ot-line-${key}" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="none" data-agent="${key}" data-state="${current}" role="img" aria-label="${AGENTS[key].name}">
      <path class="ot-line-glow" d="${d}" fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.14" vector-effect="non-scaling-stroke"/>
      <path class="ot-line-stroke" d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.94" vector-effect="non-scaling-stroke"/>
    </svg>`
}

/* Invólucro usado em cabeçalhos, mensagens, comandos e marcas. */
export function mascotSVG(size = 24, agentKey = 'leak', state = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const current = lineState(state)
  return `<span class="ot-mascot ot-mascot-${key}" data-agent="${key}" data-state="${current}" aria-hidden="true">${agentMascotSVG(key, state, size)}</span>`
}

/* ---------- Motor de movimento orgânico ---------- */

const canMove =
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  typeof requestAnimationFrame === 'function'

const lines = new Map()
const clocks = { leak: 3.2, muza: 9.4 }
const lastSpeechAt = { leak: -1e9, muza: -1e9 }

let engineOn = false
let rafId = 0
let lastTick = 0
let watcher = null
let onScreen = null
let reduceQuery = null

function prefersReduced() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/* Sílaba: intervalo curto de fala com altura e duração próprias; de vez em
   quando entra uma pausa maior, como quem respira entre frases. */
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

function drawLine(el, inst, t, dt) {
  const P = TUNING[inst.key]
  const target = el.getAttribute('data-state') === 'speaking' ? 1 : 0
  const tau = target > inst.blend ? 0.36 : 0.78
  inst.blend += (target - inst.blend) * (1 - Math.exp(-dt / tau))
  if (Math.abs(target - inst.blend) < 0.002) inst.blend = target
  const b = inst.blend

  if (target === 0 && b === 0) {
    inst.syllable = null
    inst.syllCount = 0
  }

  const seed = P.seed
  const sp = t * P.tempo
  const ph = P.phase + 0.62 * signedNoise(sp * 0.12 + seed + 3.1)
  const slow = signedNoise(sp * 0.22 + seed * 1.7 + 11)
  const slower = signedNoise(sp * 0.085 + seed * 3.1 + 53)
  const breath = Math.sin(
    sp * TAU * P.breatheHz + P.phase + 0.72 * signedNoise(sp * 0.16 + seed * 2.1 + 7) + 0.45 * slow,
  )
  const rest = smoothstep(0.48, 0.95, signedNoise(sp * 0.5 + seed * 2.3 + 71))
  const calmAmp = P.amp * (0.84 + 0.15 * slow + 0.1 * slower + 0.15 * breath) * (1 - 0.76 * rest)
  const drift = 0.75 * signedNoise(sp * 0.1 + seed + 29)
  const env = target === 1 || b > 0.004 ? speechEnvelope(inst, sp, P) : 0
  const voiceAmp = P.amp * 2.6 * (0.86 + 0.14 * slow)

  const ys = []
  for (let x = 0; x <= VIEW_W; x += STEP) {
    let yc = 0
    for (let i = 0; i < 3; i++) {
      const dir = i === 1 ? 1 : -1
      yc += P.weights[i] * Math.sin(TAU * P.cycles[i] * (x / VIEW_W) + ph * (i + 1) + sp * dir * (0.85 + i * 0.5))
    }
    yc = yc * calmAmp + drift
    let y = MID_Y + yc
    if (b > 0.004) {
      const wobble = signedNoise(x * 0.14 + sp * 0.9 + seed * 4.1 + 17)
      let yv = 0
      for (let i = 0; i < 3; i++) {
        const dir = i === 1 ? -1 : 1
        yv += P.speechWeights[i] * Math.sin(
          TAU * P.speechCycles[i] * (x / VIEW_W) + P.phase * (i + 1) + sp * P.speechRate * dir * (2.2 + i * 1.1),
        )
      }
      yv = yv * (0.55 + 0.45 * wobble) * env * voiceAmp
      y = MID_Y + yc * (1 - b) + yv * b
    }
    ys.push(y < 3.2 ? 3.2 : y > 32.8 ? 32.8 : y)
  }

  const d = buildPath(ys)
  if (d !== inst.lastD) {
    inst.lastD = d
    inst.stroke.setAttribute('d', d)
    inst.glow.setAttribute('d', d)
  }
  const breath01 = 0.5 + 0.5 * breath
  const glow = 0.1 + 0.07 * breath01 + 0.05 * (1 - rest) + 0.14 * b
  const alpha = Math.min(1, 0.88 + 0.1 * breath01 + 0.04 * b)
  inst.glow.setAttribute('stroke-opacity', glow.toFixed(3))
  inst.stroke.setAttribute('stroke-opacity', alpha.toFixed(3))
}

function isSettleTarget(el, lastMsg, lastCmd) {
  if (el.closest('.ot-msg-mascot')) return el === lastMsg
  if (el.closest('.ot-cmd-mascot')) return el === lastCmd
  return true
}

function addLines(elements, now) {
  const recent = {
    leak: now - lastSpeechAt.leak < 700,
    muza: now - lastSpeechAt.muza < 700,
  }
  const lastMsg = recent.leak || recent.muza ? lastOf('.ot-msg-mascot .ot-line') : null
  const lastCmd = recent.leak || recent.muza ? lastOf('.ot-cmd-mascot .ot-line') : null
  for (const el of elements) {
    if (!el || lines.has(el) || !el.isConnected) continue
    const attr = el.getAttribute('data-agent')
    const key = AGENTS[attr] ? attr : 'leak'
    const state = el.getAttribute('data-state')
    const inst = {
      key,
      blend: 0,
      visible: false,
      last: 0,
      syllable: null,
      syllCount: 0,
      lastD: '',
      glow: el.querySelector('.ot-line-glow'),
      stroke: el.querySelector('.ot-line-stroke'),
    }
    /* Depois de falar, quem substitui a linha (re-render do chat) começa já
       na forma de voz e assenta até o calmo, sem corte. */
    if (state !== 'speaking' && recent[key] && isSettleTarget(el, lastMsg, lastCmd)) {
      inst.blend = 0.8
    }
    lines.set(el, inst)
    if (onScreen) onScreen.observe(el)
    else inst.visible = true
  }
}

function lastOf(selector) {
  const all = document.querySelectorAll(selector)
  return all.length ? all[all.length - 1] : null
}

function dropLine(el, now) {
  const inst = lines.get(el)
  if (!inst) return
  if (el.getAttribute('data-state') === 'speaking' && inst.blend > 0.08) lastSpeechAt[inst.key] = now
  if (onScreen) onScreen.unobserve(el)
  lines.delete(el)
}

function handleMutations(records) {
  const now = performance.now()
  const added = []
  for (const record of records) {
    for (const node of record.removedNodes) {
      if (node.nodeType !== 1) continue
      if (node.matches && node.matches('.ot-line')) dropLine(node, now)
      else if (node.querySelectorAll) node.querySelectorAll('.ot-line').forEach((el) => dropLine(el, now))
    }
  }
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== 1) continue
      if (node.matches && node.matches('.ot-line')) added.push(node)
      else if (node.querySelectorAll) node.querySelectorAll('.ot-line').forEach((el) => added.push(el))
    }
  }
  if (added.length) addLines(added, now)
}

function tick(now) {
  if (!engineOn) return
  rafId = requestAnimationFrame(tick)
  if (document.hidden) return
  const dt = Math.min(0.09, Math.max(0.001, (now - lastTick) / 1000))
  lastTick = now
  let leakOn = false
  let muzaOn = false
  for (const [el, inst] of lines) {
    if (!el.isConnected) {
      dropLine(el, now)
      continue
    }
    if (!inst.visible) continue
    if (inst.key === 'muza') muzaOn = true
    else leakOn = true
  }
  if (leakOn) clocks.leak += dt
  if (muzaOn) clocks.muza += dt
  for (const [el, inst] of lines) {
    if (!inst.visible || !el.isConnected || !inst.stroke || !inst.glow) continue
    if (inst.last && now - inst.last < FRAME_MS) continue
    const step = inst.last ? Math.min(0.09, Math.max(0.001, (now - inst.last) / 1000)) : dt
    inst.last = now
    drawLine(el, inst, clocks[inst.key], step)
  }
}

function startMotion() {
  if (engineOn || !canMove) return
  engineOn = true
  watcher = new MutationObserver(handleMutations)
  watcher.observe(document.documentElement, { childList: true, subtree: true })
  if (typeof IntersectionObserver === 'function') {
    onScreen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const inst = lines.get(entry.target)
          if (inst) inst.visible = entry.isIntersecting
        }
      },
      { rootMargin: '48px' },
    )
  }
  const now = performance.now()
  addLines(Array.from(document.querySelectorAll('.ot-line')), now)
  lastTick = now
  rafId = requestAnimationFrame(tick)
}

function stopMotion() {
  if (!engineOn) return
  engineOn = false
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
  if (watcher) {
    watcher.disconnect()
    watcher = null
  }
  if (onScreen) {
    onScreen.disconnect()
    onScreen = null
  }
  lines.clear()
}

function initMotion() {
  if (!canMove) return
  document.addEventListener('visibilitychange', () => {
    lastTick = performance.now()
  })
  const sync = () => {
    if (prefersReduced()) stopMotion()
    else startMotion()
  }
  reduceQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  if (reduceQuery && typeof reduceQuery.addEventListener === 'function') {
    reduceQuery.addEventListener('change', sync)
  }
  sync()
}

/* Expostos para diagnóstico e testes de apresentação; não mudam o contrato
   usado pela interface. */
export const LINE_TUNING = TUNING
export const LINE_VIEW = { width: VIEW_W, height: VIEW_H }

if (canMove) initMotion()
