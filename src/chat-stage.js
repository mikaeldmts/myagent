import { AGENTS, agentMascotSVG, bindWaves, pulseLine } from './mascot.js'

// Só o protocolo decide quem ocupa o palco. O autor da última mensagem pode
// ainda estar falando quando a conversa já passou para o outro agente.
export function stagePresence(state, speaking) {
  const agent = state.urgentActive && state.urgentAgent === 'muza' ? 'muza' : 'leak'
  const status = (motion, label = motion) => ({ agent, motion, label })
  if (!state.chatEnabled) return status('done', 'pausedTitle')
  if (state.chatBusy) return status('thinking')
  if (!state.urgentActive && state.chatMessages.at(-1)?.closed) return status('done', 'closed')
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

export function mountChat(page, t) {
  const stage = page.querySelector('.ot-stage')
  const waves = stage.querySelector('.ot-waves')
  const lines = bindWaves(waves)
  const name = stage.querySelector('strong')
  const status = stage.querySelector('.ot-presence span')
  const composer = page.querySelector('#ot-form')
  const input = page.querySelector('#ot-input')
  const list = page.querySelector('#ot-messages')
  const viewport = window.visualViewport
  const impulse = waves.querySelector('.ot-impulse')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  // Tocar no desenho não desfoca o campo nem fecha o teclado.
  waves.onmousedown = event => {
    if (input && document.activeElement === input) event.preventDefault()
  }
  const endPulse = () => impulse.classList.remove('sending')
  impulse.addEventListener('animationend', endPulse)
  impulse.addEventListener('animationcancel', endPulse)
  let following = true
  let lastTop = 0

  function update({ agent, motion, label }) {
    const line = waves.querySelector(`.ot-line-${agent}`)
    if (stage.dataset.agent !== agent) {
      stage.dataset.agent = agent
      if (composer) composer.dataset.agent = agent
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
    if (status.textContent !== t(label)) status.textContent = t(label)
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

  function follow(force = false) {
    if (!list) return
    // Um trecho pode chegar antes do evento scroll do mesmo quadro.
    if (list.scrollTop < lastTop) track()
    if (force) following = true
    if (!following) return
    list.scrollTop = list.scrollHeight
    lastTop = list.scrollTop
  }
  function track() {
    lastTop = list.scrollTop
    following = list.scrollHeight - lastTop - list.clientHeight < 48
  }
  const resize = new ResizeObserver(() => follow())
  if (list) {
    list.addEventListener('scroll', track)
    resize.observe(list)
  }

  return {
    update, follow,
    disturb() {
      pulseLine(waves.querySelector(`.ot-line-${stage.dataset.agent}`), .38)
    },
    destroy() {
      resize.disconnect()
      impulse.removeEventListener('animationend', endPulse)
      impulse.removeEventListener('animationcancel', endPulse)
      waves.onpointerdown = waves.onpointermove = waves.onmousedown = null
      list?.removeEventListener('scroll', track)
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
    },
  }
}
