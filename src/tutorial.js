import { agentMascotSVG, LINE_VIEW } from './mascot.js'
import './tutorial.css'

const storageKey = 'nb_ot_tutorial'
let accepted = false

export function tutorialPending() {
  if (accepted) return false
  try {
    return localStorage.getItem(storageKey) !== 'done'
  } catch {
    return true
  }
}

const steps = [
  {
    title: 'O que é este site?', leak: 'idle', muza: 'idle',
    text: 'leak e muza são os dois principais agentes que compõem meu ecossistema automatizado. eles já controlam boa parte da minha vida e, aqui neste site, atuam como meus assessores para a comunicação geral.',
  },
  {
    title: 'Fale comigo', leak: 'speaking', muza: 'idle',
    text: 'por aqui você também fala diretamente comigo (mikael), basta pedir que eles me chamem a qualquer momento. a vantagem? eles avisam se estou disponível, organizam minha agenda, guardam recados sem se perder, marcam entrevistas e reuniões, e me chamam na hora quando é urgente.',
  },
  {
    title: 'O leak', leak: 'calling', muza: 'waiting',
    text: 'você também pode pedir ao leak para chamar a muza a qualquer momento, pois o leak usa motores de api e cuida de assuntos específicos e geralmente mais simples da minha rotina.',
  },
  {
    title: 'A muza', leak: 'waiting', muza: 'calling',
    text: 'já a muza é minha agente-secretária. além de um sistema robusto de segurança e saber tudo sobre mim, hoje, com o avanço da tecnologia, consigo utilizar o motor de pulso da muza e ela já controla aparelhos eletrônicos e eletrodomésticos na minha casa e no trabalho,',
  },
  {
    title: 'No meu ouvido', leak: 'idle', muza: 'speaking',
    text: 'então cuidado 👀 ao chamar ela, viu? kkkk qualquer coisinha ela tá sussurrando no meu fone de ouvido ou no alto-falante do meu quarto.',
  },
  {
    title: 'O experimento', leak: 'executing', muza: 'executing',
    text: 'tudo isso faz parte do meu experimento científico acerca da revolução industrial 4.0 > 5.0. automação e vinculação humano-máquina de forma saudável; e, por enquanto, aqui será a forma mais fácil de se comunicar comigo.',
  },
  {
    title: 'Meu portfólio', leak: 'done', muza: 'done',
    text: 'você também pode visitar meu portfólio profissional clicando no ícone {home} quando quiser. se estiver de acordo, clica em seguir.',
  },
]

const arrow = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>'

function highlight(text) {
  return text.replace(/\b(leak|muza)\b/g, '<strong data-agent="$1">$1</strong>')
}

function paragraphHTML({ text }, homeLink) {
  const words = text.split(' ')
  const content = words.map((word, i) => {
    if (word === '{home}') return homeLink
    return `<span style="--order:${(i / words.length).toFixed(3)}">${highlight(word)}</span>`
  })
  return `<p inert>${content.join(' ')}</p>`
}

// Cada fio acompanha a curva original do agente, sem outro loop de animação.
function addTrails(line) {
  const curve = line.querySelector('path')
  const count = 16
  const trails = Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count
    const scale = 1 - .85 * t
    return `<use href="#${curve.id}" transform="translate(${-9 * t} ${LINE_VIEW.height / 2 * (1 - scale)}) scale(1 ${scale})" stroke-width="1" opacity="${.36 - .3 * t}"/>`
  })
  line.querySelector('defs').insertAdjacentHTML('afterend', trails.join(''))
}

// A primeira leitura ocupa a página. A releitura mantém o chat montado por baixo.
export function showTutorial(root, homeLink, onAccept) {
  const page = document.createElement(onAccept ? 'main' : 'dialog')
  page.className = 'tutorial'
  page.lang = 'pt-BR'
  page.setAttribute('aria-label', steps[0].title)
  page.innerHTML = `
    <header>
      <div class="tutorial-author">
        <svg width="42" height="28" viewBox="0 0 42 28" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path stroke="var(--emerald)" d="M1 16Q7 16 11 8T21 12T31 17T41 12"/>
          <path stroke="var(--amber)" d="M1 12Q7 12 11 20T21 16T31 11T41 16"/>
        </svg>
        por mikael ferreira
      </div>
      <button type="button" class="tutorial-skip">${onAccept ? 'pular' : 'fechar'}
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="${onAccept ? 'M3 5l4 4-4 4m7-8 4 4-4 4' : 'M4 4l10 10M14 4L4 14'}"/>
        </svg>
      </button>
    </header>
    <div class="tutorial-stage">
      <nav aria-label="Etapas do tutorial">
        <span class="tutorial-number" aria-hidden="true"></span>
        ${steps.map(({ title }, i) => `<button type="button" aria-label="${i + 1}. ${title}"></button>`).join('')}
        <span aria-hidden="true">${String(steps.length).padStart(2, '0')}</span>
      </nav>
      <div class="tutorial-story" aria-live="polite" aria-atomic="true">
        <h1 tabindex="-1" autofocus></h1>
        <div class="tutorial-lines" aria-hidden="true">
          ${agentMascotSVG('leak', 'idle', 110)}
          ${agentMascotSVG('muza', 'idle', 110)}
        </div>
        <div class="tutorial-copy">
          ${steps.map(step => paragraphHTML(step, homeLink)).join('')}
        </div>
      </div>
      <div class="tutorial-actions">
        <button type="button" class="tutorial-back" aria-label="Voltar" title="Voltar">${arrow}</button>
        <button type="button" class="tutorial-next"><span></span>${arrow}</button>
      </div>
    </div>`

  const title = page.querySelector('h1')
  const paragraphs = page.querySelectorAll('.tutorial-copy p')
  const back = page.querySelector('.tutorial-back')
  const next = page.querySelector('.tutorial-next')
  const markers = page.querySelectorAll('nav button')
  const lines = page.querySelectorAll('.ot-line')
  lines.forEach(addTrails)
  let index = 0

  function go(to) {
    if (!steps[to]) return
    if ((to === 0 && document.activeElement === back) || page.querySelector('a:focus')) {
      next.focus({ preventScroll: true })
    }
    paragraphs[index].inert = true
    index = to
    const step = steps[index]
    page.querySelector('.tutorial-number').textContent = String(index + 1).padStart(2, '0')
    markers.forEach((marker, i) => {
      marker.setAttribute('aria-current', i === index ? 'step' : 'false')
      marker.classList.toggle('past', i < index)
    })
    lines.forEach(line => { line.dataset.state = step[line.dataset.agent] })
    title.innerHTML = `<span class="ot-sr">Etapa ${index + 1} de ${steps.length}. </span><span>${highlight(step.title)}</span>`
    paragraphs[index].inert = false
    back.disabled = index === 0
    next.querySelector('span').textContent = index === steps.length - 1 ? 'seguir' : 'avançar'
    page.scrollTop = 0
  }

  function finish() {
    if (!onAccept) return page.close()
    accepted = true
    try {
      localStorage.setItem(storageKey, 'done')
    } catch {
      // Sem armazenamento, a escolha ainda vale até sair da página.
    }
    onAccept()
  }

  markers.forEach((marker, i) => { marker.onclick = () => go(i) })
  page.querySelector('.tutorial-skip').onclick = finish
  back.onclick = () => go(index - 1)
  next.onclick = () => index === steps.length - 1 ? finish() : go(index + 1)
  page.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape' && onAccept) finish()
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      go(index + (event.key === 'ArrowRight' ? 1 : -1))
    }
  }

  const story = page.querySelector('.tutorial-story')
  let start
  story.onpointerdown = event => {
    if (event.isPrimary && event.pointerType === 'touch') start = event
  }
  story.onpointerup = event => {
    if (start?.pointerId !== event.pointerId) return
    const dx = event.clientX - start.clientX
    const dy = event.clientY - start.clientY
    start = null
    if (Math.abs(dx) > Math.max(50, 2 * Math.abs(dy))) go(index - Math.sign(dx))
  }
  story.onpointercancel = () => { start = null }

  go(0)
  if (onAccept) {
    root.replaceChildren(page)
    title.focus({ preventScroll: true })
  } else {
    page.onclose = () => page.remove()
    root.append(page)
    page.showModal()
  }
}
