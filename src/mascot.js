/* Leak e Muza: linhas vivas em SVG inline.
   Não há mais bonequinhos: cada agente é UMA linha fluida na cor dele.
   Leak é esmeralda/verde-azulado; Muza é âmbar/amarelo.
   Estados da linha:
   - idle/waiting: onda suave subindo e descendo devagar, como respiração;
   - working/thinking: a mesma onda calma, acelerada;
   - speaking: forma de onda de voz, com picos irregulares de amplitude.
   A linha calma e a linha de voz ficam no mesmo SVG e fazem a troca por
   opacidade e escala (CSS), então parar de falar assenta de volta ao calmo. */

export const AGENTS = {
  leak: { name: 'Leak', color: '#34d399' },
  muza: { name: 'Muza', color: '#fbbf24' },
}

let lineUid = 0

const VIEW_W = 120
const VIEW_H = 36
const MID_Y = VIEW_H / 2

/* ---------- Geometria das ondas ---------- */

function fmt(value) {
  return String(Math.round(value * 100) / 100)
}

/* Curva suave por pontos médios: passa por entre os pontos sem estourar a
   amplitude, o que dá a leitura fluida de linha viva em qualquer tamanho. */
function smoothPath(points) {
  let d = `M${fmt(points[0][0])} ${fmt(points[0][1])}`
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2
    const my = (points[i][1] + points[i + 1][1]) / 2
    d += ` Q${fmt(points[i][0])} ${fmt(points[i][1])} ${fmt(mx)} ${fmt(my)}`
  }
  const last = points[points.length - 1]
  return `${d} L${fmt(last[0])} ${fmt(last[1])}`
}

/* Onda calma: periódica (60 unidades = um ciclo), com folga de dois ciclos
   para cada lado. O CSS desliza a linha em -60 por um ciclo inteiro, então o
   movimento horizontal emenda sem salto visível. */
function calmWave() {
  const period = 60
  const amp = 3.1
  const points = []
  for (let x = -period * 2; x <= VIEW_W + period * 2; x += 5) {
    points.push([x, MID_Y + Math.sin((x / period) * Math.PI * 2) * amp])
  }
  return smoothPath(points)
}

/* Onda de voz: picos irregulares de amplitude, como voz desenhada (um "M"
   de voz espalhado pela linha). O CSS anima a escala vertical dessa camada. */
const VOICE_POINTS = [
  [0, 0], [4, 0.4], [7, -1.2], [10, 2.2], [13, -3.4], [16, 1.4], [19, -6.2], [22, 3.6],
  [25, -10.4], [28, 6.2], [31, -4.4], [34, 8.8], [37, -12.6], [40, 4.2], [43, -6.8],
  [46, 10.6], [49, -8.2], [52, 3.2], [55, -11.4], [58, 6.8], [61, -5.2], [64, 9.6],
  [67, -7.4], [70, 2.6], [73, -12.2], [76, 5.4], [79, -3.6], [82, 8.2], [85, -9.4],
  [88, 3.8], [91, -6.6], [94, 7.4], [97, -4.2], [100, 2.4], [103, -5.8], [106, 2.8],
  [109, -1.6], [112, 0.8], [116, 0], [120, 0],
]

function voiceWave() {
  const points = VOICE_POINTS.map(([x, dy]) => [x, MID_Y + Math.max(-13, Math.min(13, dy))])
  return smoothPath(points)
}

const CALM_D = calmWave()
const VOICE_D = voiceWave()

function lineState(state) {
  if (state === 'speaking' || state === 'voice') return 'speaking'
  if (state === 'working' || state === 'thinking') return 'working'
  if (state === 'waiting') return 'waiting'
  if (state === 'done' || state === 'idle') return 'idle'
  return 'idle'
}

function strokePath(d) {
  return `<path class="ot-line-stroke" d="${d}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
}

/* A linha calma e a linha de voz vivem no mesmo SVG; o `data-state` no SVG
   controla a troca e as animações no CSS. */
export function agentMascotSVG(agentKey = 'leak', state = 'idle', size = 24) {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const uid = `otl${++lineUid}`
  const current = lineState(state)
  const height = Math.max(12, Math.round(Number(size) || 24))
  const width = Math.round(height * 1.9)
  return `<svg id="${uid}" class="ot-line ot-line-${key}" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="none" data-agent="${key}" data-state="${current}" role="img" aria-label="${AGENTS[key].name}">
      <g class="ot-line-layer ot-line-calm">
        <g class="ot-line-breathe">
          <g class="ot-line-flow">${strokePath(CALM_D)}</g>
        </g>
      </g>
      <g class="ot-line-layer ot-line-voice">
        <g class="ot-line-talk">${strokePath(VOICE_D)}</g>
      </g>
    </svg>`
}

/* Invólucro usado em cabeçalhos, mensagens, comandos e marcas. O estado
   chega em `data-state` para o CSS e para os testes de apresentação. */
export function mascotSVG(size = 24, agentKey = 'leak', state = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const current = lineState(state)
  return `<span class="ot-mascot ot-mascot-${key}" data-agent="${key}" data-state="${current}" aria-hidden="true">${agentMascotSVG(key, state, size)}</span>`
}
