import './style.css'
import { authClient, authConfigured } from './auth.js'
import { health, callApi } from './api.js'

const ADMIN_EMAIL = 'mikaelmatos.adm@gmail.com'

const VIEWS = {
  painel: 'Painel',
  atividades: 'Atividades',
  notas: 'Anotações',
  integracoes: 'Integrações',
  admin: 'Admin',
}

const ICONS = {
  painel: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  atividades: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1.2 1.2L7.5 4.5M4 12l1.2 1.2L7.5 10.5M4 18l1.2 1.2L7.5 16.5"/>',
  notas: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h5"/>',
  integracoes: '<path d="M12 3l8 4.5-8 4.5-8-4.5L12 3z"/><path d="M4 12l8 4.5 8-4.5"/><path d="M4 16.5L12 21l8-4.5"/>',
  admin: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  logout: '<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  bolt: '<path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12l1-8z"/>',
  sparkle: '<path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3z"/>',
  notion: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 16.5V7.5l6 9V7.5"/>',
  code: '<path d="M8 8l-4 4 4 4"/><path d="M16 8l4 4-4 4"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l2 2M15 8l2 2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  up: '<path d="M12 19V5"/><path d="M5 12l7-7 7 7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  chat: '<path d="M4 5h16v11H9l-5 4V5z"/><path d="M8 9h8M8 12h5"/>',
}

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`
}

const FMT_SHORT = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
const FMT_NUM = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
const FMT_FULL = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const FMT_WEEK = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' })
const FMT_TODAY = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

const AI_STORE = 'nb_ai_messages'
const LANG_STORE = 'nb_ot_lang'
const LANGS = ['pt', 'en']

/* Texts of the public Leak page. The admin panel stays in Portuguese. */
const I18N = {
  pt: {
    title: 'Leak — meu agente pessoal e social',
    description:
      'Leak — meu agente pessoal e social. Fique à vontade para deixar um recado, pedir um agendamento ou propor uma entrevista.',
    ogDescription:
      'Fique à vontade para falar com o meu agente: deixe um recado, peça um agendamento ou proponha uma entrevista.',
    locale: 'pt_BR',
    railSub: 'agente pessoal e social · mikael matos',
    portfolio: 'visite meu portfólio',
    chatAria: 'Chat com o Leak',
    panelSub: 'agente pessoal e social do Mikael',
    muzaSub: 'agente-secretária do Mikael · triagem',
    reset: 'Reiniciar conversa',
    inputPlaceholder: 'Escreva sua mensagem',
    inputAria: 'Mensagem para o Leak',
    sendAria: 'Enviar mensagem',
    pausedTitle: 'Chat pausado',
    pausedDefault: 'O chat com o Leak está pausado no momento. Volte mais tarde.',
    greeting:
      'Oi! Esse é o meu agente pessoal. Ele me ajuda a manter a ordem na casa no dia a dia. Se não for muito urgente, fala aqui mesmo, o Leak vai registrar o seu recado pra mim. Mas se precisar me chamar, digita /carcosa, que a Muza, minha agente-secretária, vai falar com você e me acionar pra que eu venha te responder pessoalmente se for necessário.',
    helloTitle: 'Olá, eu sou o Leak',
    heroSub:
      'Oi! Esse é o meu agente pessoal. Ele me ajuda a manter a ordem na casa no dia a dia. Se não for muito urgente, fala aqui mesmo, o Leak vai registrar o seu recado pra mim. Mas se precisar me chamar, digita /carcosa, que a Muza, minha agente-secretária, vai falar com você e me acionar pra que eu venha te responder pessoalmente se for necessário.',
    badgeScheduled: 'Meu agente anotou o seu horário na agenda; eu respondo para confirmar',
    badgeRegistered: 'Meu agente registrou a sua mensagem; eu respondo pelo contato informado',
    thinking: 'processando sua mensagem',
    muzaThinking: 'fazendo a triagem da sua mensagem',
    taskLeak: 'executando sua tarefa',
    taskMuza: 'fazendo a triagem',
    waitMuza: 'aguardando o Mikael',
    taskDone: 'tarefa concluída',
    heroStatusIdle: 'disponível',
    companionAria: 'Agente em atividade',
    fallbackReply: 'Sem resposta agora. Tente de novo.',
    errorDefault: 'Não consegui falar com o Leak agora. Tente de novo.',
    urgentPill: 'urgente · Muza',
    urgentWaiting: 'aguardando a Muza responder',
    urgentClosed: 'O atendimento com a Muza foi encerrado. Pode continuar falando com o Leak.',
    tokenButton: 'Tenho um código de urgência',
    tokenPlaceholder: 'Código (ex.: ABCD-EFGH)',
    tokenSubmit: 'Retomar',
    tokenRequired: 'Digite o código.',
    urgentResumed: 'Conversa urgente retomada.',
    adminLink: 'acesso admin',
    langAria: 'Idioma da página',
  },
  en: {
    title: 'Leak — my personal and social agent',
    description:
      'Leak — my personal and social agent. Feel free to leave a message, ask for a meeting or propose an interview.',
    ogDescription:
      'Feel free to talk to my agent: leave a message, ask for a meeting or propose an interview.',
    locale: 'en_US',
    railSub: 'personal & social agent · mikael matos',
    portfolio: 'visit my portfolio',
    chatAria: 'Chat with Leak',
    panelSub: "Mikael's personal and social agent",
    muzaSub: "Mikael's secretary agent · triage",
    reset: 'Restart conversation',
    inputPlaceholder: 'Type your message',
    inputAria: 'Message to Leak',
    sendAria: 'Send message',
    pausedTitle: 'Chat paused',
    pausedDefault: 'The chat with Leak is paused right now. Come back later.',
    greeting:
      "Hi! This is my personal agent. It helps me keep the house in order day to day. If it is not very urgent, just say it here; Leak will register your message for me. But if you need to call me, type /carcosa and Muza, my secretary agent, will talk to you and call me. I will reply to you in person if needed.",
    helloTitle: 'Hi, I am Leak',
    heroSub:
      "Hi! This is my personal agent. It helps me keep the house in order day to day. If it is not very urgent, just say it here; Leak will register your message for me. But if you need to call me, type /carcosa and Muza, my secretary agent, will talk to you and call me. I will reply to you in person if needed.",
    badgeScheduled: 'My agent noted your time in the schedule; I will reply to confirm',
    badgeRegistered: 'My agent saved your message; I will reply through the contact you gave',
    thinking: 'processing your message',
    muzaThinking: 'triaging your message',
    taskLeak: 'running your task',
    taskMuza: 'doing the triage',
    waitMuza: 'waiting for Mikael',
    taskDone: 'task done',
    heroStatusIdle: 'available',
    companionAria: 'Agent at work',
    fallbackReply: 'No reply right now. Try again.',
    errorDefault: 'I could not talk to Leak now. Try again.',
    urgentPill: 'urgent · Muza',
    urgentWaiting: 'waiting for Muza to reply',
    urgentClosed: 'The chat with Muza is closed. You can keep talking to Leak.',
    tokenButton: 'I have an urgent code',
    tokenPlaceholder: 'Code (e.g. ABCD-EFGH)',
    tokenSubmit: 'Resume',
    tokenRequired: 'Enter the code.',
    urgentResumed: 'Urgent chat resumed.',
    adminLink: 'admin access',
    langAria: 'Page language',
  },
}

function loadLang() {
  try {
    const saved = localStorage.getItem(LANG_STORE)
    if (LANGS.includes(saved)) return saved
  } catch {
    // Storage can be blocked; use the browser language.
  }
  const nav = (typeof navigator !== 'undefined' && (navigator.languages?.[0] || navigator.language)) || ''
  return /^en\b/i.test(nav) ? 'en' : 'pt'
}

let lang = loadLang()

function t(key) {
  const dict = I18N[lang] || I18N.pt
  return dict[key] ?? I18N.pt[key] ?? ''
}

/* Each language keeps its own visitor conversation. */
function chatStoreKey() {
  return lang === 'en' ? 'nb_ot_chat_en' : 'nb_ot_chat'
}

function convoStoreKey() {
  return lang === 'en' ? 'nb_ot_convo_en' : 'nb_ot_convo'
}

function urgentTokenStoreKey() {
  return lang === 'en' ? 'nb_ot_utoken_en' : 'nb_ot_utoken'
}

function initialMessage() {
  return { role: 'assistant', greeting: true, content: t('greeting') }
}

let chatTimer = null
let urgentTimer = null
let urgListTimer = null
let urgMsgTimer = null
let fallbackConvoId = ''
let urgentResuming = false
const fallbackUrgentTokens = {}

/* Agent mascots. Leak and Muza are round robot mascots: Leak is the cyan robot with
   an antenna (first agent, normal chat), Muza is the golden robot with a crown
   (secretary agent, /carcosa chat). Both are drawn as inline SVG with animated
   parts that react to the agent state. */
const AGENTS = {
  leak: { name: 'Leak', color: '#34d399' },
  muza: { name: 'Muza', color: '#fbbf24' },
}

let mascotUid = 0

const MASCOT_PALETTES = {
  leak: {
    line: '#08242b', seam: '#0a2a31',
    shell0: '#d6fffb', shell1: '#48dcd8', shell2: '#0e8aa3',
    pod0: '#b3fcf5', pod1: '#1a9fb4',
    arm: '#3fd0cd', claw: '#55e0da', clawDark: '#1d9fb0',
    eye: '#04202a', shine: '#e9fffd', mouth: '#062128',
    glow: '#7bf7ee', rim: '#f2fffe', bounce: '#2fd6d2',
  },
  muza: {
    line: '#3a2606', seam: '#3a2606',
    shell0: '#fff6b8', shell1: '#ffc93c', shell2: '#d17f0c',
    pod0: '#ffec9a', pod1: '#df9214',
    arm: '#f5b42c', claw: '#ffd254', clawDark: '#dd9214',
    eye: '#2c1a02', shine: '#fff9e2', mouth: '#341d02',
    glow: '#ffe071', rim: '#fffbe8', bounce: '#ffb92e',
  },
}

function mascotStar(cx, cy, r) {
  const k = Math.round(r * 0.3 * 100) / 100
  return `M${cx} ${cy - r} L${cx + k} ${cy - k} L${cx + r} ${cy} L${cx + k} ${cy + k} L${cx} ${cy + r} L${cx - k} ${cy + k} L${cx - r} ${cy} L${cx - k} ${cy - k} Z`
}

/* Shared robot art. `p` prefixes the gradient ids so several mascots can live
   on the same page without sharing defs. Both agents share the shell, face,
   arms, feet and effects; only their head gear and colors differ. */
function mascotArt(kind, p) {
  const m = kind === 'muza'
  const c = MASCOT_PALETTES[kind] || MASCOT_PALETTES.leak
  const headgear = m
    ? `<g class="ot-bot-antenna ot-bot-crown">
        <path d="M48 41 L41 21 M60 38 L60 12 M72 41 L79 21" fill="none" stroke="${c.line}" stroke-width="5" stroke-linecap="round"/>
        <path d="M48 41 L41 21 M60 38 L60 12 M72 41 L79 21" fill="none" stroke="${c.arm}" stroke-width="2.4" stroke-linecap="round"/>
        <circle cx="40" cy="19" r="5.2" fill="${c.claw}" stroke="${c.line}" stroke-width="2.8"/>
        <circle cx="80" cy="19" r="5.2" fill="${c.claw}" stroke="${c.line}" stroke-width="2.8"/>
        <circle cx="60" cy="10" r="6.2" fill="${c.glow}" stroke="${c.line}" stroke-width="2.8"/>
        <circle cx="58" cy="8" r="2" fill="#ffffff" opacity="0.9"/>
        <path d="M45 40 Q60 33 75 40 L73 47 Q60 41 47 47 Z" fill="${c.claw}" stroke="${c.line}" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M51 41 Q60 37 69 41" fill="none" stroke="${c.rim}" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
        <circle class="ot-bot-gem" cx="60" cy="42.6" r="2.7" fill="${c.glow}"/>
      </g>`
    : `<g class="ot-bot-antenna">
        <path d="M68 37 C68 28 70 20 75 13" fill="none" stroke="${c.line}" stroke-width="4.6" stroke-linecap="round"/>
        <path d="M68 37 C68 28 70 20 75 13" fill="none" stroke="${c.arm}" stroke-width="2" stroke-linecap="round"/>
        <circle class="ot-bot-ball-halo" cx="76" cy="11" r="10" fill="none" stroke="${c.glow}" stroke-width="2"/>
        <circle class="ot-bot-ping ot-bot-ping-1" cx="76" cy="11" r="10" fill="none" stroke="${c.glow}" stroke-width="2"/>
        <circle class="ot-bot-ping ot-bot-ping-2" cx="76" cy="11" r="10" fill="none" stroke="${c.glow}" stroke-width="2"/>
        <circle cx="76" cy="11" r="7" fill="${c.glow}" stroke="${c.line}" stroke-width="3"/>
        <circle cx="74" cy="9" r="2.4" fill="#ffffff" opacity="0.9"/>
      </g>`
  const earCx = m ? 98 : 22
  return `<defs>
      <radialGradient id="${p}-shell" cx="34%" cy="24%" r="86%">
        <stop offset="0%" stop-color="${c.shell0}"/>
        <stop offset="42%" stop-color="${c.shell1}"/>
        <stop offset="100%" stop-color="${c.shell2}"/>
      </radialGradient>
      <linearGradient id="${p}-pod" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${c.pod0}"/>
        <stop offset="100%" stop-color="${c.pod1}"/>
      </linearGradient>
      <linearGradient id="${p}-arm" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${c.claw}"/>
        <stop offset="100%" stop-color="${c.arm}"/>
      </linearGradient>
    </defs>
    <ellipse class="ot-bot-shadow" cx="60" cy="119" rx="30" ry="5.4" fill="#000" opacity="0.36"/>
    <ellipse class="ot-bot-ring" cx="60" cy="118" rx="33" ry="6.4" fill="none" stroke="${c.glow}" stroke-width="1.6" stroke-dasharray="5 7"/>
    <g class="ot-bot-body">
      <g class="ot-bot-feet">
        <g class="ot-bot-foot ot-bot-foot-l"><g transform="rotate(-8 41 110)">
          <ellipse cx="41" cy="110" rx="12.5" ry="8.5" fill="url(#${p}-pod)" stroke="${c.line}" stroke-width="3.2"/>
          <ellipse cx="37.5" cy="107" rx="4.6" ry="2.1" fill="${c.rim}" opacity="0.6" transform="rotate(-8 37.5 107)"/>
          <path d="M33 115 Q41 118 49 114" fill="none" stroke="${c.line}" stroke-width="1.8" stroke-linecap="round" opacity="0.35"/>
        </g></g>
        <g class="ot-bot-foot ot-bot-foot-r"><g transform="rotate(8 79 110)">
          <ellipse cx="79" cy="110" rx="12.5" ry="8.5" fill="url(#${p}-pod)" stroke="${c.line}" stroke-width="3.2"/>
          <ellipse cx="75.5" cy="107" rx="4.6" ry="2.1" fill="${c.rim}" opacity="0.6" transform="rotate(-8 75.5 107)"/>
          <path d="M71 114 Q79 118 87 115" fill="none" stroke="${c.line}" stroke-width="1.8" stroke-linecap="round" opacity="0.35"/>
        </g></g>
      </g>
      <g class="ot-bot-ear">
        <circle cx="${earCx}" cy="72" r="11.5" fill="${c.arm}" stroke="${c.line}" stroke-width="3"/>
        <circle cx="${earCx}" cy="72" r="7" fill="${c.line}" opacity="0.92"/>
        <circle class="ot-bot-ear-led" cx="${earCx}" cy="72" r="3.4" fill="${c.glow}"/>
        <path d="M${earCx - 5} 65 C${earCx - 8} 68 ${earCx - 9} 71 ${earCx - 8} 75" fill="none" stroke="${c.rim}" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
      </g>
      <circle class="ot-bot-shell" cx="60" cy="68" r="37" fill="url(#${p}-shell)" stroke="${c.line}" stroke-width="3.8"/>
      <path class="ot-bot-gloss" d="M30 59 C33 45 45 34 61 33 C50 40 42 49 38 63 Z" fill="${c.rim}" opacity="0.5"/>
      <circle class="ot-bot-gloss" cx="43" cy="39" r="2.8" fill="${c.rim}" opacity="0.55"/>
      <path d="M39 95 C49 103 70 104 84 93" fill="none" stroke="${c.bounce}" stroke-width="3" stroke-linecap="round" opacity="0.5"/>
      <path d="M82 48 C89 57 91 67 89 78" fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round" opacity="0.28"/>
      <path d="M44 46 C52 39 64 36 74 39" fill="none" stroke="${c.seam}" stroke-width="2" stroke-linecap="round" opacity="0.3"/>
      <circle cx="86" cy="55" r="1.7" fill="${c.seam}" opacity="0.45"/>
      <circle cx="38" cy="90" r="1.7" fill="${c.seam}" opacity="0.35"/>
      ${headgear}
      <g class="ot-bot-face">
        <g class="ot-bot-eyes">
          <path d="M35 62 C42 63 49 65 55 67 L53 79 C47 81 40 80 37 74 Z" fill="${c.eye}"/>
          <path d="M85 62 C78 63 71 65 65 67 L67 79 C73 81 80 80 83 74 Z" fill="${c.eye}"/>
          <g class="ot-bot-pupils">
            <ellipse cx="47" cy="72" rx="4" ry="2.6" fill="${c.shine}" opacity="0.92" transform="rotate(20 47 72)"/>
            <ellipse cx="73" cy="72" rx="4" ry="2.6" fill="${c.shine}" opacity="0.92" transform="rotate(-20 73 72)"/>
            <circle cx="50.5" cy="70" r="1.2" fill="#ffffff"/>
            <circle cx="69.5" cy="70" r="1.2" fill="#ffffff"/>
          </g>
        </g>
        <g class="ot-bot-eyes-happy">
          <path d="M36 73 Q45 64 54 72" fill="none" stroke="${c.eye}" stroke-width="3.6" stroke-linecap="round"/>
          <path d="M66 72 Q75 64 84 73" fill="none" stroke="${c.eye}" stroke-width="3.6" stroke-linecap="round"/>
        </g>
        <path class="ot-bot-mouth ot-bot-mouth-idle" d="M52 91 Q60 95.5 68 90.5" fill="none" stroke="${c.mouth}" stroke-width="3" stroke-linecap="round"/>
        <path class="ot-bot-mouth ot-bot-mouth-work" d="M52 89 Q60 86.5 68 89 Q67 98 60 98 Q53 98 52 89 Z" fill="${c.mouth}"/>
        <path class="ot-bot-mouth ot-bot-mouth-wait" d="M54 92 Q60 90 66 92" fill="none" stroke="${c.mouth}" stroke-width="3" stroke-linecap="round"/>
        <path class="ot-bot-mouth ot-bot-mouth-happy" d="M49 87 Q60 100 71 87" fill="none" stroke="${c.mouth}" stroke-width="3.4" stroke-linecap="round"/>
      </g>
      <g class="ot-bot-arms">
        <g class="ot-bot-arm ot-bot-arm-l">
          <circle cx="37" cy="87" r="6.6" fill="${c.clawDark}" stroke="${c.line}" stroke-width="2.8"/>
          <path d="M37 88 C31 96 35 103 45 105" fill="none" stroke="${c.line}" stroke-width="11.5" stroke-linecap="round"/>
          <path d="M37 88 C31 96 35 103 45 105" fill="none" stroke="url(#${p}-arm)" stroke-width="6" stroke-linecap="round"/>
          <circle cx="49" cy="105" r="9" fill="${c.claw}" stroke="${c.line}" stroke-width="2.8"/>
          <circle cx="49" cy="105" r="3.4" fill="${c.clawDark}"/>
          <path d="M53 98.5 L57 101.5 M56 103 L58.5 105.5" fill="none" stroke="${c.line}" stroke-width="2.2" stroke-linecap="round"/>
          <ellipse cx="45.5" cy="101.5" rx="2.8" ry="1.7" fill="${c.rim}" opacity="0.6" transform="rotate(-24 45.5 101.5)"/>
          <circle cx="34.5" cy="84.5" r="2" fill="${c.rim}" opacity="0.7"/>
        </g>
        <g class="ot-bot-arm ot-bot-arm-r">
          <circle cx="83" cy="87" r="6.6" fill="${c.clawDark}" stroke="${c.line}" stroke-width="2.8"/>
          <path d="M83 88 C89 96 85 103 75 105" fill="none" stroke="${c.line}" stroke-width="11.5" stroke-linecap="round"/>
          <path d="M83 88 C89 96 85 103 75 105" fill="none" stroke="url(#${p}-arm)" stroke-width="6" stroke-linecap="round"/>
          <circle cx="71" cy="105" r="9" fill="${c.claw}" stroke="${c.line}" stroke-width="2.8"/>
          <circle cx="71" cy="105" r="3.4" fill="${c.clawDark}"/>
          <path d="M67 98.5 L63 101.5 M64 103 L61.5 105.5" fill="none" stroke="${c.line}" stroke-width="2.2" stroke-linecap="round"/>
          <ellipse cx="74.5" cy="101.5" rx="2.8" ry="1.7" fill="${c.rim}" opacity="0.6" transform="rotate(24 74.5 101.5)"/>
          <circle cx="85.5" cy="84.5" r="2" fill="${c.rim}" opacity="0.7"/>
        </g>
      </g>
      <g class="ot-bot-fx">
        <circle class="ot-bot-spark ot-bot-spark-1" cx="30" cy="104" r="2.4" fill="${c.glow}"/>
        <circle class="ot-bot-spark ot-bot-spark-2" cx="90" cy="104" r="2.1" fill="${c.glow}"/>
        <circle class="ot-bot-spark ot-bot-spark-3" cx="60" cy="99" r="1.9" fill="${c.glow}"/>
        <path class="ot-bot-star ot-bot-star-1" d="${mascotStar(14, 52, 5.6)}" fill="${c.glow}"/>
        <path class="ot-bot-star ot-bot-star-2" d="${mascotStar(106, 48, 5)}" fill="${c.glow}"/>
        <path class="ot-bot-star ot-bot-star-3" d="${mascotStar(26, 24, 4.4)}" fill="${c.glow}"/>
        <path class="ot-bot-star ot-bot-star-4" d="${mascotStar(98, 22, 4)}" fill="${c.glow}"/>
      </g>
    </g>`
}

/* Inline SVG mascot for any size and state. */
function agentMascotSVG(agentKey = 'leak', state = 'idle', size = 24) {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const uid = `otm${++mascotUid}`
  const art = mascotArt(key, uid)
  return `<svg class="ot-bot ot-bot-${key}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 128" data-state="${state}" role="img" aria-label="${AGENTS[key].name}">${art}</svg>`
}

/* Wrapper with the glow and the active state used in headers and marks. */
function mascotSVG(size = 24, agentKey = 'leak', state = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const active = state === 'thinking' || state === 'working' || state === 'waiting' || state === 'done'
  return `<span class="ot-mascot ot-mascot-${key}${active ? ' thinking' : ''}" data-state="${state}" aria-hidden="true">${agentMascotSVG(key, state, size)}</span>`
}

let heroMountedKey = ''
let heroMountedState = ''

function stopHeroMascot() {
  heroMountedKey = ''
  heroMountedState = ''
}

/* Live hero mascot. The normal chat shows Leak; the /carcosa chat shows Muza. */
function mountHeroMascot() {
  const host = document.querySelector('#ot-hero-mascot')
  if (!host) {
    stopHeroMascot()
    return
  }
  const key = state.urgentActive ? 'muza' : 'leak'
  const avatarState = state.chatBusy ? 'working' : 'idle'
  if (heroMountedKey === key && heroMountedState === avatarState && host.firstChild) return
  heroMountedKey = key
  heroMountedState = avatarState
  host.innerHTML = agentMascotSVG(key, avatarState, 108)
}

/* Panel header of the public chat: Leak in the normal chat, Muza in the second chat. */
function agentHeaderHTML(agentKey, agentState = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const agent = AGENTS[key]
  const sub = key === 'muza' ? t('muzaSub') : t('panelSub')
  return `<span class="ot-agent-mark" data-agent="${key}">${mascotSVG(24, key, agentState)}</span>
    <div class="overthinker-title-wrap">
      <h3>${agent.name}</h3>
      <p>${esc(sub)}</p>
    </div>`
}

function paintAgentHeader() {
  const wrap = document.querySelector('#ot-agent')
  if (!wrap) return
  const key = state.urgentActive ? 'muza' : 'leak'
  const agentState = state.chatBusy ? 'working' : state.urgentActive ? 'waiting' : 'idle'
  wrap.dataset.agent = key
  wrap.dataset.state = agentState
  wrap.innerHTML = agentHeaderHTML(key, agentState)
}

/* What the active agent is doing now: working, waiting for Mikael, or idle. */
function agentPresenceInfo() {
  const key = state.urgentActive ? 'muza' : 'leak'
  if (state.chatBusy) {
    return { key, state: 'working', label: t(key === 'muza' ? 'taskMuza' : 'taskLeak'), visible: true }
  }
  const last = state.chatMessages[state.chatMessages.length - 1]
  if (state.urgentActive && !last?.fromMikael) {
    return { key, state: 'waiting', label: t('waitMuza'), visible: true }
  }
  return { key, state: 'idle', label: t('heroStatusIdle'), visible: false }
}

/* Floating companion card: stays on screen while an agent works, then celebrates. */
let companionKey = ''
let companionState = ''
let agentDoneKey = ''
let agentDoneTimer = null

function markAgentDone(key) {
  agentDoneKey = key
  if (agentDoneTimer) clearTimeout(agentDoneTimer)
  agentDoneTimer = setTimeout(() => {
    agentDoneKey = ''
    agentDoneTimer = null
    syncAgentPresence()
  }, 2400)
}

function showCompanion(info) {
  const root = document.querySelector('#ot-companion')
  if (!root) return
  const mode = info.state === 'done' ? 'done' : info.state
  const changed = root.hidden || root.dataset.agent !== info.key || root.dataset.mode !== mode
  root.hidden = false
  root.dataset.agent = info.key
  root.dataset.mode = mode
  const nameNode = root.querySelector('#ot-companion-name')
  const labelNode = root.querySelector('#ot-companion-state')
  if (nameNode) nameNode.textContent = AGENTS[info.key].name
  if (labelNode) labelNode.textContent = info.label
  if (changed) {
    root.classList.remove('entering')
    void root.offsetWidth
    root.classList.add('entering')
  }
  const host = root.querySelector('#ot-companion-avatar')
  if (!host) return
  if (companionKey === info.key && companionState === info.state && host.firstChild) return
  companionKey = info.key
  companionState = info.state
  host.innerHTML = mascotSVG(58, info.key, info.state)
}

function hideCompanion() {
  const root = document.querySelector('#ot-companion')
  if (root) {
    root.hidden = true
    delete root.dataset.mode
  }
  companionKey = ''
  companionState = ''
}

function stopCompanion() {
  if (agentDoneTimer) {
    clearTimeout(agentDoneTimer)
    agentDoneTimer = null
  }
  agentDoneKey = ''
  hideCompanion()
}

function syncAgentPresence() {
  const info = agentPresenceInfo()
  const tile = document.querySelector('.overthinker-hero-mascot')
  if (tile) {
    tile.dataset.agent = info.key
    tile.classList.toggle('is-busy', state.chatBusy)
    tile.classList.toggle('is-waiting', info.state === 'waiting')
    if (state.chatBusy) tile.classList.remove('playing')
    const status = tile.querySelector('#ot-hero-status-text')
    if (status) status.textContent = info.label
  }
  if (info.visible) {
    if (agentDoneTimer) {
      clearTimeout(agentDoneTimer)
      agentDoneTimer = null
    }
    agentDoneKey = ''
    showCompanion(info)
    return
  }
  if (agentDoneKey === info.key) {
    showCompanion({ ...info, state: 'done', label: t('taskDone') })
    return
  }
  const root = document.querySelector('#ot-companion')
  if (companionKey || (root && !root.hidden)) hideCompanion()
}

/* Random tricks the ship does on its own while the page stays open. */
const MASCOT_ACTS = [
  { name: 'roll', ms: 900 },
  { name: 'dash', ms: 700 },
  { name: 'hop', ms: 800 },
  { name: 'shake', ms: 550 },
  { name: 'zoom', ms: 900 },
  { name: 'flip', ms: 900 },
  { name: 'blink', ms: 700 },
  { name: 'boost', ms: 900 },
  { name: 'flee', ms: 1100 },
  { name: 'enemy', ms: 900 },
]
let mascotPlayTimer = null
let mascotLastAct = -1

function mascotActOnce() {
  if (document.hidden) return
  const tile = document.querySelector('.overthinker-hero-mascot')
  if (!tile || state.chatBusy || tile.classList.contains('is-waiting') || tile.classList.contains('playing')) return
  let pick = Math.floor(Math.random() * MASCOT_ACTS.length)
  if (pick === mascotLastAct) pick = (pick + 1) % MASCOT_ACTS.length
  mascotLastAct = pick
  const act = MASCOT_ACTS[pick]
  tile.classList.add('playing', `play-${act.name}`)
  setTimeout(() => tile.classList.remove('playing', `play-${act.name}`), act.ms)
}

function startMascotPlay() {
  if (mascotPlayTimer) return
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reduce && reduce.matches) return
  const loop = () => {
    mascotActOnce()
    mascotPlayTimer = setTimeout(loop, 2400 + Math.random() * 3600)
  }
  mascotPlayTimer = setTimeout(loop, 1800)
}

function loadChatMessages() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(chatStoreKey()) || '[]')
    if (!Array.isArray(raw)) return [initialMessage()]
    const list = raw.filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
    return list.length ? list.slice(-30) : [initialMessage()]
  } catch {
    return [initialMessage()]
  }
}

function saveChatMessages() {
  try {
    sessionStorage.setItem(chatStoreKey(), JSON.stringify(state.chatMessages.slice(-30)))
  } catch {
    // Storage can be full or blocked; the chat still works in memory.
  }
}

function makeConversationId() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `ot-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function loadConversationId() {
  try {
    let id = sessionStorage.getItem(convoStoreKey()) || ''
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(id)) {
      id = makeConversationId()
      sessionStorage.setItem(convoStoreKey(), id)
    }
    return id
  } catch {
    // Storage can be blocked; keep the id in memory so the urgent chat still works.
    if (!fallbackConvoId) fallbackConvoId = makeConversationId()
    return fallbackConvoId
  }
}

function newConversationId() {
  fallbackConvoId = ''
  try {
    sessionStorage.removeItem(convoStoreKey())
  } catch {
    // Storage can be blocked; the server falls back to title matching.
  }
  return loadConversationId()
}

/* Short code of the urgent chat, saved per language for this session. */
function loadUrgentToken() {
  try {
    return sessionStorage.getItem(urgentTokenStoreKey()) || ''
  } catch {
    return fallbackUrgentTokens[lang] || ''
  }
}

function saveUrgentToken(token) {
  const value = String(token || '').trim()
  if (!value) {
    clearUrgentToken()
    return
  }
  fallbackUrgentTokens[lang] = value
  try {
    sessionStorage.setItem(urgentTokenStoreKey(), value)
  } catch {
    // Storage can be blocked; the token stays in memory.
  }
}

function clearUrgentToken() {
  delete fallbackUrgentTokens[lang]
  try {
    sessionStorage.removeItem(urgentTokenStoreKey())
  } catch {
    // Storage can be blocked.
  }
}

function loadAiMessages() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(AI_STORE) || '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
      .slice(-30)
  } catch {
    return []
  }
}

function saveAiMessages() {
  try {
    sessionStorage.setItem(AI_STORE, JSON.stringify(state.aiMessages.slice(-30)))
  } catch {
    // Storage can be full or blocked; the chat still works in memory.
  }
}

const state = {
  user: null,
  token: '',
  ready: false,
  view: 'painel',
  health: null,
  notice: '',
  adminUsers: null,
  adminKeys: null,
  adminError: '',
  activities: [],
  selected: '',
  notes: [],
  noteSelected: '',
  attachments: [],
  aiMessages: loadAiMessages(),
  aiBusy: false,
  aiOpen: false,
  detailDirty: false,
  noteDirty: false,
  onLogin: false,
  chatMessages: loadChatMessages(),
  chatBusy: false,
  chatError: '',
  chatTyping: null,
  chatEnabled: true,
  chatPausedMessage: '',
  chatPauseReason: '',
  urgentActive: false,
  urgentSeen: 0,
  urgThreads: [],
  urgSelected: '',
  urgThread: null,
  urgMessages: [],
  urgMsgSig: '',
  urgError: '',
}

function esc(value) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return String(value).replace(/[&<>"']/g, (c) => map[c])
}

function displayName(user) {
  if (!user) return ''
  if (user.name) return user.name
  return user.email.split('@')[0]
}

function isAdmin() {
  return Boolean(state.user && state.user.email.toLowerCase() === ADMIN_EMAIL)
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function dateLabel() {
  return FMT_TODAY.format(new Date())
}

function viewFromHash() {
  const name = location.hash.replace(/^#\/?/, '').split('?')[0]
  if (!VIEWS[name]) return 'painel'
  if (name === 'admin' && !isAdmin()) return 'painel'
  return name
}


function apiBase() {
  return `${location.origin}/api/v1`
}

function friendlyError(message) {
  const text = String(message || '').toLowerCase()
  if (text.includes('invalid email or password') || text.includes('invalid credentials')) {
    return 'E-mail ou senha inválidos.'
  }
  if (text.includes('already exists') || text.includes('user already')) {
    return 'Este e-mail já tem uma conta.'
  }
  if (text.includes('password') && text.includes('least')) {
    return 'A senha é muito curta.'
  }
  if (text.includes('invalid email')) {
    return 'Informe um e-mail válido.'
  }
  if (text.includes('email not verified')) {
    return 'Confirme seu e-mail antes de entrar.'
  }
  return message || 'Não foi possível concluir. Tente de novo.'
}

async function sessionToken() {
  // The Neon Auth token lasts 15 minutes, so ask for a fresh one each time.
  try {
    const session = await authClient.getSession({ fetchOptions: { cache: 'no-store' } })
    const token = session?.data?.session?.token || session?.data?.token || ''
    if (token) {
      state.token = token
      return token
    }
  } catch {
    // Fall back to the last known token.
  }
  return state.token || ''
}

function onLoginRoute() {
  return /^#\/(entrar|login|admin|urgente)\b/.test(location.hash)
}

function onUrgentRoute() {
  return /^#\/urgente\b/.test(location.hash)
}

const app = document.querySelector('#app')

function render() {
  stopTyping()
  stopUrgentPolling()
  stopUrgentAdminPolling()
  stopHeroMascot()
  stopCompanion()
  if (!state.ready) {
    app.innerHTML = `<div class="boot"><span class="spinner"></span></div>`
    return
  }
  if (!state.user) {
    state.onLogin = onLoginRoute()
    if (state.health && state.health.adminExists === false) {
      document.documentElement.lang = 'pt-BR'
      document.title = 'Configuração inicial — Leak'
      app.innerHTML = setupHTML()
      bindSetup()
      return
    }
    if (state.onLogin) {
      document.documentElement.lang = 'pt-BR'
      document.title = 'Acesso admin — Leak'
      app.innerHTML = loginHTML()
      bindLogin()
      return
    }
    setPublicMeta()
    app.innerHTML = chatPageHTML()
    bindChatPage()
  } else if (onUrgentRoute() && isAdmin()) {
    document.documentElement.lang = 'pt-BR'
    document.title = 'Chat urgente — Muza'
    app.innerHTML = urgentPageHTML()
    bindUrgentPage()
  } else {
    document.documentElement.lang = 'pt-BR'
    document.title = `${VIEWS[state.view] || 'Painel'} — Leak`
    app.innerHTML = shellHTML()
    bindShell()
  }
}

/* Redraw only the content area, so the mascot chat keeps its state. */
function renderView() {
  const title = document.querySelector('#view-title')
  if (title) title.textContent = VIEWS[state.view] || 'Painel'
  document.querySelectorAll('.nav-item').forEach((button) => {
    const active = button.dataset.view === state.view
    button.classList.toggle('active', active)
    if (active) button.setAttribute('aria-current', 'page')
    else button.removeAttribute('aria-current')
  })
  const section = document.querySelector('.view')
  if (section) section.innerHTML = viewHTML()
  document.title = `${VIEWS[state.view] || 'Painel'} — Leak`
  bindView()
}

function bindView() {
  if (state.view === 'painel') bindDashboard()
  if (state.view === 'atividades') bindAtividades()
  if (state.view === 'notas') bindNotas()
  if (state.view === 'admin' && isAdmin()) bindAdmin()
}

function goView(view) {
  if (!VIEWS[view]) return
  if (view === 'admin' && !isAdmin()) return
  if (state.view !== view) {
    state.view = view
    renderView()
  }
  const target = `#/${view}`
  if (location.hash !== target) location.hash = target
  const nav = document.querySelector(`.nav-item[data-view="${view}"]`)
  if (nav) nav.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/* ---------- Boot ---------- */

async function init() {
  render()
  state.health = await health()
  state.onLogin = onLoginRoute()

  if (authConfigured) {
    try {
      const session = await authClient.getSession({ fetchOptions: { cache: 'no-store' } })
      const user = session?.data?.user
      if (user) {
        state.user = { email: user.email, name: user.name }
        state.token = session?.data?.session?.token || ''
      }
    } catch (error) {
      console.error('Falha ao ler a sessão do Neon.', error)
    }
  }

  if (!state.user) await loadChatStatus()

  if (state.user) state.view = viewFromHash()
  state.ready = true
  render()
}

/** Reads the public chat lock. A failed read keeps the chat open. */
async function loadChatStatus() {
  try {
    const data = await callApi(`/api/chat-status?lang=${lang}`, '')
    const enabled = data.enabled !== false
    const message = data.message || ''
    const changed = enabled !== state.chatEnabled || message !== state.chatPausedMessage
    state.chatEnabled = enabled
    state.chatPausedMessage = message
    state.chatPauseReason = data.reason || ''
    return changed
  } catch {
    return false
  }
}

/* Title, description and html lang follow the language of the public page. */
function setPublicMeta() {
  document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR'
  document.title = t('title')
  const meta = (selector, value) => {
    const node = document.querySelector(selector)
    if (node) node.setAttribute('content', value)
  }
  meta('meta[name="description"]', t('description'))
  meta('meta[property="og:locale"]', (I18N[lang] || I18N.pt).locale)
  meta('meta[property="og:title"]', t('title'))
  meta('meta[property="og:description"]', t('ogDescription'))
}

/* ---------- Setup (one-time admin) ---------- */

function envCheckHTML() {
  const env = state.health?.env
  if (!env) return ''
  const items = [
    ['ADMIN_SETUP_CODE', env.ADMIN_SETUP_CODE],
    ['DATABASE_URL', env.DATABASE_URL],
    ['NEON_AUTH_URL', env.NEON_AUTH_URL],
  ]
  const missing = items.filter(([, ok]) => !ok).map(([name]) => name)
  const rows = items
    .map(([name, ok]) => `<li><span>${esc(name)}</span><b class="${ok ? 'ok' : 'bad'}">${ok ? 'ok' : 'faltando'}</b></li>`)
    .join('')
  return `
      <div class="env-check">
        <p class="env-check-title">O servidor vê estas variáveis:</p>
        <ul>${rows}</ul>
        ${missing.length ? `<p class="hint">Falta ${missing.map(esc).join(', ')}. Adicione no Vercel e faça um novo deploy.</p>` : '<p class="hint">Tudo presente. Se o erro continuar, o deploy em uso é antigo.</p>'}
        <p class="hint env-build">Página: <code>${esc(typeof __BUILD__ === 'string' ? __BUILD__ : 'local')}</code> · Servidor: <code>${esc(state.health?.deploy?.commit || 'n/d')}</code></p>
      </div>`
}

function setupHTML() {
  return `
  <div class="login-screen">
    <div class="aurora" aria-hidden="true">
      <span class="aurora-blob a"></span>
      <span class="aurora-blob b"></span>
      <span class="aurora-blob c"></span>
    </div>
    <form class="login-card" id="setup-form" novalidate>
      <div class="brand">
        <span class="brand-mark">${mascotSVG(24)}</span>
        <span class="brand-text"><strong>Leak</strong><small>Configuração inicial</small></span>
      </div>
      <div class="login-head">
        <h1>Criar conta admin</h1>
        <p class="muted">Apenas uma vez. Depois, só você cria novos acessos pelo painel.</p>
      </div>
      <p class="setup-email">${esc(ADMIN_EMAIL)}</p>
      <label class="field">Código de configuração
        <input id="setup-code" type="password" placeholder="ADMIN_SETUP_CODE" autocomplete="off" />
      </label>
      <label class="field">Nome
        <input id="setup-name" type="text" value="Mikael Matos" autocomplete="name" />
      </label>
      <label class="field">Senha do admin
        <input id="setup-password" type="password" placeholder="Mínimo de 8 caracteres" autocomplete="new-password" />
      </label>
      <p class="form-error" id="setup-error" role="alert" hidden></p>
      <button class="btn primary block" type="submit" id="setup-submit">
        <span>Criar conta admin</span>${icon('arrow')}
      </button>
      ${envCheckHTML()}
      <p class="hint">Precisa do valor de ADMIN_SETUP_CODE no Vercel. Ele não fica no código.</p>
    </form>
  </div>`
}

function bindSetup() {
  const form = document.querySelector('#setup-form')
  const error = document.querySelector('#setup-error')

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const code = form.querySelector('#setup-code').value.trim()
    const name = form.querySelector('#setup-name').value.trim()
    const password = form.querySelector('#setup-password').value
    const button = form.querySelector('#setup-submit')

    if (password.length < 8) {
      showError(error, 'A senha precisa de pelo menos 8 caracteres.')
      return
    }

    button.disabled = true
    button.querySelector('span').textContent = 'Criando...'
    error.hidden = true

    try {
      await callApi('/api/setup', '', {
        method: 'POST',
        body: JSON.stringify({ code, password, name }),
      })
      state.health = { ...(state.health || {}), adminExists: true }
      state.notice = 'Conta admin criada. Entre com seu e-mail e a senha.'
      render()
    } catch (err) {
      showError(error, err.message)
      button.disabled = false
      button.querySelector('span').textContent = 'Criar conta admin'
    }
  })
}

/* ---------- Login ---------- */

function loginHTML() {
  return `
  <div class="login-screen">
    <div class="aurora" aria-hidden="true">
      <span class="aurora-blob a"></span>
      <span class="aurora-blob b"></span>
      <span class="aurora-blob c"></span>
    </div>
    <form class="login-card" id="login-form" novalidate>
      <div class="brand">
        <span class="brand-mark">${mascotSVG(24)}</span>
        <span class="brand-text"><strong>Leak</strong><small>Meu agente pessoal e social</small></span>
      </div>
      <div class="login-head">
        <h1>Acesso administrativo</h1>
        <p class="muted">Área do Mikael: painel, atividades, anotações e chaves de API.</p>
      </div>
      ${state.notice ? `<p class="form-success">${esc(state.notice)}</p>` : ''}
      ${!authConfigured ? '<p class="form-error">Banco Neon não configurado: falta a variável VITE_NEON_AUTH_URL no deploy.</p>' : ''}
      <label class="field">E-mail
        <input id="email" type="email" placeholder="voce@nb.com" autocomplete="email" />
      </label>
      <label class="field">Senha
        <input id="password" type="password" placeholder="Sua senha" autocomplete="current-password" />
      </label>
      <p class="form-error" id="login-error" role="alert" hidden></p>
      <button class="btn primary block" type="submit" id="login-submit" ${!authConfigured ? 'disabled' : ''}>
        <span>Entrar</span>${icon('arrow')}
      </button>
      <p class="hint">Novos acessos são criados pelo administrador dentro do painel.</p>
      <a class="back-to-chat" href="#/">← Voltar para o Leak</a>
    </form>
  </div>`
}

function bindLogin() {
  const form = document.querySelector('#login-form')
  const error = document.querySelector('#login-error')

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const email = form.querySelector('#email').value.trim()
    const password = form.querySelector('#password').value
    const button = form.querySelector('#login-submit')

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError(error, 'Informe um e-mail válido.')
      return
    }
    if (password.length < 8) {
      showError(error, 'A senha precisa de pelo menos 8 caracteres.')
      return
    }

    error.hidden = true
    button.disabled = true
    button.classList.add('loading')
    button.querySelector('span').textContent = 'Entrando...'

    try {
      const result = await authClient.signIn.email({ email, password })
      if (result?.error) throw new Error(result.error.message)

      // The sign-in answer already brings the user and the token.
      // getSession() can still return the old empty cache right after the login.
      const data = result?.data || {}
      let user = data.user || null
      let token = data.token || data.session?.token || ''

      if (!user) {
        await new Promise((resolve) => setTimeout(resolve, 400))
        const session = await authClient.getSession({ fetchOptions: { cache: 'no-store' } })
        user = session?.data?.user || null
        token = session?.data?.session?.token || session?.data?.token || token
      }
      if (!user) throw new Error('Sessão não encontrada após o login.')

      state.user = { email: user.email, name: user.name }
      state.token = token || ''
      state.view = viewFromHash()
      state.notice = ''
      const keepHash = onUrgentRoute() && isAdmin()
      if (!keepHash && location.hash !== `#/${state.view}`) history.replaceState(null, '', `#/${state.view}`)
      render()
    } catch (err) {
      showError(error, friendlyError(err.message))
      button.disabled = false
      button.classList.remove('loading')
      button.querySelector('span').textContent = 'Entrar'
    }
  })
}

function showError(node, message) {
  node.textContent = message
  node.hidden = false
}

/** Error block for API calls. Shows the server diagnostic, when it sends one. */
function apiErrorHTML(error) {
  const diag = error?.diag && isAdmin() ? `<small class="diag">${esc(JSON.stringify(error.diag))}</small>` : ''
  return `<p class="form-error">${esc(error?.message || 'Falha na API.')}${diag}</p>`
}

/* Modal confirm dialog in the app theme, instead of the browser confirm(). */
function confirmDialog(message, confirmLabel = 'Apagar') {
  return new Promise((resolve) => {
    const wrap = document.createElement('div')
    wrap.className = 'modal-backdrop'
    wrap.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-text">
      <p id="modal-text">${esc(message)}</p>
      <div class="modal-actions">
        <button type="button" class="btn ghost" data-modal="cancel">Cancelar</button>
        <button type="button" class="btn primary" data-modal="ok">${esc(confirmLabel)}</button>
      </div>
    </div>`
    const previous = document.activeElement
    const close = (value) => {
      document.removeEventListener('keydown', onKey, true)
      wrap.remove()
      if (previous && typeof previous.focus === 'function') previous.focus()
      resolve(value === true)
    }
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        close(false)
      }
    }
    wrap.addEventListener('click', (event) => {
      if (event.target === wrap) {
        close(false)
        return
      }
      const button = event.target.closest('[data-modal]')
      if (button) close(button.dataset.modal === 'ok')
    })
    document.addEventListener('keydown', onKey, true)
    document.body.append(wrap)
    const ok = wrap.querySelector('[data-modal="ok"]')
    if (ok) ok.focus()
  })
}

/* ---------- Shell ---------- */

function shellHTML() {
  const name = esc(displayName(state.user))
  const email = esc(state.user.email)
  return `
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark">${mascotSVG(24)}</span>
        <span class="brand-text"><strong>Leak</strong><small>Painel do Mikael</small></span>
      </div>
      <nav class="nav">
        ${Object.entries(VIEWS)
          .filter(([key]) => key !== 'admin' || isAdmin())
          .map(
            ([key, label]) =>
              `<button type="button" class="nav-item${state.view === key ? ' active' : ''}" data-view="${key}"${state.view === key ? ' aria-current="page"' : ''}>
                 ${icon(key)}
                 <span>${label}</span>
               </button>`
          )
          .join('')}
        ${isAdmin()
          ? `<a class="nav-item nav-link" href="#/urgente" target="_blank" rel="noopener noreferrer" title="Abrir o chat urgente em uma nova aba">${icon('chat')}<span>Urgente</span><span class="nav-ext" aria-hidden="true">↗</span></a>`
          : ''}
      </nav>
      <div class="sidebar-foot">
        <div class="user-chip">
          <span class="avatar">${esc((name[0] || 'U').toUpperCase())}</span>
          <span class="user-meta"><strong>${name}</strong><small>${email}</small></span>
        </div>
        <button class="btn ghost block" id="logout">${icon('logout')}<span>Sair</span></button>
      </div>
    </aside>
    <main class="content">
      <header class="topbar">
        <div class="topbar-title">
          <p class="eyebrow">${esc(dateLabel())}</p>
          <h1 id="view-title">${VIEWS[state.view] || 'Painel'}</h1>
        </div>
        <span class="status ${state.health?.ok ? 'ok' : 'off'}">
          <span class="status-dot"></span>
          ${state.health?.ok ? 'API online' : 'API offline'}
        </span>
      </header>
      <section class="view">${viewHTML()}</section>
    </main>
    ${isAdmin() ? mascotHTML() : ''}
  </div>`
}

function viewHTML() {
  if (state.view === 'atividades') return atividadesHTML()
  if (state.view === 'notas') return notasHTML()
  if (state.view === 'integracoes') return integracoesHTML()
  if (state.view === 'admin' && isAdmin()) return adminHTML()
  return painelHTML()
}

function bindShell() {
  document.querySelector('#logout').addEventListener('click', async () => {
    try {
      if (authClient) await authClient.signOut()
    } catch (error) {
      console.error('Falha ao sair.', error)
    }
    state.user = null
    state.token = ''
    state.view = 'painel'
    state.aiOpen = false
    if (location.hash) history.replaceState(null, '', location.pathname)
    render()
  })

  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => goView(button.dataset.view))
  })

  const viewSection = document.querySelector('.view')
  if (viewSection) {
    viewSection.addEventListener('click', (event) => {
      const go = event.target.closest('[data-goto]')
      if (go) goView(go.dataset.goto)
    })
  }

  bindView()
  bindAssistant()
}

/* ---------- Views ---------- */

const STATUS_LABEL = { aberta: 'Aberta', andamento: 'Em andamento', feita: 'Concluída' }

function statCard(label, value, tone) {
  return `<div class="stat ${tone || ''}">
    <span class="stat-label">${esc(label)}</span>
    <strong class="stat-value">${esc(value)}</strong>
  </div>`
}

function barRow(label, value, max) {
  const width = max > 0 ? Math.round((value / max) * 100) : 0
  return `<div class="bar-row">
    <span class="bar-label">${esc(label)}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${width}%"></span></span>
    <span class="bar-count">${value}</span>
  </div>`
}

function dayKey(date) {
  const d = new Date(date)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function painelHTML() {
  if (!isAdmin()) {
    return `
  <section class="hero">
    <div class="hero-content">
      <p class="eyebrow">Visão geral</p>
      <h2>${greeting()}, ${esc(displayName(state.user))}</h2>
      <p class="muted">Seu espaço no Leak.</p>
    </div>
    <div class="hero-glow" aria-hidden="true"></div>
  </section>
  <div class="panel">
    <h2>Bem-vindo ao hub</h2>
    <p class="muted">As atividades e o assistente de IA são do administrador. Peça a ele uma chave de API para ligar outros apps.</p>
  </div>`
  }

  return `
  <section class="hero">
    <div class="hero-content">
      <p class="eyebrow">Visão geral</p>
      <h2>${greeting()}, ${esc(displayName(state.user))}</h2>
      <p class="muted">${esc(dateLabel())} · o que está aberto, o que vence e o que já foi feito.</p>
    </div>
    <div class="hero-glow" aria-hidden="true"></div>
  </section>

  <div class="stat-grid" id="dash-stats">
    ${statCard('Abertas', '–')}${statCard('Em andamento', '–')}${statCard('Concluídas', '–')}${statCard('Atrasadas', '–')}
  </div>
  <p class="hint" id="dash-limit" hidden>O resumo usa as 100 atividades mais recentes que a API devolve.</p>

  <div class="dash-grid">
    <div class="panel">
      <div class="panel-head"><div><h2>Últimos 7 dias</h2><p class="muted">Atividades criadas por dia.</p></div></div>
      <div class="bars" id="dash-week"><p class="hint">Carregando...</p></div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h2>Prioridade</h2><p class="muted">O que ainda não foi concluído.</p></div></div>
      <div class="bars" id="dash-priority"><p class="hint">Carregando...</p></div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h2>Origem</h2><p class="muted">De onde cada atividade veio.</p></div></div>
      <div class="bars" id="dash-source"><p class="hint">Carregando...</p></div>
    </div>
    <div class="panel">
      <div class="panel-head"><div><h2>Recentes</h2><p class="muted">As últimas do hub.</p></div><button class="btn ghost sm" data-goto="atividades">Ver todas</button></div>
      <div id="dash-recent"><p class="hint">Carregando...</p></div>
    </div>
  </div>
  <p class="hint ai-mascot-hint">O assistente Groq agora é o mascote no canto da tela. Ele lê atividades e anotações, e cria as duas quando você pedir.</p>`
}

async function loadDashboard() {
  const token = await sessionToken()
  try {
    const data = await callApi('/api/activities', token)
    state.activities = data.activities || []
    renderDashboard()
  } catch (err) {
    const stats = document.querySelector('#dash-stats')
    if (stats) stats.innerHTML = apiErrorHTML(err)
    const recent = document.querySelector('#dash-recent')
    if (recent) recent.innerHTML = ''
  }
}

function renderDashboard() {
  const activities = state.activities || []
  const limitNote = document.querySelector('#dash-limit')
  if (limitNote) limitNote.hidden = activities.length < 100
  const open = activities.filter((item) => item.status !== 'feita')
  const now = Date.now()
  const late = open.filter((item) => item.due_at && new Date(item.due_at).getTime() < now)

  const stats = document.querySelector('#dash-stats')
  if (stats) {
    stats.innerHTML = [
      statCard('Abertas', String(activities.filter((item) => item.status === 'aberta').length)),
      statCard('Em andamento', String(activities.filter((item) => item.status === 'andamento').length)),
      statCard('Concluídas', String(activities.filter((item) => item.status === 'feita').length)),
      statCard('Atrasadas', String(late.length), late.length ? 'alert' : ''),
    ].join('')
  }

  const week = document.querySelector('#dash-week')
  if (week) {
    const days = []
    for (let index = 6; index >= 0; index -= 1) {
      const date = new Date()
      date.setDate(date.getDate() - index)
      days.push({ label: FMT_WEEK.format(date), key: dayKey(date) })
    }
    const counts = days.map((day) => activities.filter((item) => dayKey(item.created_at) === day.key).length)
    const max = Math.max(...counts, 1)
    week.innerHTML = days.map((day, index) => barRow(day.label, counts[index], max)).join('')
  }

  const priority = document.querySelector('#dash-priority')
  if (priority) {
    const rows = ['alta', 'media', 'baixa'].map((level) => ({
      level,
      total: open.filter((item) => item.priority === level).length,
    }))
    const max = Math.max(...rows.map((row) => row.total), 1)
    priority.innerHTML = rows.map((row) => barRow(row.level, row.total, max)).join('')
  }

  const source = document.querySelector('#dash-source')
  if (source) {
    const totals = new Map()
    for (const item of open) totals.set(item.source, (totals.get(item.source) || 0) + 1)
    const rows = [...totals.entries()].sort((a, b) => b[1] - a[1])
    const max = Math.max(...rows.map((row) => row[1]), 1)
    source.innerHTML = rows.length
      ? rows.map(([name, total]) => barRow(name, total, max)).join('')
      : '<p class="hint">Nada em aberto.</p>'
  }

  const recent = document.querySelector('#dash-recent')
  if (recent) {
    recent.innerHTML = activities.length
      ? `<ul class="admin-items">${activities.slice(0, 6).map(activityItemHTML).join('')}</ul>`
      : '<p class="hint">Nenhuma atividade ainda.</p>'
  }
}

/* Small Markdown reader for the assistant answers: bold, italic, code, links and lists. */
function inlineMD(text) {
  const codes = []
  let out = String(text).replace(/`([^`\n]+)`/g, (_, code) => {
    codes.push(`<code>${code}</code>`)
    return `\u0000${codes.length - 1}\u0000`
  })
  out = out.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>')
  out = out.replace(/(^|[\s(])_([^_\n]+)_/g, '$1<em>$2</em>')
  return out.replace(/\u0000(\d+)\u0000/g, (_, index) => codes[Number(index)] || '')
}

function mdHTML(source) {
  const lines = esc(String(source || '')).replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  const para = []
  let list = null
  let code = null

  const flushPara = () => {
    if (!para.length) return
    blocks.push(`<p>${inlineMD(para.join(' '))}</p>`)
    para.length = 0
  }
  const flushList = () => {
    if (!list) return
    blocks.push(`<${list.tag}>${list.items.map((item) => `<li>${inlineMD(item)}</li>`).join('')}</${list.tag}>`)
    list = null
  }

  for (const line of lines) {
    const fence = /^\s*```/.test(line)

    if (code) {
      if (fence) {
        blocks.push(`<pre><code>${code.join('\n')}</code></pre>`)
        code = null
      } else {
        code.push(line)
      }
      continue
    }

    if (fence) {
      flushPara()
      flushList()
      code = []
      continue
    }

    if (!line.trim()) {
      flushPara()
      flushList()
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/)
    if (heading) {
      flushPara()
      flushList()
      const level = Math.min(6, heading[1].length + 2)
      blocks.push(`<h${level}>${inlineMD(heading[2])}</h${level}>`)
      continue
    }

    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      flushPara()
      flushList()
      blocks.push('<hr>')
      continue
    }

    const bullet = line.match(/^\s*[-*+]\s+(.*)$/)
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/)
    if (bullet || numbered) {
      const tag = bullet ? 'ul' : 'ol'
      if (list && list.tag !== tag) flushList()
      flushPara()
      if (!list) list = { tag, items: [] }
      list.items.push((bullet || numbered)[1])
      continue
    }

    const quote = line.match(/^\s*>\s?(.*)$/)
    if (quote) {
      flushPara()
      flushList()
      blocks.push(`<blockquote>${inlineMD(quote[1])}</blockquote>`)
      continue
    }

    flushList()
    para.push(line.trim())
  }

  if (code) blocks.push(`<pre><code>${code.join('\n')}</code></pre>`)
  flushPara()
  flushList()
  return blocks.join('')
}

function paintAiLog() {
  const log = document.querySelector('#ai-log')
  if (!log) return
  log.innerHTML = `${aiLogHTML()}${state.aiBusy ? '<div class="ai-msg bot pending"><span class="spinner"></span></div>' : ''}`
  log.scrollTop = log.scrollHeight
}

function aiLogHTML() {
  if (!state.aiMessages.length) {
    return '<p class="hint">Pergunte sobre atividades e anotações, ou peça para criar alguma. A IA usa só os dados do hub.</p>'
  }
  return state.aiMessages
    .map((message) =>
      message.role === 'user'
        ? `<div class="ai-msg me">${esc(message.content).replace(/\n/g, '<br>')}</div>`
        : `<div class="ai-msg bot">${mdHTML(message.content)}</div>`,
    )
    .join('')
}

async function sendAi(question) {
  const text = String(question || '').trim()
  if (!text || state.aiBusy) return

  const log = document.querySelector('#ai-log')
  const input = document.querySelector('#ai-input')
  const button = document.querySelector('#ai-send')

  state.aiMessages.push({ role: 'user', content: text })
  saveAiMessages()
  if (input) input.value = ''
  state.aiBusy = true
  if (button) button.disabled = true
  const busyMascot = document.querySelector('#mascot-btn')
  if (busyMascot) busyMascot.classList.add('busy')
  paintAiLog()

  try {
    const token = await sessionToken()
    const data = await callApi('/api/ai', token, {
      method: 'POST',
      body: JSON.stringify({ messages: state.aiMessages.slice(-10) }),
    })
    state.aiMessages.push({ role: 'assistant', content: data.reply })
    saveAiMessages()
    if (Array.isArray(data.created) && data.created.length) await refreshAfterAi(token)
  } catch (err) {
    state.aiMessages.push({ role: 'assistant', content: `Não consegui falar com a Groq. ${err.message}` })
    saveAiMessages()
  } finally {
    state.aiBusy = false
    paintAiLog()
    const liveButton = document.querySelector('#ai-send')
    if (liveButton) liveButton.disabled = false
    const liveMascot = document.querySelector('#mascot-btn')
    if (liveMascot) liveMascot.classList.remove('busy')
  }
}

/* Redraw the list of the current view after the assistant creates something. */
async function refreshAfterAi(token) {
  if (state.view === 'atividades') await loadActivities(token)
  else if (state.view === 'notas') await loadNotes(token)
  else if (state.view === 'painel') await loadDashboard()
}

/* ---------- Mascot assistant ---------- */

function lobsterSVG() {
  return `<svg class="mascot-svg" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M26 17C22 11 18 9 13 8"/>
    <path d="M38 17C42 11 46 9 51 8"/>
    <path class="claw claw-l" d="M19 28C12 28 7 24 6 18C11 16 17 18 20 22"/>
    <path class="claw claw-l" d="M12 22C12 16 16 12 21 12C22 16 20 20 17 23"/>
    <path class="claw claw-r" d="M45 28C52 28 57 24 58 18C53 16 47 18 44 22"/>
    <path class="claw claw-r" d="M52 22C52 16 48 12 43 12C42 16 44 20 47 23"/>
    <path d="M24 25C24 20 40 20 40 25L42 40C42 46 37 50 32 50C27 50 22 46 22 40Z" fill="var(--paper)"/>
    <path d="M25 48L21 56L26 54L28 59L32 55L36 59L38 54L43 56L39 48" fill="var(--paper)"/>
    <path d="M22 33L15 36M22 39L16 43M42 33L49 36M42 39L48 43"/>
    <circle cx="28" cy="29" r="2.2" fill="currentColor" stroke="none"/>
    <circle cx="36" cy="29" r="2.2" fill="currentColor" stroke="none"/>
    <path d="M29 36Q32 39 35 36"/>
  </svg>`
}

function mascotHTML() {
  const chat = state.aiOpen
    ? `<section class="mascot-chat" id="ai-chat" aria-label="Assistente Groq">
        <header class="mascot-head">
          <span class="mascot-avatar">${lobsterSVG()}</span>
          <div class="mascot-title"><strong>Groq</strong><small>Lê atividades e anotações · cria quando você pedir</small></div>
          <button class="mascot-close" id="ai-close" type="button" aria-label="Fechar assistente">×</button>
        </header>
        <div class="ai-log" id="ai-log"></div>
        <div class="chips">
          <button class="chip" data-ask="Analise meu dia e diga o que fazer primeiro.">Analise meu dia</button>
          <button class="chip" data-ask="O que está atrasado e o que vence hoje?">Atrasadas e de hoje</button>
          <button class="chip" data-ask="Resuma o hub em 5 linhas, com atividades e anotações.">Resumo do hub</button>
          <button class="chip" data-fill="Crie uma atividade: ">Criar atividade</button>
          <button class="chip" data-fill="Crie uma anotação: ">Criar anotação</button>
        </div>
        <form class="ai-form" id="ai-form">
          <input id="ai-input" type="text" placeholder="Pergunte ou peça para criar..." autocomplete="off" />
          <button class="btn primary" type="submit" id="ai-send">Enviar</button>
        </form>
      </section>`
    : ''
  return `
  <div class="mascot-wrap${state.aiOpen ? ' open' : ''}" id="mascot">
    ${chat}
    <button class="mascot-btn${state.aiBusy ? ' busy' : ''}" id="mascot-btn" type="button" aria-label="${state.aiOpen ? 'Fechar assistente Groq' : 'Abrir assistente Groq'}" aria-expanded="${state.aiOpen}">
      ${lobsterSVG()}
    </button>
  </div>`
}

function refreshMascot() {
  const current = document.querySelector('#mascot')
  if (!current) return
  current.outerHTML = mascotHTML()
  bindAssistant()
}

function closeMascot(returnFocus) {
  if (!state.aiOpen) return
  state.aiOpen = false
  refreshMascot()
  if (returnFocus) {
    const toggle = document.querySelector('#mascot-btn')
    if (toggle) toggle.focus()
  }
}

function bindAssistant() {
  if (!isAdmin()) return
  const toggle = document.querySelector('#mascot-btn')
  if (toggle) {
    toggle.addEventListener('click', () => {
      state.aiOpen = !state.aiOpen
      refreshMascot()
      if (state.aiOpen) {
        const input = document.querySelector('#ai-input')
        if (input) input.focus()
      }
    })
  }
  const close = document.querySelector('#ai-close')
  if (close) close.addEventListener('click', () => closeMascot(true))
  if (!state.aiOpen) return

  const log = document.querySelector('#ai-log')
  if (log) {
    log.setAttribute('aria-live', 'polite')
    paintAiLog()
  }

  document.querySelectorAll('#mascot [data-ask]').forEach((chip) => {
    chip.addEventListener('click', () => sendAi(chip.dataset.ask))
  })

  document.querySelectorAll('#mascot [data-fill]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const input = document.querySelector('#ai-input')
      if (!input) return
      input.value = chip.dataset.fill
      input.focus()
    })
  })

  const form = document.querySelector('#ai-form')
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      sendAi(document.querySelector('#ai-input').value)
    })
  }

  const input = document.querySelector('#ai-input')
  if (input) input.focus()
}

function bindDashboard() {
  if (!isAdmin()) return

  const recent = document.querySelector('#dash-recent')
  if (recent) {
    recent.addEventListener('click', async (event) => {
      const toggle = event.target.closest('[data-toggle]')
      if (toggle) {
        toggle.disabled = true
        try {
          const token = await sessionToken()
          await callApi(`/api/activities?id=${encodeURIComponent(toggle.dataset.toggle)}`, token, {
            method: 'PATCH',
            body: JSON.stringify({ status: toggle.dataset.status }),
          })
          await loadDashboard()
        } catch (err) {
          toggle.disabled = false
          recent.insertAdjacentHTML('beforeend', apiErrorHTML(err))
        }
        return
      }

      const button = event.target.closest('[data-open]')
      if (!button) return
      state.selected = button.dataset.open
      state.view = 'atividades'
      render()
    })
  }

  loadDashboard()
}

function atividadesHTML() {
  if (!isAdmin()) {
    return '<div class="panel"><h2>Atividades</h2><p class="muted">Apenas o administrador vê as atividades do hub.</p></div>'
  }

  return `
  <div class="panel">
    <div class="panel-head">
      <div>
        <h2>Atividades do hub</h2>
        <p class="muted">O que o Meta Muse envia e o que você cria aparece nesta lista.</p>
      </div>
      <button class="btn ghost sm" id="ativ-reload">${icon('bolt')}<span>Atualizar</span></button>
    </div>
    <div id="ativ-list" class="admin-list"><p class="hint">Carregando...</p></div>
  </div>

  <div class="panel" id="ativ-detail" hidden></div>

  <div class="panel">
    <div class="panel-head">
      <div>
        <h2>Nova atividade</h2>
        <p class="muted">Uma por linha. A prioridade e o prazo valem para todas.</p>
      </div>
    </div>
    <form id="ativ-form" class="form-grid" novalidate>
      <label class="field">Atividades
        <textarea id="activities" rows="4" placeholder="Ex.: Revisar proposta do cliente&#10;Enviar relatório semanal"></textarea>
      </label>
      <div class="form-grid two">
        <label class="field">Prioridade
          <select id="ativ-priority">
            <option value="media">Média</option>
            <option value="alta">Alta</option>
            <option value="baixa">Baixa</option>
          </select>
        </label>
        <label class="field">Prazo (opcional)
          <input id="ativ-due" type="date" />
        </label>
      </div>
      <div class="actions">
        <button class="btn primary" type="submit" id="ativ-add">${icon('sparkle')}<span>Adicionar ao hub</span></button>
        <span class="hint">A mesma lista que o app externo lê pela API.</span>
      </div>
      <p class="form-error" id="ativ-error" role="alert" hidden></p>
    </form>
  </div>`
}

function formatSize(bytes) {
  const size = Number(bytes) || 0
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function activityItemHTML(activity) {
  const done = activity.status === 'feita'
  const stamp = FMT_SHORT.format(new Date(activity.created_at))
  const due = activity.due_at ? ` · prazo ${FMT_NUM.format(new Date(activity.due_at))}` : ''
  const files = activity.attachments ? ` · ${activity.attachments} anexo(s)` : ''

  return `<li class="${done ? 'done' : ''}">
    <button class="tick" data-toggle="${esc(activity.id)}" data-status="${done ? 'aberta' : 'feita'}" title="${done ? 'Reabrir' : 'Concluir'}" aria-label="${done ? 'Reabrir' : 'Concluir'}">${done ? '✓' : ''}</button>
    <button class="item-meta item-open" data-open="${esc(activity.id)}">
      <strong>${esc(activity.title)}</strong>
      <small>${esc(STATUS_LABEL[activity.status] || activity.status)} · ${esc(activity.source)} · ${esc(stamp)}${due}${files}</small>
    </button>
    <span class="badge ${activity.priority === 'alta' ? 'off' : 'neutral'}">${esc(activity.priority)}</span>
  </li>`
}

async function loadActivities(token) {
  const target = document.querySelector('#ativ-list')
  try {
    const data = await callApi('/api/activities', token || (await sessionToken()))
    state.activities = data.activities || []
    if (target) {
      target.innerHTML = state.activities.length
        ? `<ul class="admin-items">${state.activities.map(activityItemHTML).join('')}</ul>`
        : '<p class="hint">Nenhuma atividade ainda. O que o Meta Muse enviar vai aparecer aqui.</p>'
    }
    if (state.selected && !state.detailDirty) renderDetail()
  } catch (err) {
    if (target) target.innerHTML = apiErrorHTML(err)
  }
}

function detailHTML(activity) {
  const dueValue = activity.due_at ? new Date(activity.due_at).toISOString().slice(0, 10) : ''
  const created = FMT_FULL.format(new Date(activity.created_at))

  return `
  <div class="panel-head">
    <div>
      <h2>${esc(activity.title)}</h2>
      <p class="muted">Criada em ${esc(created)} · origem ${esc(activity.source)}</p>
    </div>
    <button class="btn ghost sm" id="detail-close">Fechar</button>
  </div>

  <div class="seg" role="group" aria-label="Status">
    ${['aberta', 'andamento', 'feita']
      .map(
        (status) =>
          `<button data-status="${status}" class="${activity.status === status ? 'active' : ''}">${STATUS_LABEL[status]}</button>`,
      )
      .join('')}
  </div>

  <label class="field">Título
    <input id="detail-title" type="text" value="${esc(activity.title)}" />
  </label>
  <label class="field">Descrição
    <textarea id="detail-desc" rows="3" placeholder="Detalhes, links, contexto...">${esc(activity.description || '')}</textarea>
  </label>
  <div class="form-grid two">
    <label class="field">Prioridade
      <select id="detail-priority">
        ${['alta', 'media', 'baixa']
          .map((level) => `<option value="${level}" ${activity.priority === level ? 'selected' : ''}>${level}</option>`)
          .join('')}
      </select>
    </label>
    <label class="field">Prazo
      <input id="detail-due" type="date" value="${dueValue}" />
    </label>
  </div>
  <div class="actions">
    <button class="btn primary" id="detail-save">Salvar mudanças</button>
    <button class="btn ghost" id="detail-delete">Apagar</button>
  </div>
  <p class="form-error" id="detail-error" role="alert" hidden></p>

  <div class="att-block">
    <div class="att-head">
      <h3>Anexos</h3>
      <span class="badge neutral">até 2 MB</span>
    </div>
    <ul class="att-list" id="att-list"><li class="hint">Carregando...</li></ul>
    <div class="att-upload">
      <input id="att-file" type="file" />
      <button class="btn secondary sm" id="att-upload">Anexar arquivo</button>
    </div>
    <p class="hint">O Meta Muse também anexa pela API: <code>POST /api/v1/attachments</code> com <code>data_base64</code>.</p>
  </div>`
}

function renderDetail() {
  const box = document.querySelector('#ativ-detail')
  if (!box) return
  const activity = (state.activities || []).find((item) => item.id === state.selected)
  if (!activity) {
    box.hidden = true
    box.innerHTML = ''
    return
  }
  box.hidden = false
  state.detailDirty = false
  box.innerHTML = detailHTML(activity)
  loadAttachments(activity.id)
}

async function loadAttachments(activityId) {
  const list = document.querySelector('#att-list')
  if (!list) return
  try {
    const token = await sessionToken()
    const data = await callApi(`/api/attachments?activity_id=${encodeURIComponent(activityId)}`, token)
    const files = data.attachments || []
    list.innerHTML = files.length
      ? files
          .map(
            (file) => `<li>
              <span class="item-meta">
                <strong>${esc(file.filename)}</strong>
                <small>${formatSize(file.size)} · ${esc(file.source)}</small>
              </span>
              <button class="btn ghost sm" data-open-att="${esc(file.id)}" data-name="${esc(file.filename)}">Abrir</button>
              <button class="btn ghost sm" data-del-att="${esc(file.id)}">Remover</button>
            </li>`,
          )
          .join('')
      : '<li class="hint">Nenhum anexo.</li>'
  } catch (err) {
    list.innerHTML = `<li>${apiErrorHTML(err)}</li>`
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(new Error('Não li o arquivo.'))
    reader.readAsDataURL(file)
  })
}

async function openAttachment(id, filename) {
  const token = await sessionToken()
  const response = await fetch(`/api/v1/files/${encodeURIComponent(id)}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new Error('Não abri o arquivo.')
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename || 'arquivo'
  link.target = '_blank'
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

function integracoesHTML() {
  return `
  <div class="cards">
    <article class="card">
      <div class="card-head">
        <span class="card-icon accent">${icon('bolt')}</span>
        <span class="badge ok">Servidor</span>
      </div>
      <h2>Groq</h2>
      <p class="muted">O assistente usa a chave do servidor, na variável <code>GROQ_API_KEY</code>, com o modelo free <code>openai/gpt-oss-120b</code>.</p>
      <p class="hint">A chave não fica no navegador. Para trocar a chave ou o modelo, mude as variáveis no Vercel e faça um novo deploy.</p>
    </article>

    <article class="card">
      <div class="card-head">
        <span class="card-icon accent">${icon('code')}</span>
        <span class="badge ok">Ativa</span>
      </div>
      <h2>API do Leak</h2>
      <p class="muted">Use a API própria para ligar apps externos ao seu hub.</p>
      <div class="endpoint">
        <span class="method">GET</span>
        <code>${esc(apiBase())}/activities</code>
      </div>
      <div class="endpoint">
        <span class="method">POST</span>
        <code>${esc(apiBase())}/attachments</code>
      </div>
      <div class="endpoint">
        <span class="method delete">DELETE</span>
        <code>${esc(apiBase())}/activities?id=...</code>
      </div>
      <p class="hint">Envie o cabeçalho <code>Authorization: Bearer &lt;chave&gt;</code>. Anexos até 2 MB em base64.</p>
      ${isAdmin()
        ? `<button class="btn secondary" data-goto="admin">Gerenciar chaves ${icon('arrow')}</button>`
        : '<p class="hint">Peça uma chave ao administrador.</p>'}
    </article>

    <article class="card">
      <div class="card-head">
        <span class="card-icon accent">${icon('sparkle')}</span>
        <span class="badge ok">Conectado</span>
      </div>
      <h2>Meta Muse</h2>
      <p class="muted">Conectado pela API do Leak. As atividades enviadas aparecem em Atividades.</p>
      <button class="btn secondary" data-goto="atividades">
        Ver atividades ${icon('arrow')}
      </button>
    </article>

    <article class="card muted-card">
      <div class="card-head">
        <span class="card-icon">${icon('notion')}</span>
        <span class="badge off">Em breve</span>
      </div>
      <h2>Notion</h2>
      <p class="muted">Espaço reservado para sincronizar tarefas e páginas do Notion.</p>
      <button class="btn secondary" disabled>Conectar</button>
    </article>
  </div>`
}

/* ---------- Admin ---------- */

function apiDocsHTML() {
  const base = apiBase()
  const auth = '-H "Authorization: Bearer SUA_CHAVE"'
  const groups = [
    {
      title: 'Chave',
      items: [
        {
          method: 'GET',
          path: '/me',
          note: 'Confere a chave e mostra o nome do app.',
          params: [],
          examples: [`curl ${base}/me ${auth}`],
        },
      ],
    },
    {
      title: 'Atividades',
      items: [
        {
          method: 'GET',
          path: '/activities',
          note: 'Lista as atividades.',
          params: [['—', '', 'Sem parâmetro. Devolve até 100 atividades, as mais novas primeiro.']],
          examples: [`curl ${base}/activities ${auth}`],
        },
        {
          method: 'GET',
          path: '/activities?id=ID',
          note: 'Detalhe de uma atividade.',
          params: [['id', 'uuid', 'Id da atividade. Devolve a atividade e os anexos dela.']],
          examples: [`curl "${base}/activities?id=ID" ${auth}`],
        },
        {
          method: 'POST',
          path: '/activities',
          note: 'Cria uma atividade.',
          params: [
            ['title', 'texto', 'Obrigatório. Título da atividade. Até 200 caracteres.'],
            ['description', 'texto', 'Opcional. Nota ou detalhe. Até 2000 caracteres.'],
            ['priority', 'texto', 'Opcional. alta, media (padrão) ou baixa.'],
            ['due_at', 'data', 'Opcional. Prazo em ISO 8601, por exemplo 2026-12-12T14:00:00Z.'],
            ['source', 'texto', 'Opcional. Nome do app. O padrão é o nome da chave.'],
          ],
          examples: [
            `curl -X POST ${base}/activities \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Revisar proposta","priority":"alta","description":"Cliente X","due_at":"2026-12-12T14:00:00Z"}'`,
          ],
        },
        {
          method: 'PATCH',
          path: '/activities?id=ID',
          note: 'Atualiza status, prioridade ou prazo.',
          params: [
            ['id', 'uuid', 'Id da atividade, na URL.'],
            ['status', 'texto', 'aberta, andamento ou feita. Em feita, o hub grava a data de conclusão.'],
            ['priority', 'texto', 'alta, media ou baixa.'],
            ['due_at', 'data', 'Novo prazo em ISO 8601. Envie null para limpar.'],
          ],
          examples: [
            `# concluir\ncurl -X PATCH "${base}/activities?id=ID" \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"feita"}'`,
            `# reabrir\ncurl -X PATCH "${base}/activities?id=ID" \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"status":"aberta"}'`,
          ],
        },
        {
          method: 'DELETE',
          path: '/activities?id=ID',
          note: 'Apaga a atividade e os anexos dela.',
          params: [['id', 'uuid', 'Id da atividade, na URL. A ação não tem volta.']],
          examples: [`curl -X DELETE "${base}/activities?id=ID" ${auth}`],
        },
      ],
    },
    {
      title: 'Anotações',
      items: [
        {
          method: 'GET',
          path: '/notes',
          note: 'Lista as anotações. Não mistura com atividades.',
          params: [['—', '', 'Sem parâmetro. Devolve até 100 anotações, as mais novas primeiro.']],
          examples: [`curl ${base}/notes ${auth}`],
        },
        {
          method: 'GET',
          path: '/notes?id=ID',
          note: 'Detalhe de uma anotação.',
          params: [['id', 'uuid', 'Id da anotação, na URL.']],
          examples: [`curl "${base}/notes?id=ID" ${auth}`],
        },
        {
          method: 'POST',
          path: '/notes',
          note: 'Cria uma anotação.',
          params: [
            ['title', 'texto', 'Obrigatório. Título da anotação. Até 200 caracteres.'],
            ['body', 'texto', 'Opcional. Texto da anotação. Até 10000 caracteres. Também aceita content ou text.'],
            ['source', 'texto', 'Opcional. Nome do app. O padrão é o nome da chave.'],
          ],
          examples: [
            `curl -X POST ${base}/notes \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Ideias para a reunião","body":"Falar sobre o prazo do cliente X."}'`,
          ],
        },
        {
          method: 'PATCH',
          path: '/notes?id=ID',
          note: 'Atualiza o título ou o texto da anotação.',
          params: [
            ['id', 'uuid', 'Id da anotação, na URL.'],
            ['title', 'texto', 'Novo título. Não pode ficar vazio.'],
            ['body', 'texto', 'Novo texto. Envie null para limpar.'],
          ],
          examples: [
            `curl -X PATCH "${base}/notes?id=ID" \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"body":"Texto atualizado da anotação."}'`,
          ],
        },
        {
          method: 'DELETE',
          path: '/notes?id=ID',
          note: 'Apaga uma anotação.',
          params: [['id', 'uuid', 'Id da anotação, na URL. A ação não tem volta.']],
          examples: [`curl -X DELETE "${base}/notes?id=ID" ${auth}`],
        },
      ],
    },
    {
      title: 'Anexos',
      items: [
        {
          method: 'GET',
          path: '/attachments?activity_id=ID',
          note: 'Lista os anexos.',
          params: [
            ['activity_id', 'uuid', 'Opcional. Sem ele, lista os 100 anexos mais novos do hub.'],
          ],
          examples: [`curl "${base}/attachments?activity_id=ID" ${auth}`],
        },
        {
          method: 'POST',
          path: '/attachments',
          note: 'Anexa um arquivo em base64.',
          params: [
            ['activity_id', 'uuid', 'Obrigatório. Id da atividade que recebe o arquivo.'],
            ['filename', 'texto', 'Nome do arquivo, com a extensão.'],
            ['content_type', 'texto', 'Tipo do arquivo, por exemplo application/pdf.'],
            ['data_base64', 'texto', 'Conteúdo do arquivo em base64. Limite de 2 MB.'],
          ],
          examples: [
            `curl -X POST ${base}/attachments \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"activity_id":"ID","filename":"proposta.pdf","content_type":"application/pdf","data_base64":"..."}'`,
            `# gerar o base64 no terminal\nbase64 -w 0 proposta.pdf`,
          ],
        },
        {
          method: 'DELETE',
          path: '/attachments?id=ID',
          note: 'Apaga um anexo.',
          params: [['id', 'uuid', 'Id do anexo, na URL.']],
          examples: [`curl -X DELETE "${base}/attachments?id=ID" ${auth}`],
        },
        {
          method: 'GET',
          path: '/files/ID',
          note: 'Baixa o arquivo do anexo.',
          params: [['id', 'uuid', 'Id do anexo, no fim da URL.']],
          examples: [`curl "${base}/files/ID" ${auth} -o proposta.pdf`],
        },
      ],
    },
    {
      title: 'Urgente',
      items: [
        {
          method: 'GET',
          path: '/urgent',
          note: 'Lista só as conversas urgentes abertas com mensagem do visitante sem resposta.',
          params: [
            ['—', '', 'Sem parâmetro. Devolve pending (até 50), pending_count e, em cada item, thread_id, last_visitor_message_at, unanswered_count e preview com os primeiros 200 caracteres da última mensagem do visitante.'],
          ],
          examples: [
            `curl ${base}/urgent ${auth}`,
            `# resposta\n{"pending":[{"thread_id":"ID","last_visitor_message_at":"2026-12-22T12:00:00.000Z","unanswered_count":1,"preview":"Oi, preciso falar com você..."}],"pending_count":1}`,
          ],
        },
        {
          method: 'GET',
          path: '/urgent?all=1',
          note: 'Lista todas as conversas urgentes abertas, respondidas ou não, pela última mensagem (mais recente primeiro, até 50).',
          params: [
            ['all', '1', 'Opcional. Devolve threads e threads_count. Em cada item: thread_id, status, pending (true quando há mensagem do visitante sem resposta do Mikael), unanswered_count, last_message_at, last_message_role (visitor ou mikael) e preview com os primeiros 200 caracteres da última mensagem.'],
          ],
          examples: [
            `curl "${base}/urgent?all=1" ${auth}`,
            `# resposta\n{"threads":[{"thread_id":"ID","status":"open","pending":false,"unanswered_count":0,"last_message_at":"2026-12-22T12:05:00.000Z","last_message_role":"mikael","preview":"Oi! Já estou vendo aqui."}],"threads_count":1}`,
          ],
        },
        {
          method: 'GET',
          path: '/urgent?id=ID',
          note: 'Lê as mensagens da conversa urgente (até 50, em ordem).',
          params: [['id', 'uuid', 'Id da conversa (thread_id). Devolve thread { id, status } e messages [{ id, role, content, created_at }].']],
          examples: [`curl "${base}/urgent?id=ID" ${auth}`],
        },
        {
          method: 'POST',
          path: '/urgent',
          note: 'Responde como Mikael. O visitante recebe pelo polling do chat. A conversa precisa estar aberta.',
          params: [
            ['thread_id', 'uuid', 'Obrigatório. Id da conversa urgente.'],
            ['content', 'texto', 'Obrigatório. Texto da resposta, até 2000 caracteres.'],
          ],
          examples: [
            `curl -X POST ${base}/urgent \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"thread_id":"ID","content":"Oi! Já estou vendo aqui."}'`,
          ],
        },
        {
          method: 'DELETE',
          path: '/urgent?id=ID',
          note: 'Apaga a conversa urgente e as mensagens dela. No painel admin a conversa só é encerrada; aqui a remoção é definitiva.',
          params: [['id', 'uuid', 'Id da conversa (thread_id), na URL. A ação não tem volta.']],
          examples: [`curl -X DELETE "${base}/urgent?id=ID" ${auth}`],
        },
      ],
    },
  ]

  return groups
    .map(
      (group) => `
      <h3 class="docs-group">${esc(group.title)}</h3>
      <div class="docs-list">${group.items
        .map(
          (item) => `
        <details class="endpoint">
          <summary>
            <span class="method ${item.method.toLowerCase()}">${item.method}</span>
            <code>${esc(item.path)}</code>
            <span class="endpoint-note">${esc(item.note)}</span>
          </summary>
          <div class="docs-body">
            ${item.params.length
              ? `<ul class="params">${item.params
                  .map(
                    ([name, type, description]) =>
                      `<li><code>${esc(name)}</code>${type ? `<span class="param-type">${esc(type)}</span>` : ''}<span class="param-desc">${esc(description)}</span></li>`,
                  )
                  .join('')}</ul>`
              : ''}
            ${item.examples.map((example) => `<pre class="code-block"><code>${esc(example)}</code></pre>`).join('')}
          </div>
        </details>`,
        )
        .join('')}</div>`,
    )
    .join('')
}

function adminHTML() {
  return `
  <div class="admin-grid">
    <div class="panel span-2">
      <div class="panel-head">
        <div>
          <h2>Segurança do chat público</h2>
          <p class="muted">Pause ou reative o chat com o Leak na página pública. Se o chat pausar sozinho por excesso de mensagens, só você pode reativar aqui.</p>
        </div>
        <span class="badge neutral" id="chat-badge">...</span>
      </div>
      <div id="chat-control" class="admin-list"><p class="hint">Carregando...</p></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Membros</h2>
          <p class="muted">Crie acessos para a sua equipe. Só você pode criar contas.</p>
        </div>
      </div>
      <form id="member-form" class="form-grid" novalidate>
        <label class="field">Nome
          <input id="member-name" type="text" placeholder="Nome da pessoa" autocomplete="off" />
        </label>
        <label class="field">E-mail
          <input id="member-email" type="email" placeholder="pessoa@nb.com" autocomplete="off" />
        </label>
        <label class="field">Senha inicial
          <input id="member-password" type="text" placeholder="Mínimo de 8 caracteres" autocomplete="off" />
        </label>
        <p class="form-error" id="member-error" role="alert" hidden></p>
        <p class="form-success" id="member-success" role="status" aria-live="polite" hidden></p>
        <button class="btn primary" type="submit" id="member-submit">Criar acesso</button>
      </form>
      <div id="member-list" class="admin-list"><p class="hint">Carregando...</p></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Chaves de API</h2>
          <p class="muted">Cada app externo recebe uma chave própria.</p>
        </div>
      </div>
      <form id="key-form" class="form-grid" novalidate>
        <label class="field">Nome do app
          <input id="key-name" type="text" placeholder="Ex.: Meta Muse" autocomplete="off" />
        </label>
        <p class="form-error" id="key-error" role="alert" hidden></p>
        <button class="btn primary" type="submit" id="key-submit">Gerar chave</button>
      </form>
      <div id="key-reveal"></div>
      <div id="key-list" class="admin-list"><p class="hint">Carregando...</p></div>
    </div>

    <div class="panel span-2">
      <div class="panel-head">
        <div>
          <h2>Documentação da API</h2>
          <p class="muted">Base: <code>${esc(apiBase())}</code></p>
        </div>
        <span class="badge neutral">v1</span>
      </div>
${apiDocsHTML()}
      <p class="hint">Status: <code>aberta</code>, <code>andamento</code>, <code>feita</code>. Prioridades: alta, media, baixa. Anotações ficam em <code>/notes</code> e não têm status nem prazo. Limite de anexo: 2 MB. No Meta Muse, use este endereço e a chave como credencial HTTP.</p>
    </div>
  </div>`
}

async function bindAdmin() {
  const token = await sessionToken()
  loadChatControl(token)
  loadMembers(token)
  loadKeys(token)

  const memberForm = document.querySelector('#member-form')
  memberForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const error = document.querySelector('#member-error')
    const success = document.querySelector('#member-success')
    const name = document.querySelector('#member-name').value.trim()
    const email = document.querySelector('#member-email').value.trim()
    const password = document.querySelector('#member-password').value

    error.hidden = true
    success.hidden = true

    try {
      await callApi('/api/admin/users', token, {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      })
      success.textContent = `Acesso criado para ${email}.`
      success.hidden = false
      memberForm.reset()
      loadMembers(token)
    } catch (err) {
      showError(error, err.message)
    }
  })

  const keyForm = document.querySelector('#key-form')
  keyForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const error = document.querySelector('#key-error')
    const name = document.querySelector('#key-name').value.trim() || 'Nova chave'
    error.hidden = true

    try {
      const data = await callApi('/api/admin/keys', token, {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      document.querySelector('#key-reveal').innerHTML = `
        <div class="result">
          <h3>Chave criada: ${esc(name)}</h3>
          <p class="muted">Copie agora. Ela não aparece de novo.</p>
          <div class="key-line"><code>${esc(data.secret)}</code></div>
        </div>`
      keyForm.reset()
      loadKeys(token)
    } catch (err) {
      showError(error, err.message)
    }
  })
}

async function loadChatControl(token) {
  const target = document.querySelector('#chat-control')
  const badge = document.querySelector('#chat-badge')
  if (!target) return
  try {
    const data = await callApi('/api/admin/chat', token)
    paintChatControl(target, badge, token, data)
  } catch (err) {
    target.innerHTML = apiErrorHTML(err)
  }
}

function paintChatControl(target, badge, token, data) {
  const enabled = data.enabled !== false
  if (badge) {
    badge.textContent = enabled ? 'Ativo' : 'Pausado'
    badge.className = `badge ${enabled ? 'ok' : 'off'}`
  }
  const rawDate = data.pausedAt ? new Date(data.pausedAt) : null
  const pauseInfo = rawDate && !Number.isNaN(rawDate.getTime()) ? ` desde ${FMT_FULL.format(rawDate)}` : ''
  const reasonText =
    data.reason === 'rate_limit'
      ? `Pausado automaticamente por segurança após excesso de mensagens de um visitante${pauseInfo}.`
      : data.reason === 'manual'
        ? `Pausado por você${pauseInfo}.`
        : 'Visitantes veem o aviso de chat pausado.'
  target.innerHTML = `<ul class="admin-items">
      <li>
        <span class="card-icon sm">${icon('admin')}</span>
        <span class="item-meta">
          <strong>${enabled ? 'Chat ativo' : 'Chat pausado'}</strong>
          <small>${enabled ? 'Visitantes podem falar com o Leak na página pública.' : esc(reasonText)}</small>
        </span>
        <button type="button" class="btn ${enabled ? 'ghost' : 'primary'} sm" data-chat-toggle="${enabled ? 'off' : 'on'}">${enabled ? 'Pausar chat' : 'Reativar chat'}</button>
      </li>
    </ul>`

  const button = target.querySelector('[data-chat-toggle]')
  if (!button) return
  button.addEventListener('click', async () => {
    button.disabled = true
    try {
      const next = await callApi('/api/admin/chat', token, {
        method: 'POST',
        body: JSON.stringify({ enabled: button.dataset.chatToggle === 'on' }),
      })
      paintChatControl(target, badge, token, next)
    } catch (err) {
      button.disabled = false
      target.insertAdjacentHTML('beforeend', apiErrorHTML(err))
    }
  })
}

async function loadMembers(token) {
  const target = document.querySelector('#member-list')
  if (!target) return
  try {
    const data = await callApi('/api/admin/users', token)
    const users = data.users || []
    target.innerHTML = users.length
      ? `<ul class="admin-items">${users
          .map(
            (user) => `<li>
              <span class="avatar sm">${esc((user.name || user.email)[0].toUpperCase())}</span>
              <span class="item-meta"><strong>${esc(user.name || 'Sem nome')}</strong><small>${esc(user.email)}</small></span>
              ${user.email.toLowerCase() === ADMIN_EMAIL ? '<span class="badge neutral">Admin</span>' : ''}
            </li>`
          )
          .join('')}</ul>`
      : '<p class="hint">Nenhum membro ainda.</p>'
  } catch (err) {
    target.innerHTML = apiErrorHTML(err)
  }
}

async function loadKeys(token) {
  const target = document.querySelector('#key-list')
  if (!target) return
  try {
    const data = await callApi('/api/admin/keys', token)
    const keys = data.keys || []
    target.innerHTML = keys.length
      ? `<ul class="admin-items">${keys
          .map(
            (key) => `<li>
              <span class="card-icon sm">${icon('key')}</span>
              <span class="item-meta"><strong>${esc(key.name)}</strong><small>${esc(key.prefix)}… ${key.revoked_at ? '· revogada' : key.last_used_at ? '· usada' : '· nunca usada'}</small></span>
              ${key.revoked_at ? '' : `<button class="btn ghost sm" data-revoke="${esc(key.id)}">Revogar</button>`}
            </li>`
          )
          .join('')}</ul>`
      : '<p class="hint">Nenhuma chave ainda.</p>'

    target.querySelectorAll('[data-revoke]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true
        try {
          await callApi(`/api/admin/keys?id=${encodeURIComponent(button.dataset.revoke)}`, token, {
            method: 'DELETE',
          })
          loadKeys(token)
        } catch (err) {
          button.disabled = false
          target.insertAdjacentHTML('beforeend', apiErrorHTML(err))
        }
      })
    })
  } catch (err) {
    target.innerHTML = apiErrorHTML(err)
  }
}

/* ---------- Bindings ---------- */

function bindAtividades() {
  if (!isAdmin()) return

  const error = document.querySelector('#ativ-error')
  const addButton = document.querySelector('#ativ-add')
  const reload = document.querySelector('#ativ-reload')
  const list = document.querySelector('#ativ-list')
  const detail = document.querySelector('#ativ-detail')

  reload.addEventListener('click', async () => {
    reload.disabled = true
    await loadActivities(await sessionToken())
    reload.disabled = false
  })

  document.querySelector('#ativ-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const textarea = document.querySelector('#activities')
    const priority = document.querySelector('#ativ-priority').value
    const dueInput = document.querySelector('#ativ-due')
    const lines = textarea.value.split('\n').map((line) => line.trim()).filter(Boolean)
    const due = dueInput && dueInput.value ? new Date(`${dueInput.value}T12:00:00`).toISOString() : null

    if (lines.length === 0) {
      showError(error, 'Liste pelo menos uma atividade.')
      return
    }

    error.hidden = true
    addButton.disabled = true
    try {
      const token = await sessionToken()
      for (const line of lines) {
        await callApi('/api/activities', token, {
          method: 'POST',
          body: JSON.stringify({ title: line, priority, due_at: due }),
        })
      }
      textarea.value = ''
      if (dueInput) dueInput.value = ''
      await loadActivities(token)
    } catch (err) {
      showError(error, err.message)
    } finally {
      addButton.disabled = false
    }
  })

  // One handler for the list: its items are redrawn often.
  list.addEventListener('click', async (event) => {
    const open = event.target.closest('[data-open]')
    if (open) {
      state.selected = open.dataset.open
      renderDetail()
      const box = document.querySelector('#ativ-detail')
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }

    const toggle = event.target.closest('[data-toggle]')
    if (!toggle) return
    toggle.disabled = true
    try {
      const token = await sessionToken()
      await callApi(`/api/activities?id=${encodeURIComponent(toggle.dataset.toggle)}`, token, {
        method: 'PATCH',
        body: JSON.stringify({ status: toggle.dataset.status }),
      })
      await loadActivities(token)
    } catch (err) {
      toggle.disabled = false
      list.insertAdjacentHTML('beforeend', apiErrorHTML(err))
    }
  })

  detail.addEventListener('input', (event) => {
    if (event.target.closest('#detail-title, #detail-desc, #detail-priority, #detail-due')) state.detailDirty = true
  })

  detail.addEventListener('click', async (event) => {
    const errorBox = () => document.querySelector('#detail-error')
    const close = event.target.closest('#detail-close')
    const status = event.target.closest('.seg [data-status]')
    const save = event.target.closest('#detail-save')
    const remove = event.target.closest('#detail-delete')
    const upload = event.target.closest('#att-upload')
    const openFile = event.target.closest('[data-open-att]')
    const removeFile = event.target.closest('[data-del-att]')

    if (close) {
      state.selected = ''
      state.detailDirty = false
      renderDetail()
      return
    }

    if (status) {
      try {
        const token = await sessionToken()
        await callApi(`/api/activities?id=${encodeURIComponent(state.selected)}`, token, {
          method: 'PATCH',
          body: JSON.stringify({ status: status.dataset.status }),
        })
        detail.querySelectorAll('.seg [data-status]').forEach((button) => {
          button.classList.toggle('active', button.dataset.status === status.dataset.status)
        })
        await loadActivities(token)
      } catch (err) {
        showError(errorBox(), err.message)
      }
      return
    }

    if (save) {
      save.disabled = true
      const title = document.querySelector('#detail-title').value.trim()
      const description = document.querySelector('#detail-desc').value.trim()
      const priority = document.querySelector('#detail-priority').value
      const dueValue = document.querySelector('#detail-due').value
      try {
        const token = await sessionToken()
        await callApi(`/api/activities?id=${encodeURIComponent(state.selected)}`, token, {
          method: 'PATCH',
          body: JSON.stringify({
            title,
            description,
            priority,
            due_at: dueValue ? new Date(`${dueValue}T12:00:00`).toISOString() : null,
          }),
        })
        state.detailDirty = false
        await loadActivities(token)
      } catch (err) {
        showError(errorBox(), err.message)
      } finally {
        save.disabled = false
      }
      return
    }

    if (remove) {
      if (!(await confirmDialog('Apagar esta atividade e os anexos dela?'))) return
      remove.disabled = true
      try {
        const token = await sessionToken()
        await callApi(`/api/activities?id=${encodeURIComponent(state.selected)}`, token, { method: 'DELETE' })
        state.selected = ''
        state.detailDirty = false
        await loadActivities(token)
      } catch (err) {
        showError(errorBox(), err.message)
        remove.disabled = false
      }
      return
    }

    if (upload) {
      const input = document.querySelector('#att-file')
      const file = input && input.files ? input.files[0] : null
      if (!file) {
        showError(errorBox(), 'Escolha um arquivo primeiro.')
        return
      }
      if (file.size > 2 * 1024 * 1024) {
        showError(errorBox(), 'O arquivo passa de 2 MB.')
        return
      }
      upload.disabled = true
      try {
        const token = await sessionToken()
        const dataBase64 = await fileToBase64(file)
        await callApi('/api/attachments', token, {
          method: 'POST',
          body: JSON.stringify({
            activity_id: state.selected,
            filename: file.name,
            content_type: file.type || 'application/octet-stream',
            data_base64: dataBase64,
          }),
        })
        input.value = ''
        await loadAttachments(state.selected)
        await loadActivities(token)
      } catch (err) {
        showError(errorBox(), err.message)
      } finally {
        upload.disabled = false
      }
      return
    }

    if (openFile) {
      try {
        await openAttachment(openFile.dataset.openAtt, openFile.dataset.name)
      } catch (err) {
        showError(errorBox(), err.message)
      }
      return
    }

    if (removeFile) {
      removeFile.disabled = true
      try {
        const token = await sessionToken()
        await callApi(`/api/attachments?id=${encodeURIComponent(removeFile.dataset.delAtt)}`, token, { method: 'DELETE' })
        await loadAttachments(state.selected)
        await loadActivities(token)
      } catch (err) {
        showError(errorBox(), err.message)
        removeFile.disabled = false
      }
    }
  })

  sessionToken().then((token) => loadActivities(token))
}

/* ---------- Notes ---------- */

function notasHTML() {
  if (!isAdmin()) {
    return '<div class="panel"><h2>Anotações</h2><p class="muted">Apenas o administrador vê as anotações do hub.</p></div>'
  }

  return `
  <div class="panel">
    <div class="panel-head">
      <div>
        <h2>Anotações do hub</h2>
        <p class="muted">Textos livres, separados das atividades. Sem status e sem prazo.</p>
      </div>
      <button class="btn ghost sm" id="note-reload">${icon('bolt')}<span>Atualizar</span></button>
    </div>
    <div id="note-list" class="admin-list"><p class="hint">Carregando...</p></div>
  </div>

  <div class="panel" id="note-detail" hidden></div>

  <div class="panel">
    <div class="panel-head">
      <div>
        <h2>Nova anotação</h2>
        <p class="muted">Um título e o texto. Fica somente em Anotações.</p>
      </div>
    </div>
    <form id="note-form" class="form-grid" novalidate>
      <label class="field">Título
        <input id="note-title" type="text" placeholder="Ex.: Ideias para a reunião" autocomplete="off" />
      </label>
      <label class="field">Texto
        <textarea id="note-body" rows="5" placeholder="Escreva a anotação..."></textarea>
      </label>
      <div class="actions">
        <button class="btn primary" type="submit" id="note-add">${icon('sparkle')}<span>Adicionar anotação</span></button>
        <span class="hint">A mesma que os apps externos leem em <code>/api/v1/notes</code>.</span>
      </div>
      <p class="form-error" id="note-error" role="alert" hidden></p>
    </form>
  </div>`
}

function noteItemHTML(note) {
  const stamp = FMT_SHORT.format(new Date(note.updated_at || note.created_at))
  const full = String(note.body || '').replace(/\s+/g, ' ').trim()
  const preview = full.slice(0, 90)
  const more = full.length > 90 ? '…' : ''
  return `<li>
    <button class="item-meta item-open" data-open-note="${esc(note.id)}">
      <strong>${esc(note.title)}</strong>
      <small>${esc(stamp)}${preview ? ` · ${esc(preview)}${more}` : ''}</small>
    </button>
  </li>`
}

async function loadNotes(token) {
  const target = document.querySelector('#note-list')
  try {
    const data = await callApi('/api/notes', token || (await sessionToken()))
    state.notes = data.notes || []
    if (target) {
      target.innerHTML = state.notes.length
        ? `<ul class="admin-items">${state.notes.map(noteItemHTML).join('')}</ul>`
        : '<p class="hint">Nenhuma anotação ainda. Escreva a primeira abaixo.</p>'
    }
    if (state.noteSelected && !state.noteDirty) renderNoteDetail()
  } catch (err) {
    if (target) target.innerHTML = apiErrorHTML(err)
  }
}

function noteDetailHTML(note) {
  const stamp = FMT_FULL.format(new Date(note.updated_at || note.created_at))
  return `
  <div class="panel-head">
    <div>
      <h2>${esc(note.title)}</h2>
      <p class="muted">Atualizada em ${esc(stamp)}${note.source ? ` · origem ${esc(note.source)}` : ''}</p>
    </div>
    <button class="btn ghost sm" id="note-detail-close">Fechar</button>
  </div>

  <label class="field">Título
    <input id="note-detail-title" type="text" value="${esc(note.title)}" />
  </label>
  <label class="field">Texto
    <textarea id="note-detail-body" rows="8" placeholder="Escreva a anotação...">${esc(note.body || '')}</textarea>
  </label>
  <div class="actions">
    <button class="btn primary" id="note-detail-save">Salvar mudanças</button>
    <button class="btn ghost" id="note-detail-delete">Apagar</button>
  </div>
  <p class="form-error" id="note-detail-error" role="alert" hidden></p>`
}

function renderNoteDetail() {
  const box = document.querySelector('#note-detail')
  if (!box) return
  const note = (state.notes || []).find((item) => item.id === state.noteSelected)
  if (!note) {
    box.hidden = true
    box.innerHTML = ''
    return
  }
  box.hidden = false
  state.noteDirty = false
  box.innerHTML = noteDetailHTML(note)
}

function bindNotas() {
  if (!isAdmin()) return

  const error = document.querySelector('#note-error')
  const addButton = document.querySelector('#note-add')
  const reload = document.querySelector('#note-reload')
  const list = document.querySelector('#note-list')
  const detail = document.querySelector('#note-detail')

  reload.addEventListener('click', async () => {
    reload.disabled = true
    await loadNotes(await sessionToken())
    reload.disabled = false
  })

  document.querySelector('#note-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const titleInput = document.querySelector('#note-title')
    const bodyInput = document.querySelector('#note-body')
    const title = titleInput.value.trim()

    if (!title) {
      showError(error, 'Informe o título da anotação.')
      return
    }

    error.hidden = true
    addButton.disabled = true
    try {
      const token = await sessionToken()
      await callApi('/api/notes', token, {
        method: 'POST',
        body: JSON.stringify({ title, body: bodyInput.value }),
      })
      titleInput.value = ''
      bodyInput.value = ''
      await loadNotes(token)
    } catch (err) {
      showError(error, err.message)
    } finally {
      addButton.disabled = false
    }
  })

  list.addEventListener('click', (event) => {
    const open = event.target.closest('[data-open-note]')
    if (!open) return
    state.noteSelected = open.dataset.openNote
    renderNoteDetail()
    if (detail) detail.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })

  detail.addEventListener('input', (event) => {
    if (event.target.closest('#note-detail-title, #note-detail-body')) state.noteDirty = true
  })

  detail.addEventListener('click', async (event) => {
    const errorBox = () => document.querySelector('#note-detail-error')
    const close = event.target.closest('#note-detail-close')
    const save = event.target.closest('#note-detail-save')
    const remove = event.target.closest('#note-detail-delete')

    if (close) {
      state.noteSelected = ''
      state.noteDirty = false
      renderNoteDetail()
      return
    }

    if (save) {
      save.disabled = true
      const title = document.querySelector('#note-detail-title').value.trim()
      const body = document.querySelector('#note-detail-body').value
      try {
        const token = await sessionToken()
        await callApi(`/api/notes?id=${encodeURIComponent(state.noteSelected)}`, token, {
          method: 'PATCH',
          body: JSON.stringify({ title, body }),
        })
        state.noteDirty = false
        await loadNotes(token)
      } catch (err) {
        showError(errorBox(), err.message)
      } finally {
        save.disabled = false
      }
      return
    }

    if (remove) {
      if (!(await confirmDialog('Apagar esta anotação?'))) return
      remove.disabled = true
      try {
        const token = await sessionToken()
        await callApi(`/api/notes?id=${encodeURIComponent(state.noteSelected)}`, token, { method: 'DELETE' })
        state.noteSelected = ''
        state.noteDirty = false
        await loadNotes(token)
        renderNoteDetail()
      } catch (err) {
        showError(errorBox(), err.message)
        remove.disabled = false
      }
    }
  })

  sessionToken().then((token) => loadNotes(token))
}

/* ---------- Visitor chat: Leak page (public) ---------- */

function stopTyping() {
  if (chatTimer) {
    clearInterval(chatTimer)
    chatTimer = null
  }
  state.chatTyping = null
}

function langSwitchHTML() {
  return `<div class="ot-lang-switch" role="group" aria-label="${esc(t('langAria'))}">
            ${LANGS.map(
              (code) =>
                `<button type="button" data-lang="${code}" class="${lang === code ? 'active' : ''}" aria-pressed="${lang === code}">${code.toUpperCase()}</button>`,
            ).join('')}
          </div>`
}

/* Switch between Portuguese and English on the public page. */
function setLang(next) {
  if (!LANGS.includes(next) || next === lang || state.chatBusy) return
  stopTyping()
  lang = next
  try {
    localStorage.setItem(LANG_STORE, next)
  } catch {
    // Storage can be blocked; the switch still works for this page view.
  }
  state.chatMessages = loadChatMessages()
  state.chatError = ''
  state.urgentActive = false
  state.urgentSeen = 0
  render()
  if (!state.chatEnabled) {
    loadChatStatus().then((changed) => {
      if (changed) render()
    })
  }
}

function chatHeroHTML() {
  const key = state.urgentActive ? 'muza' : 'leak'
  const label = state.urgentActive ? t('waitMuza') : t('heroStatusIdle')
  return `
  <div class="overthinker-hero" data-agent="${key}">
    <div class="overthinker-hero-mascot" data-agent="${key}">
      <span class="ot-hero-halo" aria-hidden="true"></span>
      <span class="ot-hero-orbit" aria-hidden="true"><i></i><i></i><i></i></span>
      <div class="ot-hero-core"><div id="ot-hero-mascot" class="ot-hero-avatar"></div></div>
      <span class="ot-hero-status"><i class="ot-led" aria-hidden="true"></i><span id="ot-hero-status-text">${esc(label)}</span></span>
    </div>
    <h2>${esc(t('helloTitle'))}</h2>
    <p class="overthinker-hero-sub">${esc(t('heroSub'))}</p>
  </div>`
}

function chatMsgHTML(message, index) {
  const isBot = message.role === 'assistant'
  const who = message.fromMikael ? 'mikael' : isBot ? 'leak' : 'visitor'
  const prompt = `<span class="ot-msg-prompt" aria-hidden="true"><b>${who}</b>@nb:~$</span>`
  let body
  if (isBot && state.chatTyping && state.chatTyping.index === index) {
    body = `<p class="ot-type-line"><span data-type="1">${esc(state.chatTyping.shown)}</span><span class="ot-type-caret" aria-hidden="true"></span></p>`
  } else if (isBot) {
    body = mdHTML(message.content)
  } else {
    body = `<p class="ot-type-line">${esc(message.content).replace(/\n/g, '<br>')}</p>`
  }
  const badge = isBot && message.registered
    ? `      <span class="overthinker-tool-badge">${esc(message.scheduled ? t('badgeScheduled') : t('badgeRegistered'))}</span>`
    : ''
  return `<div class="overthinker-msg ${isBot ? 'assistant' : 'user'}${message.fromMikael ? ' mikael' : ''}">${prompt}<div class="ot-msg-body">${body}</div>${badge}</div>`
}

function chatHistoryHTML() {
  const hasUser = state.chatMessages.some((item) => item.role === 'user')
  if (!hasUser) return chatHeroHTML()
  const busyAgent = state.urgentActive ? 'muza' : 'leak'
  const busyLabel = busyAgent === 'muza' ? t('muzaThinking') : t('thinking')
  return [
    ...state.chatMessages.map((message, index) => chatMsgHTML(message, index)),
    state.chatBusy
      ? `<div class="overthinker-thinking" data-agent="${busyAgent}">
          <span class="overthinker-thinking-mascot">${mascotSVG(26, busyAgent, 'working')}</span>
          <div class="overthinker-thinking-body">
            <span class="ot-msg-prompt" aria-hidden="true"><b>${busyAgent}</b>@nb:~$</span>
            <span class="overthinker-thinking-line">
              <span class="overthinker-thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>
              <span>${esc(busyLabel)}</span>
              <span class="ot-type-caret" aria-hidden="true"></span>
            </span>
          </div>
        </div>`
      : '',
    state.urgentActive && !state.chatBusy && !state.chatMessages[state.chatMessages.length - 1]?.fromMikael
      ? `<div class="overthinker-thinking" data-agent="muza">
          <span class="overthinker-thinking-mascot">${mascotSVG(26, 'muza', 'waiting')}</span>
          <div class="overthinker-thinking-body">
            <span class="ot-msg-prompt" aria-hidden="true"><b>muza</b>@nb:~$</span>
            <span class="overthinker-thinking-line">
              <span class="overthinker-thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>
              <span>${esc(t('urgentWaiting'))}</span>
              <span class="ot-type-caret" aria-hidden="true"></span>
            </span>
          </div>
        </div>`
      : '',
    state.chatError ? `<div class="overthinker-error" role="alert">${esc(state.chatError)}</div>` : '',
  ].join('')
}

function announce(text) {
  const node = document.querySelector('#ot-status')
  if (node) node.textContent = String(text || '').slice(0, 600)
}

function paintChat() {
  const list = document.querySelector('#ot-messages')
  if (!list) return
  list.innerHTML = chatHistoryHTML()
  const hasUser = state.chatMessages.some((item) => item.role === 'user')
  const reset = document.querySelector('#ot-reset')
  if (reset) reset.hidden = !hasUser
  const pill = document.querySelector('#ot-urgent-pill')
  if (pill) pill.hidden = !state.urgentActive
  paintAgentHeader()
  mountHeroMascot()
  syncAgentPresence()
  list.scrollTop = hasUser ? list.scrollHeight : 0
}

function startTyping(index) {
  stopTyping()
  const message = state.chatMessages[index]
  if (!message) {
    paintChat()
    return
  }
  const full = String(message.content || '')
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || full.length > 1600) {
    paintChat()
    return
  }
  state.chatTyping = { index, full, shown: '' }
  paintChat()
  let pos = 0
  chatTimer = setInterval(() => {
    pos = Math.min(full.length, pos + 4)
    const node = document.querySelector('#ot-messages [data-type]')
    const list = document.querySelector('#ot-messages')
    if (!state.chatTyping || !node) {
      stopTyping()
      paintChat()
      return
    }
    state.chatTyping.shown = full.slice(0, pos)
    node.textContent = state.chatTyping.shown
    if (list && list.scrollHeight - list.scrollTop - list.clientHeight < 120) {
      list.scrollTop = list.scrollHeight
    }
    if (pos >= full.length) {
      stopTyping()
      paintChat()
    }
  }, 16)
}

async function sendVisitor(question) {
  const text = String(question || '').trim()
  if (!text || state.chatBusy) return

  state.chatBusy = true
  state.chatError = ''
  state.chatMessages.push({ role: 'user', content: text.slice(0, 800) })
  saveChatMessages()

  const input = document.querySelector('#ot-input')
  const button = document.querySelector('#ot-send')
  if (input) {
    input.value = ''
    input.style.height = ''
    input.disabled = true
  }
  if (button) button.disabled = true
  paintChat()

  try {
    const history = state.chatMessages
      .filter((item) => !item.greeting)
      .slice(-14)
      .map((item) => ({ role: item.role, content: item.content }))
    const data = await callApi('/api/ai', '', {
      method: 'POST',
      body: JSON.stringify({
        visitor: true,
        lang,
        conversation_id: loadConversationId(),
        urgent_token: loadUrgentToken(),
        messages: history,
      }),
    })
    const reply = String(data.reply || '')
    if (data.token) saveUrgentToken(data.token)
    if (data.urgent) state.urgentActive = true
    if (reply) {
      state.chatMessages.push({
        role: 'assistant',
        content: reply,
        registered: Boolean(data.registered),
        scheduled: Boolean(data.scheduled),
      })
    } else if (!data.urgent) {
      state.chatMessages.push({ role: 'assistant', content: t('fallbackReply') })
    }
    saveChatMessages()
    state.chatBusy = false
    markAgentDone(state.urgentActive ? 'muza' : 'leak')
    const liveButton = document.querySelector('#ot-send')
    if (liveButton) liveButton.disabled = false
    announce(reply || '')
    if (reply) {
      startTyping(state.chatMessages.length - 1)
    } else {
      paintChat()
    }
    if (data.urgent) pollUrgentOnce()
  } catch (err) {
    state.chatBusy = false
    if (err && err.status === 423 && err.data && err.data.paused) {
      // The chat is locked (by the admin or by the security system): show the warning.
      state.chatEnabled = false
      state.chatPausedMessage = err.data.error || ''
      state.chatPauseReason = err.data.reason || ''
      state.chatError = ''
      render()
      return
    }
    state.chatError = err && err.message ? err.message : t('errorDefault')
    paintChat()
    announce(state.chatError)
  } finally {
    const liveInput = document.querySelector('#ot-input')
    if (liveInput) {
      liveInput.disabled = false
      if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches) {
        liveInput.focus({ preventScroll: true })
      }
    }
    const liveButton = document.querySelector('#ot-send')
    if (liveButton) liveButton.disabled = state.chatBusy
  }
}

function chatPageHTML() {
  return `
  <div class="ot-page">
    <div class="ot-shell">
      <header class="ot-rail">
        <div class="ot-rail-brand">
          <span class="ot-rail-mark">${mascotSVG(22)}</span>
          <span class="ot-rail-text"><strong>Leak</strong><small>${esc(t('railSub'))}</small></span>
        </div>
        <div class="ot-rail-right">
          ${langSwitchHTML()}
          <a class="ot-portfolio-link" href="https://datazeromi.vercel.app/" target="_blank" rel="noopener noreferrer" title="${esc(t('portfolio'))}" aria-label="${esc(t('portfolio'))}">${icon('home')}</a>
        </div>
      </header>
      ${state.notice ? `<p class="form-success ot-notice">${esc(state.notice)}</p>` : ''}
      <section class="ot-panel" id="ot-panel" aria-label="${esc(t('chatAria'))}">
        <div class="ot-body">
          <header class="overthinker-header">
            <div class="overthinker-brand" id="ot-agent" data-agent="${state.urgentActive ? 'muza' : 'leak'}">${agentHeaderHTML(state.urgentActive ? 'muza' : 'leak')}</div>
            <div class="overthinker-header-actions">
              <span class="overthinker-tool-badge ot-urgent-pill" id="ot-urgent-pill"${state.urgentActive ? '' : ' hidden'}>${esc(t('urgentPill'))}</span>
              <button type="button" class="overthinker-icon-btn" id="ot-token-btn" title="${esc(t('tokenButton'))}" aria-label="${esc(t('tokenButton'))}">${icon('key')}</button>
              <button type="button" class="overthinker-icon-btn" id="ot-reset" title="${esc(t('reset'))}" aria-label="${esc(t('reset'))}" hidden>${icon('refresh')}</button>
            </div>
          </header>
          <div class="ot-token-wrap" id="ot-token-wrap" hidden>
            <form class="ot-token-bar" id="ot-token-form">
              <input id="ot-token-input" type="text" maxlength="12" placeholder="${esc(t('tokenPlaceholder'))}" aria-label="${esc(t('tokenPlaceholder'))}" autocomplete="off" spellcheck="false" />
              <button type="submit" class="btn primary sm" id="ot-token-send">${esc(t('tokenSubmit'))}</button>
            </form>
            <p class="form-error ot-token-error" id="ot-token-error" role="alert" hidden></p>
          </div>
          ${state.chatEnabled
            ? `<div class="overthinker-messages" id="ot-messages"></div>
          <p class="ot-sr" id="ot-status" role="status" aria-live="polite"></p>
          <form class="overthinker-input-bar" id="ot-form">
            <textarea id="ot-input" rows="1" maxlength="800" placeholder="${esc(t('inputPlaceholder'))}" aria-label="${esc(t('inputAria'))}"></textarea>
            <button type="submit" class="overthinker-send-btn" id="ot-send" aria-label="${esc(t('sendAria'))}">${icon('up')}</button>
          </form>`
            : `<div class="overthinker-paused" role="alert">
            <span class="overthinker-paused-icon">${icon('lock')}</span>
            <h2>${esc(t('pausedTitle'))}</h2>
            <p>${esc(state.chatPausedMessage || t('pausedDefault'))}</p>
          </div>`}
        </div>
      </section>
    </div>
    <div class="ot-companion" id="ot-companion" hidden role="status" aria-live="polite" aria-label="${esc(t('companionAria'))}">
      <span class="ot-companion-avatar"><span id="ot-companion-avatar"></span></span>
      <span class="ot-companion-info">
        <span class="ot-companion-head"><strong id="ot-companion-name"></strong><i class="ot-companion-led" aria-hidden="true"></i></span>
        <span class="ot-companion-label" id="ot-companion-state"></span>
        <span class="ot-companion-dots" aria-hidden="true"><span></span><span></span><span></span></span>
      </span>
      <span class="ot-companion-bar" aria-hidden="true"><i></i></span>
    </div>
  </div>`
}

function bindChatPage() {
  paintChat()

  const form = document.querySelector('#ot-form')
  const input = document.querySelector('#ot-input')
  const reset = document.querySelector('#ot-reset')

  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      sendVisitor(input ? input.value : '')
    })
  }

  if (input) {
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        sendVisitor(input.value)
      }
    })
    input.addEventListener('input', () => {
      input.style.height = 'auto'
      input.style.height = `${Math.min(96, input.scrollHeight)}px`
    })
  }

  if (reset) {
    reset.addEventListener('click', () => {
      stopTyping()
      state.chatMessages = [initialMessage()]
      state.chatError = ''
      state.chatBusy = false
      state.urgentActive = false
      state.urgentSeen = 0
      clearUrgentToken()
      newConversationId()
      saveChatMessages()
      render()
    })
  }

  document.querySelectorAll('.ot-lang-switch [data-lang]').forEach((button) => {
    button.addEventListener('click', () => setLang(button.dataset.lang))
  })

  const tokenBtn = document.querySelector('#ot-token-btn')
  const tokenWrap = document.querySelector('#ot-token-wrap')
  const tokenForm = document.querySelector('#ot-token-form')
  const tokenInput = document.querySelector('#ot-token-input')
  if (tokenBtn && tokenWrap) {
    tokenBtn.addEventListener('click', () => {
      tokenWrap.hidden = !tokenWrap.hidden
      const error = document.querySelector('#ot-token-error')
      if (error) error.hidden = true
      if (!tokenWrap.hidden && tokenInput) tokenInput.focus()
    })
  }
  if (tokenForm) {
    tokenForm.addEventListener('submit', (event) => {
      event.preventDefault()
      resumeUrgent(tokenInput ? tokenInput.value : '')
    })
  }

  if (input && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches) {
    input.focus({ preventScroll: true })
  }

  // The admin can pause the chat while the page is open. Check again when the visitor arrives.
  if (state.chatEnabled) {
    loadChatStatus().then((changed) => {
      if (changed && !state.chatEnabled && !state.user) {
        stopTyping()
        render()
      }
    })
  }

  // Mikael's replies from the urgent chat arrive here while the page is open.
  stopUrgentPolling()
  pollUrgentOnce()
  urgentTimer = setInterval(pollUrgentOnce, 3000)
}

/* ---------- Visitor second chat (Muza, opened with /carcosa) ---------- */

function stopUrgentPolling() {
  if (urgentTimer) {
    clearInterval(urgentTimer)
    urgentTimer = null
  }
}

async function pollUrgentOnce() {
  if (state.user) return
  const convoId = loadConversationId()
  if (!convoId) return
  try {
    const data = await callApi(
      `/api/chat-status?lang=${lang}&urgent=${encodeURIComponent(convoId)}&token=${encodeURIComponent(loadUrgentToken())}&after=${state.urgentSeen}`,
      '',
    )
    const urgent = data && data.urgent
    if (!urgent) return
    const wasActive = state.urgentActive
    if (urgent.active) state.urgentActive = true
    let added = false
    let lastText = ''
    for (const msg of urgent.messages || []) {
      const id = Number(msg.id) || 0
      if (id > state.urgentSeen) state.urgentSeen = id
      if (msg.role === 'mikael' && id && !state.chatMessages.some((item) => item.urgentId === id)) {
        lastText = String(msg.content || '')
        state.chatMessages.push({ role: 'assistant', content: lastText, fromMikael: true, urgentId: id })
        added = true
      }
    }
    if (!urgent.active && urgent.status === 'closed' && wasActive) {
      state.urgentActive = false
      state.chatMessages.push({ role: 'assistant', content: t('urgentClosed'), urgentNotice: true })
      added = true
    }
    if (urgent.status === 'none' && wasActive) state.urgentActive = false
    if (added) {
      saveChatMessages()
      if (lastText) {
        markAgentDone('muza')
        announce(lastText)
      }
      paintChat()
      const list = document.querySelector('#ot-messages')
      if (list) list.scrollTop = list.scrollHeight
    } else if (state.urgentActive !== wasActive) {
      paintChat()
    }
  } catch {
    // A failed poll keeps the last known state.
  }
}

/* Resume the urgent chat with the short code, after leaving the page. */
async function resumeUrgent(value) {
  const token = String(value || '').trim()
  const errorNode = document.querySelector('#ot-token-error')
  const button = document.querySelector('#ot-token-send')
  if (urgentResuming || state.chatBusy) return
  if (!token) {
    if (errorNode) showError(errorNode, t('tokenRequired'))
    return
  }
  urgentResuming = true
  if (errorNode) errorNode.hidden = true
  if (button) button.disabled = true
  try {
    const data = await callApi('/api/ai', '', {
      method: 'POST',
      body: JSON.stringify({ visitor: true, lang, resume_token: token }),
    })
    stopTyping()
    saveUrgentToken(data.token || token)
    const list = Array.isArray(data.messages) ? data.messages : []
    let seen = 0
    const mapped = list.map((msg) => {
      if (msg.role === 'visitor') return { role: 'user', content: String(msg.content || '') }
      const id = Number(msg.id) || 0
      if (id > seen) seen = id
      return { role: 'assistant', content: String(msg.content || ''), fromMikael: true, urgentId: id || undefined }
    })
    state.chatMessages = mapped.length ? mapped : [initialMessage()]
    state.urgentSeen = seen
    state.urgentActive = data.active === true || data.status === 'open'
    state.chatError = ''
    state.chatBusy = false
    if (!state.urgentActive) {
      state.chatMessages.push({ role: 'assistant', content: t('urgentClosed'), urgentNotice: true })
    }
    saveChatMessages()
    const wrap = document.querySelector('#ot-token-wrap')
    if (wrap) wrap.hidden = true
    const input = document.querySelector('#ot-token-input')
    if (input) input.value = ''
    paintChat()
    const box = document.querySelector('#ot-messages')
    if (box) box.scrollTop = box.scrollHeight
    announce(t('urgentResumed'))
    if (state.urgentActive) pollUrgentOnce()
  } catch (err) {
    if (errorNode) showError(errorNode, err && err.message ? err.message : t('errorDefault'))
  } finally {
    urgentResuming = false
    const live = document.querySelector('#ot-token-send')
    if (live) live.disabled = false
  }
}

/* ---------- Admin: urgent chat (dedicated page) ---------- */

function stopUrgentAdminPolling() {
  if (urgListTimer) {
    clearInterval(urgListTimer)
    urgListTimer = null
  }
  if (urgMsgTimer) {
    clearInterval(urgMsgTimer)
    urgMsgTimer = null
  }
}

function urgTime(value) {
  const date = value ? new Date(value) : null
  return date && !Number.isNaN(date.getTime()) ? FMT_FULL.format(date) : ''
}

function urgentPageHTML() {
  return `
  <div class="urg-page">
    <header class="urg-top">
      <div class="ot-rail-brand">
        <span class="ot-rail-mark" data-agent="muza">${mascotSVG(22, 'muza')}</span>
        <span class="ot-rail-text"><strong>Muza</strong><small>chat urgente · /carcosa</small></span>
      </div>
      <div class="urg-top-right">
        <span class="badge neutral" id="urg-count">…</span>
        <a class="btn ghost sm" href="#/painel">Painel</a>
        <button type="button" class="btn ghost sm" id="urg-logout">Sair</button>
      </div>
    </header>
    <main class="urg-main">
      <aside class="urg-list-panel">
        <div class="urg-list-head">
          <h2>Conversas urgentes</h2>
          <button type="button" class="overthinker-icon-btn" id="urg-refresh" title="Atualizar" aria-label="Atualizar">${icon('refresh')}</button>
        </div>
        <div class="urg-threads" id="urg-threads"><p class="hint">Carregando...</p></div>
      </aside>
      <section class="urg-chat-panel">
        <div class="urg-empty" id="urg-empty">
          <span class="card-icon accent">${icon('chat')}</span>
          <p>Selecione uma conversa urgente para responder ao visitante.</p>
        </div>
        <div id="urg-chat-body" hidden>
          <header class="overthinker-header" id="urg-chat-head"></header>
          <div class="overthinker-messages" id="urg-messages"></div>
          <form class="overthinker-input-bar" id="urg-form">
            <textarea id="urg-input" rows="1" maxlength="2000" placeholder="Escreva a resposta ao visitante"></textarea>
            <button type="submit" class="overthinker-send-btn" id="urg-send" aria-label="Enviar resposta">${icon('up')}</button>
          </form>
        </div>
      </section>
    </main>
  </div>`
}

function bindUrgentPage() {
  const logout = document.querySelector('#urg-logout')
  if (logout) {
    logout.addEventListener('click', async () => {
      try {
        if (authClient) await authClient.signOut()
      } catch (error) {
        console.error('Falha ao sair.', error)
      }
      state.user = null
      state.token = ''
      state.view = 'painel'
      state.urgSelected = ''
      history.replaceState(null, '', `${location.pathname}#/entrar`)
      state.onLogin = true
      render()
    })
  }

  const refresh = document.querySelector('#urg-refresh')
  if (refresh) {
    refresh.addEventListener('click', () => {
      loadUrgThreads()
      loadUrgMessages()
    })
  }

  const threads = document.querySelector('#urg-threads')
  if (threads) {
    threads.addEventListener('click', (event) => {
      const item = event.target.closest('[data-urg-thread]')
      if (!item) return
      selectUrgThread(item.dataset.urgThread)
    })
  }

  const form = document.querySelector('#urg-form')
  const input = document.querySelector('#urg-input')
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      sendUrgReply()
    })
  }
  if (input) {
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        sendUrgReply()
      }
    })
    input.addEventListener('input', () => {
      input.style.height = 'auto'
      input.style.height = `${Math.min(120, input.scrollHeight)}px`
    })
  }

  const head = document.querySelector('#urg-chat-head')
  if (head) {
    head.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-urg-action]')
      if (!button || !state.urgSelected) return
      button.disabled = true
      state.urgError = ''
      try {
        const token = await sessionToken()
        await callApi('/api/admin/urgent', token, {
          method: 'POST',
          body: JSON.stringify({ id: state.urgSelected, action: button.dataset.urgAction }),
        })
        await loadUrgMessages()
        await loadUrgThreads()
      } catch (err) {
        state.urgError = err && err.message ? err.message : 'Falha ao atualizar a conversa.'
        paintUrgChat()
      }
    })
  }

  state.urgError = ''
  paintUrgThreads()
  paintUrgChat()
  loadUrgThreads()
  urgListTimer = setInterval(() => {
    if (!document.hidden) loadUrgThreads()
  }, 4000)
  loadUrgMessages()
  urgMsgTimer = setInterval(() => {
    if (!document.hidden) loadUrgMessages()
  }, 2500)
}

async function loadUrgThreads() {
  if (!onUrgentRoute() || !isAdmin()) return
  const box = document.querySelector('#urg-threads')
  if (!box) return
  try {
    const token = await sessionToken()
    const data = await callApi('/api/admin/urgent', token)
    state.urgThreads = Array.isArray(data.threads) ? data.threads : []
    if (!state.urgSelected) {
      const first = state.urgThreads.find((item) => item.status === 'open') || state.urgThreads[0]
      if (first) {
        selectUrgThread(first.id)
        return
      }
    }
    paintUrgThreads()
  } catch (err) {
    if (!state.urgThreads.length) box.innerHTML = apiErrorHTML(err)
  }
}

function paintUrgThreads() {
  const box = document.querySelector('#urg-threads')
  const badge = document.querySelector('#urg-count')
  const threads = state.urgThreads || []
  const openCount = threads.filter((item) => item.status === 'open').length
  if (badge) badge.textContent = `${openCount} aberta${openCount === 1 ? '' : 's'}`
  if (!box) return
  if (!threads.length) {
    box.innerHTML = '<p class="hint">Nenhuma conversa urgente ainda. Quando um visitante digitar /carcosa, a conversa aparece aqui.</p>'
    return
  }
  box.innerHTML = threads
    .map((thread) => {
      const active = thread.id === state.urgSelected
      const preview = String(thread.last_content || '').replace(/\s+/g, ' ').slice(0, 90)
      const unread = thread.unread ? ` <span class="urg-unread">${thread.unread}</span>` : ''
      return `<button type="button" class="urg-thread${active ? ' active' : ''}" data-urg-thread="${esc(thread.id)}"${active ? ' aria-current="true"' : ''}>
        <span class="urg-thread-top">
          <strong>${thread.lang === 'en' ? 'Inglês' : 'Português'}${unread}</strong>
          <span class="badge ${thread.status === 'open' ? 'ok' : 'neutral'}">${thread.status === 'open' ? 'Aberta' : 'Encerrada'}</span>
        </span>
        <p>${esc(preview || 'Sem mensagens')}</p>
        <small>${esc(urgTime(thread.updated_at))}</small>
      </button>`
    })
    .join('')
}

function selectUrgThread(id) {
  if (!id) return
  if (state.urgSelected !== id) {
    state.urgSelected = id
    state.urgMessages = []
    state.urgThread = null
    state.urgMsgSig = ''
    state.urgError = ''
  }
  paintUrgThreads()
  loadUrgMessages()
}

async function loadUrgMessages() {
  const id = state.urgSelected
  if (!id || !onUrgentRoute() || !isAdmin()) {
    paintUrgChat()
    return
  }
  try {
    const token = await sessionToken()
    const data = await callApi(`/api/admin/urgent?id=${encodeURIComponent(id)}`, token)
    if (state.urgSelected !== id) return
    const messages = Array.isArray(data.messages) ? data.messages : []
    const first = !state.urgThread
    state.urgThread = data.thread || null
    state.urgMessages = messages
    const sig = `${state.urgThread ? state.urgThread.status : ''}|${messages.map((item) => item.id).join(',')}|${state.urgError}`
    if (sig === state.urgMsgSig) return
    state.urgMsgSig = sig
    paintUrgChat()
    const input = document.querySelector('#urg-input')
    if (first && input && !input.disabled && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: fine)').matches) {
      input.focus({ preventScroll: true })
    }
    const list = document.querySelector('#urg-messages')
    if (list) list.scrollTop = list.scrollHeight
  } catch (err) {
    if (state.urgSelected !== id) return
    state.urgError = err && err.message ? err.message : 'Falha ao carregar a conversa.'
    paintUrgChat()
  }
}

function paintUrgChat() {
  const empty = document.querySelector('#urg-empty')
  const body = document.querySelector('#urg-chat-body')
  const head = document.querySelector('#urg-chat-head')
  const list = document.querySelector('#urg-messages')
  const input = document.querySelector('#urg-input')
  const send = document.querySelector('#urg-send')
  if (!empty || !body || !head || !list || !send) return
  const thread = state.urgThread
  const show = Boolean(state.urgSelected)
  empty.hidden = show
  body.hidden = !show
  if (!show) return
  const open = !thread || thread.status === 'open'
  const title = thread ? `Conversa urgente · ${thread.lang === 'en' ? 'inglês' : 'português'}` : 'Conversa urgente'
  const meta = thread
    ? `${urgTime(thread.created_at)} · ${String(thread.conversation_id || '').slice(0, 8)}`
    : 'carregando...'
  head.innerHTML = `
    <div class="overthinker-brand">
      <span class="ot-agent-mark" data-agent="muza">${mascotSVG(20, 'muza', open ? 'idle' : 'waiting')}</span>
      <div class="overthinker-title-wrap">
        <h3>${esc(title)}</h3>
        <p>${esc(meta)}</p>
      </div>
    </div>
    <div class="overthinker-header-actions">
      <span class="badge ${open ? 'ok' : 'neutral'}">${open ? 'Aberta' : 'Encerrada'}</span>
      ${thread ? `<button type="button" class="btn ghost sm" data-urg-action="${open ? 'close' : 'reopen'}">${open ? 'Encerrar' : 'Reabrir'}</button>` : ''}
    </div>`
  const parts = []
  if (thread && thread.context) {
    parts.push(`<div class="urg-context"><span class="ot-msg-prompt" aria-hidden="true"><b>contexto</b>@nb:~$</span>${esc(thread.context)}</div>`)
  }
  for (const msg of state.urgMessages) {
    const isMikael = msg.role === 'mikael'
    const who = isMikael ? 'mikael' : msg.role === 'visitor' ? 'visitante' : 'sistema'
    const prompt = `<span class="ot-msg-prompt" aria-hidden="true"><b>${who}</b>@nb:~$ <span class="urg-msg-time">${esc(urgTime(msg.created_at))}</span></span>`
    const content = isMikael
      ? mdHTML(String(msg.content || ''))
      : `<p class="ot-type-line">${esc(String(msg.content || '')).replace(/\n/g, '<br>')}</p>`
    parts.push(`<div class="overthinker-msg ${isMikael ? 'assistant mikael' : 'user'}">${prompt}<div class="ot-msg-body">${content}</div></div>`)
  }
  if (!state.urgMessages.length) parts.push('<p class="hint">Sem mensagens ainda.</p>')
  if (state.urgError) parts.push(`<p class="form-error" role="alert">${esc(state.urgError)}</p>`)
  list.innerHTML = parts.join('')
  input.disabled = !open
  send.disabled = !open
  input.placeholder = open ? 'Escreva a resposta ao visitante' : 'Conversa encerrada. Reabra para responder.'
}

async function sendUrgReply() {
  const input = document.querySelector('#urg-input')
  const send = document.querySelector('#urg-send')
  const id = state.urgSelected
  if (!input || !id) return
  const content = input.value.trim()
  if (!content) return
  if (send) send.disabled = true
  state.urgError = ''
  try {
    const token = await sessionToken()
    await callApi('/api/admin/urgent', token, {
      method: 'POST',
      body: JSON.stringify({ id, action: 'reply', content }),
    })
    input.value = ''
    input.style.height = ''
    await loadUrgMessages()
    await loadUrgThreads()
    const live = document.querySelector('#urg-input')
    if (live && !live.disabled) live.focus({ preventScroll: true })
  } catch (err) {
    state.urgError = err && err.message ? err.message : 'Falha ao enviar a resposta.'
    paintUrgChat()
  } finally {
    const live = document.querySelector('#urg-send')
    if (live) live.disabled = Boolean(state.urgSelected && state.urgThread && state.urgThread.status !== 'open')
  }
}

/* ---------- Zoom lock ---------- */

/** Blocks browser, trackpad, keyboard and touch zoom on the whole page. */
function blockZoom() {
  const stop = (event) => {
    if (event.cancelable) event.preventDefault()
  }

  // Ctrl/Cmd + wheel: browser zoom and trackpad pinch.
  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) stop(event)
    },
    { passive: false }
  )

  // Safari pinch.
  ;['gesturestart', 'gesturechange', 'gestureend'].forEach((name) => {
    document.addEventListener(name, stop, { passive: false })
  })

  // Pinch with two fingers on other browsers.
  document.addEventListener(
    'touchmove',
    (event) => {
      if (event.touches.length > 1) stop(event)
    },
    { passive: false }
  )

  // Double tap on touch screens.
  let lastTap = 0
  document.addEventListener(
    'touchend',
    (event) => {
      const now = Date.now()
      if (now - lastTap < 320) stop(event)
      lastTap = now
    },
    { passive: false }
  )

  // Ctrl/Cmd with + - 0 and the numpad keys.
  window.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey)) return
    const key = event.key
    if (['+', '-', '=', '_', '0', 'Add', 'Subtract'].includes(key)) stop(event)
  })
}

window.addEventListener('hashchange', () => {
  if (!state.user) {
    const nextOnLogin = onLoginRoute()
    if (nextOnLogin !== state.onLogin) {
      state.onLogin = nextOnLogin
      state.notice = ''
      render()
    }
    return
  }
  if (onUrgentRoute() && isAdmin()) {
    if (!document.querySelector('.urg-page')) render()
    return
  }
  if (document.querySelector('.urg-page')) {
    state.view = viewFromHash()
    render()
    return
  }
  const next = viewFromHash()
  if (next === state.view) return
  state.view = next
  renderView()
})

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.aiOpen) {
    event.preventDefault()
    closeMascot(true)
  }
})

window.addEventListener('nb:unauthorized', () => {
  if (!state.user) return
  state.user = null
  state.token = ''
  state.view = 'painel'
  state.aiOpen = false
  state.notice = 'Sua sessão expirou. Saia e entre de novo pelo acesso admin.'
  if (location.hash) history.replaceState(null, '', location.pathname)
  state.onLogin = false
  render()
})

blockZoom()
startMascotPlay()
init()
