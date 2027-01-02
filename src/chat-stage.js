import { bindHarmony } from './harmony.js'
import { AGENTS, agentMascotSVG, bindWaves, pulseLine, speechPulse, microphoneLevel } from './mascot.js'

// Só o protocolo decide quem ocupa o palco. O autor da última mensagem pode
// ainda estar falando quando a conversa já passou para o outro agente.
export function stagePresence(state, speaking) {
  const agent = state.urgentActive && state.urgentAgent === 'muza' ? 'muza' : 'leak'
  const status = (motion, label = motion) => ({ agent, motion, label })
  if (!state.chatEnabled) return status('done', 'pausedTitle')
  if (state.chatBusy) return status('thinking')
  if (!state.urgentActive && state.chatMessages.findLast(item => !item.callSummary)?.closed) return status('done', 'closed')
  if (speaking === agent) return status('speaking', 'replying')
  if (state.urgentActive) {
    if (state.urgentNeedsMikael) return status('waiting', 'waitingMikael')
    if (state.urgentBusy) return status('executing', 'thinking')
    if (state.urgentMuzaPending) return status('waiting', 'waitMuza')
  }
  return status('idle', 'listening')
}

export function stageHTML() {
  return `<div class="ot-stage" id="ot-agent" data-agent="leak">
    <div class="ot-waves" id="ot-hero-mascot" aria-hidden="true">
      ${agentMascotSVG('leak')}
      ${agentMascotSVG('muza')}
      <span class="ot-impulse"></span>
    </div>
    <div class="ot-presence" role="status" aria-atomic="true">
      <strong></strong><span></span>
    </div>
  </div>`
}

export function mountChat(page, t, paintAudioToggle) {
  const stage = page.querySelector('.ot-stage')
  const waves = stage.querySelector('.ot-waves')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const sound = bindHarmony(page, reduced, paintAudioToggle)
  const lines = bindWaves(waves, sound.breathe)
  const name = stage.querySelector('strong')
  const status = stage.querySelector('.ot-presence span')
  const composer = page.querySelector('#ot-form')
  const input = page.querySelector('#ot-input')
  const list = page.querySelector('#ot-messages')
  const viewport = window.visualViewport
  const impulse = waves.querySelector('.ot-impulse')
  // Tocar no desenho não desfoca o campo nem fecha o teclado.
  waves.onmousedown = event => {
    if (input && document.activeElement === input) event.preventDefault()
  }
  const endPulse = () => impulse.classList.remove('sending')
  impulse.addEventListener('animationend', endPulse)
  impulse.addEventListener('animationcancel', endPulse)

  function update({ agent, motion, label, text = t(label), callLevel }) {
    sound.update(agent, motion, callLevel)
    const line = waves.querySelector(`.ot-line-${agent}`)
    if (stage.dataset.agent !== agent) {
      stage.dataset.agent = agent
      if (composer) composer.dataset.agent = agent
      if (latest) latest.dataset.agent = agent
      pulseLine(line, .5)
    }
    if (stage.dataset.state !== motion) {
      stage.dataset.state = motion
      if (motion === 'thinking' && !reduced.matches) {
        impulse.classList.add('sending')
        pulseLine(line, .5)
      }
    }
    for (const wave of lines) {
      const next = wave === line ? motion : 'idle'
      if (wave.dataset.state !== next) wave.dataset.state = next
    }
    if (name.textContent !== AGENTS[agent].name) {
      name.textContent = AGENTS[agent].name
      if (input) input.setAttribute('aria-label', t(agent === 'leak' ? 'inputAria' : 'muzaInputAria'))
    }
    if (status.textContent !== text) status.textContent = text
  }

  // O teclado móvel pode encolher apenas a viewport visual, sem mudar 100dvh.
  function fit() {
    if (!viewport || viewport.scale !== 1) return
    page.style.height = `${viewport.height}px`
    page.style.top = `${viewport.offsetTop}px`
    page.classList.toggle('keyboard', window.innerHeight - viewport.height > 100)
  }
  fit()
  viewport?.addEventListener('resize', fit)
  viewport?.addEventListener('scroll', fit)

  const latest = page.querySelector('#ot-latest')
  const nearEnd = 144
  let following = true
  let lastTop = 0
  let frame = 0
  let instant = false

  // Só um deslocamento do leitor interrompe o acompanhamento. Uma resposta
  // maior que o painel também aumenta a distância ao fim, sem mover o leitor.
  function track() {
    const top = Math.max(0, list.scrollTop)
    if (top === lastTop || instant) return
    const remaining = list.scrollHeight - list.clientHeight - top
    if (top < lastTop || remaining <= nearEnd) following = remaining <= nearEnd
    lastTop = top
    latest.hidden = following
  }

  function scrollFrame() {
    frame = 0
    track()
    if (!following) return
    const bottom = Math.max(0, list.scrollHeight - list.clientHeight)
    const distance = bottom - list.scrollTop
    // Um único movimento converge para o destino atualizado a cada quadro,
    // sem reiniciar uma animação nativa a cada trecho de texto.
    const snap = instant || reduced.matches || distance <= 8
    instant = false
    list.scrollTop = snap ? bottom : list.scrollTop + distance * .32
    lastTop = list.scrollTop
    if (!snap) frame = requestAnimationFrame(scrollFrame)
  }

  function follow(force = false) {
    if (!list) return
    if (force) {
      instant = true
      following = true
      latest.hidden = true
    }
    if (following && !frame) frame = requestAnimationFrame(scrollFrame)
  }

  function jump() {
    following = true
    latest.hidden = true
    list.focus({ preventScroll: true })
    follow()
  }

  const resize = new ResizeObserver(() => follow())
  if (list) {
    latest.addEventListener('click', jump)
    list.addEventListener('scroll', track)
    resize.observe(list)
    resize.observe(page.querySelector('#ot-history'))
    resize.observe(page.querySelector('#ot-agent-note'))
  }

  return {
    update, follow, sound,
    speech(playing, boundary) {
      for (const line of lines) speechPulse(line, playing, boundary)
    },
    level(value) {
      for (const line of lines) microphoneLevel(line, line.dataset.agent === stage.dataset.agent ? value : 0)
    },
    disturb() {
      pulseLine(waves.querySelector(`.ot-line-${stage.dataset.agent}`), .38)
    },
    destroy() {
      sound.destroy()
      resize.disconnect()
      cancelAnimationFrame(frame)
      latest?.removeEventListener('click', jump)
      impulse.removeEventListener('animationend', endPulse)
      impulse.removeEventListener('animationcancel', endPulse)
      waves.onpointerdown = waves.onpointermove = waves.onmousedown = null
      list?.removeEventListener('scroll', track)
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
    },
  }
}
