import { agentMascotSVG } from './mascot.js'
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

const paragraphs = [
  'leak e muza são os dois principais agentes que compõem meu ecossistema automatizado. eles já controlam boa parte da minha vida e, aqui neste site, atuam como meus assessores para a comunicação geral.',
  'por aqui você também fala diretamente comigo (mikael), basta pedir que eles me chamem a qualquer momento. a vantagem? eles avisam se estou disponível, organizam minha agenda, guardam recados sem se perder, marcam entrevistas e reuniões, e me chamam na hora quando é urgente.',
  'você também pode pedir ao leak para chamar a muza a qualquer momento, pois o leak usa motores de api e cuida de assuntos específicos e geralmente mais simples da minha rotina.',
  'já a muza é minha agente-secretária. além de um sistema robusto de segurança e saber tudo sobre mim, hoje, com o avanço da tecnologia, consigo utilizar o motor de pulso da muza e ela já controla aparelhos eletrônicos e eletrodomésticos na minha casa e no trabalho, então cuidado 👀 ao chamar ela, viu? kkkk qualquer coisinha ela tá sussurrando no meu fone de ouvido ou no alto-falante do meu quarto.',
  'tudo isso faz parte do meu experimento científico acerca da revolução industrial 4.0 > 5.0. automação e vinculação humano-máquina de forma saudável; e, por enquanto, aqui será a forma mais fácil de se comunicar comigo.',
  'se estiver de acordo, clica em seguir.',
]

// A primeira leitura ocupa a página. A releitura mantém o chat montado por baixo.
export function showTutorial(root, onAccept) {
  const page = document.createElement(onAccept ? 'main' : 'dialog')
  page.className = 'tutorial'
  page.lang = 'pt-BR'
  page.setAttribute('aria-labelledby', 'tutorial-title')
  page.innerHTML = `
    <div class="tutorial-layout">
      <header>
        <div class="tutorial-author">por mikael ferreira</div>
        <h1 id="tutorial-title" tabindex="-1" autofocus>O que é este site?</h1>
        <div class="tutorial-lines" aria-hidden="true">
          ${agentMascotSVG('leak', 'idle', 110)}
          ${agentMascotSVG('muza', 'idle', 110)}
        </div>
      </header>
      <div class="tutorial-copy">
        ${paragraphs.map(text => `<p>${text.replace(/\b(leak|muza)\b/g, '<strong data-agent="$1">$1</strong>')}</p>`).join('')}
        <button type="button" class="tutorial-next">seguir
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>
        </button>
      </div>
    </div>`

  const next = page.querySelector('.tutorial-next')
  if (onAccept) {
    root.replaceChildren(page)
    page.querySelector('h1').focus({ preventScroll: true })
    next.onclick = () => {
      accepted = true
      try {
        localStorage.setItem(storageKey, 'done')
      } catch {
        // Sem armazenamento, a escolha ainda vale até sair da página.
      }
      onAccept()
    }
    return
  }

  const close = document.createElement('button')
  close.className = 'tutorial-close'
  close.setAttribute('aria-label', 'Fechar tutorial')
  close.textContent = '×'
  close.onclick = next.onclick = () => page.close()
  page.append(close)
  page.onclose = () => page.remove()
  root.append(page)
  page.showModal()
}
