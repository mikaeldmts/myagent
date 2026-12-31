import { agentMascotSVG, LINE_VIEW, pulseLine } from './mascot.js'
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

const labels = {
  pt: {
    author: 'por mikael ferreira', skip: 'pular', close: 'fechar', language: 'Idioma do tutorial',
    nav: 'Etapas do tutorial', step: n => `Etapa ${n} de ${steps.length}.`,
    back: 'Voltar', next: 'avançar', finish: 'seguir',
  },
  en: {
    author: 'by mikael ferreira', skip: 'skip', close: 'close', language: 'Tutorial language',
    nav: 'Tutorial steps', step: n => `Step ${n} of ${steps.length}.`,
    back: 'Back', next: 'next', finish: 'continue',
  },
}

const steps = [
  {
    leak: 'idle', muza: 'idle',
    pt: {
      title: 'O que é este site?',
      text: 'leak e muza são os dois principais agentes que compõem meu ecossistema automatizado. eles já controlam boa parte da minha vida e, aqui neste site, atuam como meus assessores para a comunicação geral.',
    },
    en: {
      title: 'What is this site?',
      text: 'leak and muza are the two main agents that make up my automated ecosystem. They already manage much of my life, and here on this site they serve as my assistants for general communication.',
    },
  },
  {
    leak: 'speaking', muza: 'idle',
    pt: {
      title: 'Fale comigo',
      text: 'por aqui você também fala diretamente comigo (mikael), basta pedir que eles me chamem a qualquer momento. a vantagem? eles avisam se estou disponível, organizam minha agenda, guardam recados sem se perder, marcam entrevistas e reuniões, e me chamam na hora quando é urgente.',
    },
    en: {
      title: 'Talk to me',
      text: 'You can also talk directly to me (Mikael) here. Just ask them to get me anytime. The advantage? They let you know if I’m available, manage my calendar, keep track of messages so none get lost, schedule interviews and meetings, and get me right away when it’s urgent.',
    },
  },
  {
    leak: 'calling', muza: 'waiting',
    pt: {
      title: 'O leak',
      text: 'você também pode pedir ao leak para chamar a muza a qualquer momento, pois o leak usa motores de api e cuida de assuntos específicos e geralmente mais simples da minha rotina.',
    },
    en: {
      title: 'Meet leak',
      text: 'You can also ask leak to call muza at any time, since leak uses API engines and handles specific, usually simpler parts of my daily routine.',
    },
  },
  {
    leak: 'waiting', muza: 'calling',
    pt: {
      title: 'A muza',
      text: 'já a muza é minha agente-secretária. além de um sistema robusto de segurança e saber tudo sobre mim, hoje, com o avanço da tecnologia, consigo utilizar o motor de pulso da muza e ela já controla aparelhos eletrônicos e eletrodomésticos na minha casa e no trabalho,',
    },
    en: {
      title: 'Meet muza',
      text: 'muza, on the other hand, is my agent and personal secretary. She has a robust security system and knows everything about me. Today, thanks to advances in technology, I can use muza’s pulse engine, and she already controls electronics and appliances at my home and at work,',
    },
  },
  {
    leak: 'idle', muza: 'speaking',
    pt: {
      title: 'No meu ouvido',
      text: 'então cuidado 👀 ao chamar ela, viu? kkkk qualquer coisinha ela tá sussurrando no meu fone de ouvido ou no alto-falante do meu quarto.',
    },
    en: {
      title: 'In my ear',
      text: 'so be careful 👀 when you call her, okay? haha. At the slightest thing, she’s already whispering in my ear through my headphones or over the speaker in my bedroom.',
    },
  },
  {
    leak: 'executing', muza: 'executing',
    pt: {
      title: 'O experimento',
      text: 'tudo isso faz parte do meu experimento científico acerca da revolução industrial 4.0 > 5.0. automação e vinculação humano-máquina de forma saudável; e, por enquanto, aqui será a forma mais fácil de se comunicar comigo.',
    },
    en: {
      title: 'The experiment',
      text: 'All of this is part of my scientific experiment on the industrial revolution from 4.0 to 5.0. It’s about automation and a healthy connection between humans and machines. For now, this will be the easiest way to reach me.',
    },
  },
  {
    leak: 'done', muza: 'done',
    pt: {
      title: 'Meu portfólio',
      text: 'você também pode visitar meu portfólio profissional clicando no ícone {home} quando quiser. se estiver de acordo, clica em seguir.',
    },
    en: {
      title: 'My portfolio',
      text: 'You can also visit my professional portfolio by clicking the {home} icon whenever you like. If you agree, click continue.',
    },
  },
]

const arrow = '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>'

function highlight(text) {
  return text.replace(/\b(leak|muza)\b/g, '<strong data-agent="$1">$1</strong>')
}

function wordsHTML(text, homeLink) {
  const words = text.split(' ')
  return words.map((word, i) => {
    if (word === '{home}') return homeLink
    return `<span style="--order:${(i / words.length).toFixed(3)}">${highlight(word)}</span>`
  }).join(' ')
}

// Os fios e os pontos luminosos compartilham a curva viva do agente.
function addTrails(line) {
  const curve = line.querySelector('path')
  const count = 24
  const trails = Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count
    const scale = 1 - 1.55 * t
    const dx = (line.dataset.agent === 'leak' ? -1 : 1) * 14 * t
    return `<use href="#${curve.id}" transform="translate(${dx} ${LINE_VIEW.height / 2 * (1 - scale)}) scale(1 ${scale})" stroke-width=".85" opacity="${.42 - .32 * t}"/>`
  })
  line.querySelector('defs').insertAdjacentHTML('afterend', trails.join(''))
  line.insertAdjacentHTML('beforeend', `
    <use href="#${curve.id}" class="tutorial-sparks" stroke-width="3.5" stroke-dasharray=".1 193 .1 73 .1 137"/>
    <use href="#${curve.id}" class="tutorial-glint" stroke-width="2" stroke-dasharray="34 480"/>`)
}

// A primeira leitura ocupa a página. A releitura mantém o chat montado por baixo.
export function showTutorial(root, { firstVisit, lang, homeLink, homeLabel, onLanguage, onFinish }) {
  const page = document.createElement(firstVisit ? 'main' : 'dialog')
  page.className = 'tutorial'
  page.innerHTML = `
    <header>
      <div class="tutorial-author">
        <svg width="42" height="28" viewBox="0 0 42 28" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path stroke="var(--emerald)" d="M1 16Q7 16 11 8T21 12T31 17T41 12"/>
          <path stroke="var(--amber)" d="M1 12Q7 12 11 20T21 16T31 11T41 16"/>
        </svg>
        <span></span>
      </div>
      <div class="tutorial-language" role="group">
        <button type="button" data-lang="pt" lang="pt-BR" aria-label="Português">PT</button>
        <button type="button" data-lang="en" lang="en" aria-label="English">EN</button>
      </div>
      <button type="button" class="tutorial-skip"><span></span>
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="${firstVisit ? 'M3 5l4 4-4 4m7-8 4 4-4 4' : 'M4 4l10 10M14 4L4 14'}"/>
        </svg>
      </button>
    </header>
    <div class="tutorial-stage">
      <nav>
        <span class="tutorial-number" aria-hidden="true"></span>
        ${steps.map(() => '<button type="button"></button>').join('')}
        <span aria-hidden="true">${String(steps.length).padStart(2, '0')}</span>
      </nav>
      <div class="tutorial-story" aria-live="polite" aria-atomic="true">
        <h1 tabindex="-1" autofocus></h1>
        <div class="tutorial-lines" aria-hidden="true">
          <div class="tutorial-aura"></div><div class="tutorial-aura"></div>
          ${agentMascotSVG('leak', 'idle', 110)}
          ${agentMascotSVG('muza', 'idle', 110)}
        </div>
        <div class="tutorial-copy"></div>
      </div>
      <div class="tutorial-actions">
        <button type="button" class="tutorial-back">${arrow}</button>
        <button type="button" class="tutorial-next"><span></span>${arrow}</button>
      </div>
    </div>`

  const title = page.querySelector('h1')
  const copy = page.querySelector('.tutorial-copy')
  const back = page.querySelector('.tutorial-back')
  const next = page.querySelector('.tutorial-next')
  const markers = page.querySelectorAll('nav button')
  const languages = page.querySelectorAll('[data-lang]')
  const waves = page.querySelector('.tutorial-lines')
  const lines = waves.querySelectorAll('.ot-line')
  const auras = waves.querySelectorAll('.tutorial-aura')
  lines.forEach(addTrails)
  let index = 0

  function localize() {
    const ui = labels[lang]
    page.lang = lang === 'pt' ? 'pt-BR' : 'en'
    page.setAttribute('aria-label', steps[0][lang].title)
    page.querySelector('.tutorial-author span').textContent = ui.author
    page.querySelector('.tutorial-skip span').textContent = firstVisit ? ui.skip : ui.close
    page.querySelector('.tutorial-language').setAttribute('aria-label', ui.language)
    languages.forEach(button => button.setAttribute('aria-pressed', button.dataset.lang === lang))
    page.querySelector('nav').setAttribute('aria-label', ui.nav)
    markers.forEach((marker, i) => {
      const label = `${i + 1}. ${steps[i][lang].title}`
      marker.setAttribute('aria-label', label)
      marker.title = label
    })
    back.title = ui.back
    back.setAttribute('aria-label', ui.back)
    copy.innerHTML = steps.map(step => `<p inert>${wordsHTML(step[lang].text, homeLink)}</p>`).join('')
    const home = copy.querySelector('.ot-home-link')
    home.title = homeLabel(lang)
    home.setAttribute('aria-label', home.title)
    go(index)
  }

  function go(to) {
    if (!steps[to]) return
    if ((to === 0 && document.activeElement === back) || page.querySelector('a:focus')) {
      next.focus({ preventScroll: true })
    }
    page.dataset.direction = to < index ? 'back' : 'forward'
    copy.children[index].inert = true
    index = to
    const step = steps[index]
    const ui = labels[lang]
    page.querySelector('.tutorial-number').textContent = String(index + 1).padStart(2, '0')
    markers.forEach((marker, i) => {
      marker.setAttribute('aria-current', i === index ? 'step' : 'false')
      marker.classList.toggle('past', i < index)
    })
    lines.forEach((line, i) => {
      auras[i].dataset.voice = step[line.dataset.agent]
      line.dataset.state = step[line.dataset.agent]
      pulseLine(line, .5)
    })
    title.innerHTML = `<span class="ot-sr">${ui.step(index + 1)} </span>${wordsHTML(step[lang].title)}`
    copy.children[index].inert = false
    back.disabled = index === 0
    next.querySelector('span').textContent = index === steps.length - 1 ? ui.finish : ui.next
    page.scrollTop = 0
  }

  function finish() {
    if (!firstVisit) return page.close()
    accepted = true
    try {
      localStorage.setItem(storageKey, 'done')
    } catch {
      // Sem armazenamento, a escolha ainda vale até sair da página.
    }
    onFinish(lang)
  }

  languages.forEach(button => {
    button.onclick = () => {
      onLanguage(button.dataset.lang)
      if (lang === button.dataset.lang) return
      lang = button.dataset.lang
      localize()
    }
  })
  markers.forEach((marker, i) => { marker.onclick = () => go(i) })
  page.querySelector('.tutorial-skip').onclick = finish
  back.onclick = () => go(index - 1)
  next.onclick = () => index === steps.length - 1 ? finish() : go(index + 1)
  page.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape' && firstVisit) finish()
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      go(index + (event.key === 'ArrowRight' ? 1 : -1))
    }
  }

  function excite(event) {
    for (const line of lines) {
      const { left, width } = line.getBoundingClientRect()
      const x = (event.clientX - left) / width
      if (x >= 0 && x <= 1) pulseLine(line, x)
    }
  }
  waves.onpointerdown = excite
  waves.onpointermove = excite
  const story = page.querySelector('.tutorial-story')
  let start
  story.onpointerover = event => {
    const name = event.target.closest('strong[data-agent]')
    if (name) pulseLine(waves.querySelector(`.ot-line-${name.dataset.agent}`), .5)
  }
  story.onpointerdown = event => {
    if (event.isPrimary && event.pointerType === 'touch') start = event
  }
  // Um deslize horizontal navega entre etapas. Evita que a inércia do gesto
  // consuma o toque seguinte sem bloquear a rolagem vertical.
  story.addEventListener('touchmove', event => {
    if (!start || !event.cancelable || event.touches.length !== 1) return
    const touch = event.touches[0]
    const dx = touch.clientX - start.clientX
    const dy = touch.clientY - start.clientY
    if (Math.abs(dx) > 2 * Math.abs(dy)) event.preventDefault()
  }, { passive: false })
  story.onpointerup = event => {
    if (start?.pointerId !== event.pointerId) return
    const dx = event.clientX - start.clientX
    const dy = event.clientY - start.clientY
    start = null
    if (Math.abs(dx) > Math.max(50, 2 * Math.abs(dy))) go(index - Math.sign(dx))
  }
  story.onpointercancel = () => { start = null }

  localize()
  if (firstVisit) {
    root.replaceChildren(page)
    title.focus({ preventScroll: true })
  } else {
    page.onclose = () => {
      page.remove()
      onFinish(lang)
    }
    root.append(page)
    page.showModal()
  }
}
