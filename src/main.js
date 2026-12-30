import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-600.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import './style.css'
import { authClient, authConfigured } from './auth.js'
import { health, callApi } from './api.js'
import { AGENTS, mascotSVG, agentMascotSVG } from './mascot.js'

const ADMIN_EMAIL = 'mikaelmatos.adm@gmail.com'

const VIEWS = {
  painel: 'Painel',
  atividades: 'Atividades',
  notas: 'Anotações',
  integracoes: 'Integrações',
  admin: 'Admin',
}

const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
  moon: '<path d="M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z"/>',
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
  volumeOn: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6"/><path d="M18 6.5a8 8 0 0 1 0 11"/>',
  volumeOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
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
    chatAria: 'Chat com o Leak',
    panelSub: 'agente pessoal e social do Mikael',
    muzaSub: 'segundo Mikael · ecossistema automatizado',
    reset: 'Reiniciar conversa',
    inputPlaceholder: 'Escreva sua mensagem',
    inputAria: 'Mensagem para o Leak',
    sendAria: 'Enviar mensagem',
    sendLabel: 'Enviar',
    composerHint: 'Enter envia · Shift+Enter quebra linha',
    pausedTitle: 'Chat pausado',
    pausedDefault: 'O chat com o Leak está pausado no momento. Volte mais tarde.',
    greeting:
      'Oi! Eu sou o Leak, o agente deste site. Fique à vontade para deixar um recado, pedir um agendamento ou propor uma entrevista. Para casos urgentes, digite /carcosa para abrir um ticket: eu continuo à frente da conversa e só chamo a Muza com o comando @muza quando o assunto é específico e complexo. A Muza só é requisitada em assuntos complexos, que exigem raciocínio mais alto, e por isso responde mais devagar: ela controla todo o ecossistema automatizado do Mikael — trabalho, estudos, saúde, finanças, robôs físicos e virtuais — e é um segundo Mikael. Visitantes não podem digitar comandos além de /carcosa.',
    heroSub:
      'Oi! Sou o Leak, o agente deste site. Deixe um recado, peça um agendamento ou proponha uma entrevista — eu respondo por aqui.',
    startHint: 'Escolha uma opção ou escreva sua mensagem abaixo',
    startUrgent: 'Caso urgente? Digite /carcosa para abrir um ticket.',
    startersAria: 'Opções para começar',
    starters: [
      { label: 'Deixar um recado', text: 'Quero deixar um recado.' },
      { label: 'Pedir um agendamento', text: 'Quero pedir um agendamento.' },
      { label: 'Propor uma entrevista', text: 'Quero propor uma entrevista.' },
    ],
    badgeScheduled: 'Meu agente anotou o seu horário na agenda; eu respondo para confirmar',
    badgeRegistered: 'Meu agente registrou a sua mensagem; eu respondo pelo contato informado',
    thinking: 'processando sua mensagem',
    muzaThinking: 'analisando o assunto complexo',
    taskLeak: 'executando sua tarefa',
    taskMuza: 'analisando o assunto complexo',
    taskDone: 'tarefa concluída',
    heroStatusIdle: 'disponível',
    companionAria: 'Agente em atividade',
    fallbackReply: 'Sem resposta agora. Tente de novo.',
    errorDefault: 'Não consegui falar com o Leak agora. Tente de novo.',
    urgentPill: 'ticket urgente',
    urgentWaiting: 'Muza acionada · aguardando resposta',
    triageLabel: 'Leak',
    urgentClosed: 'A conversa urgente foi encerrada automaticamente pelo Leak. Pode continuar falando com o Leak.',
    leakEvaluating: 'lendo o contexto e avaliando a complexidade',
    muzaAnalyzing: 'Muza está à frente · aguardando a resposta dela',
    waitMuza: 'Muza à frente · aguardando a resposta dela',
    waitingMikael: 'Muza chamou o Mikael · aguardando resposta',
    noteLeak:
      'Ticket aberto. Leak, o agente deste site, está à frente da conversa. A Muza só assume se o Leak acionar @muza, em assuntos específicos e complexos que exigem raciocínio mais alto — por isso ela responde mais devagar. A Muza controla todo o ecossistema automatizado do Mikael.',
    noteMuza:
      'Muza está à frente: controla todo o ecossistema automatizado (trabalho, estudos, saúde, finanças, robôs físicos e virtuais). Ela só é requisitada em assuntos específicos e complexos, que exigem raciocínio mais alto — por isso responde mais devagar.',
    tokenButton: 'Tenho um código de urgência',
    tokenPlaceholder: 'Código (ex.: ABCD-EFGH)',
    tokenSubmit: 'Retomar',
    tokenRequired: 'Digite o código.',
    urgentResumed: 'Conversa urgente retomada.',
    adminLink: 'acesso admin',
    langAria: 'Idioma da página',
    themeLight: 'Ativar tema claro',
    themeDark: 'Ativar tema escuro',
    audioOn: 'Desativar sons do site',
    audioOff: 'Ativar sons do site',
    home: 'Ir para o site principal',
  },
  en: {
    title: 'Leak — my personal and social agent',
    description:
      'Leak — my personal and social agent. Feel free to leave a message, ask for a meeting or propose an interview.',
    ogDescription:
      'Feel free to talk to my agent: leave a message, ask for a meeting or propose an interview.',
    locale: 'en_US',
    chatAria: 'Chat with Leak',
    panelSub: "Mikael's personal and social agent",
    muzaSub: "second Mikael · automated ecosystem",
    reset: 'Restart conversation',
    inputPlaceholder: 'Type your message',
    inputAria: 'Message to Leak',
    sendAria: 'Send message',
    sendLabel: 'Send',
    composerHint: 'Enter sends · Shift+Enter adds a line',
    pausedTitle: 'Chat paused',
    pausedDefault: 'The chat with Leak is paused right now. Come back later.',
    greeting:
      "Hi! I am Leak, the agent of this site. Feel free to leave a message, ask for a meeting or propose an interview. For urgent cases, type /carcosa to open a ticket: I stay in front of the conversation and only call Muza with the @muza command when the matter is specific and complex. Muza is only called for complex matters that need higher reasoning, so she answers more slowly: she controls Mikael's whole automated ecosystem — work, studies, health, finances, physical and virtual robots — and she is a second Mikael. Visitors cannot type commands other than /carcosa.",
    heroSub:
      'Hi! I am Leak, the agent of this site. Leave a message, ask for a meeting or propose an interview — I answer right here.',
    startHint: 'Pick an option or type your message below',
    startUrgent: 'Urgent case? Type /carcosa to open a ticket.',
    startersAria: 'Options to start',
    starters: [
      { label: 'Leave a message', text: 'I want to leave a message.' },
      { label: 'Ask for a meeting', text: 'I want to ask for a meeting.' },
      { label: 'Propose an interview', text: 'I want to propose an interview.' },
    ],
    badgeScheduled: 'My agent noted your time in the schedule; I will reply to confirm',
    badgeRegistered: 'My agent saved your message; I will reply through the contact you gave',
    thinking: 'processing your message',
    muzaThinking: 'reviewing the complex matter',
    taskLeak: 'running your task',
    taskMuza: 'reviewing the complex matter',
    taskDone: 'task done',
    heroStatusIdle: 'available',
    companionAria: 'Agent at work',
    fallbackReply: 'No reply right now. Try again.',
    errorDefault: 'I could not talk to Leak now. Try again.',
    urgentPill: 'urgent ticket',
    urgentWaiting: 'Muza called · waiting for reply',
    triageLabel: 'Leak',
    urgentClosed: 'The urgent chat was closed automatically by Leak. You can keep talking to Leak.',
    leakEvaluating: 'reading the context and assessing complexity',
    muzaAnalyzing: 'Muza is in front · waiting for her reply',
    waitMuza: 'Muza in front · waiting for her reply',
    waitingMikael: 'Muza called Mikael · waiting for reply',
    noteLeak:
      'Ticket open. Leak, the agent of this site, stays in front of the conversation. Muza only takes over if Leak calls @muza, for specific and complex matters that need higher reasoning — that is why she answers more slowly. Muza controls Mikael\'s whole automated ecosystem.',
    noteMuza:
      'Muza is in front: she controls the whole automated ecosystem (work, studies, health, finances, physical and virtual robots). She is only called for specific and complex matters that need higher reasoning — that is why she answers more slowly.',
    tokenButton: 'I have an urgent code',
    tokenPlaceholder: 'Code (e.g. ABCD-EFGH)',
    tokenSubmit: 'Resume',
    tokenRequired: 'Enter the code.',
    urgentResumed: 'Urgent chat resumed.',
    adminLink: 'admin access',
    langAria: 'Page language',
    themeLight: 'Switch to light theme',
    themeDark: 'Switch to dark theme',
    audioOn: 'Turn off site sounds',
    audioOff: 'Turn on site sounds',
    home: 'Go to the main site',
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

/* Short interface sounds built with the Web Audio API: no audio files. */
const AUDIO_STORE = 'nb_ot_audio'

function loadAudioPref() {
  try {
    const saved = localStorage.getItem(AUDIO_STORE)
    if (saved === 'off') return false
    if (saved === 'on') return true
  } catch {
    // Storage can be blocked; keep the default.
  }
  return true
}

let audioEnabled = loadAudioPref()
let audioCtx = null

function saveAudioPref() {
  try {
    localStorage.setItem(AUDIO_STORE, audioEnabled ? 'on' : 'off')
  } catch {
    // Storage can be blocked; the switch still works for this page view.
  }
}

function getAudioCtx() {
  if (!audioEnabled || typeof window === 'undefined') return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!audioCtx) {
    try {
      audioCtx = new AC()
    } catch {
      return null
    }
  }
  if (audioCtx.state === 'suspended') {
    try {
      const resumed = audioCtx.resume()
      if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {})
    } catch {
      // The browser keeps audio blocked until the next gesture.
    }
  }
  return audioCtx
}

function audioTone(ctx, { freq, to, start = 0, dur = 0.12, type = 'sine', gain = 0.04 }) {
  const t0 = ctx.currentTime + start
  const osc = ctx.createOscillator()
  const amp = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (to && to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur)
  amp.gain.setValueAtTime(0.0001, t0)
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012)
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(amp)
  amp.connect(ctx.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

/* Sound for each chat action: visitor send, agent reply, command, ticket,
   task done, error, reset and the audio switch itself. */
function playSound(kind) {
  const ctx = getAudioCtx()
  if (!ctx) return
  try {
    if (kind === 'send') {
      audioTone(ctx, { freq: 520, to: 780, dur: 0.09, type: 'triangle', gain: 0.045 })
    } else if (kind === 'reply') {
      audioTone(ctx, { freq: 660, dur: 0.18, gain: 0.035 })
      audioTone(ctx, { freq: 990, start: 0.11, dur: 0.24, gain: 0.03 })
    } else if (kind === 'think') {
      audioTone(ctx, { freq: 300, to: 420, dur: 0.24, type: 'sine', gain: 0.03 })
    } else if (kind === 'done') {
      audioTone(ctx, { freq: 660, dur: 0.14, gain: 0.03 })
      audioTone(ctx, { freq: 880, start: 0.08, dur: 0.16, gain: 0.028 })
      audioTone(ctx, { freq: 1320, start: 0.16, dur: 0.22, gain: 0.022 })
    } else if (kind === 'command') {
      audioTone(ctx, { freq: 880, dur: 0.055, type: 'square', gain: 0.022 })
      audioTone(ctx, { freq: 1320, start: 0.075, dur: 0.09, type: 'square', gain: 0.022 })
    } else if (kind === 'ticket') {
      audioTone(ctx, { freq: 520, dur: 0.1, type: 'triangle', gain: 0.035 })
      audioTone(ctx, { freq: 660, start: 0.09, dur: 0.1, type: 'triangle', gain: 0.035 })
      audioTone(ctx, { freq: 880, start: 0.18, dur: 0.18, type: 'triangle', gain: 0.03 })
    } else if (kind === 'notice') {
      audioTone(ctx, { freq: 440, to: 330, dur: 0.2, type: 'sine', gain: 0.03 })
    } else if (kind === 'error') {
      audioTone(ctx, { freq: 240, to: 170, dur: 0.26, type: 'sawtooth', gain: 0.025 })
    } else if (kind === 'reset') {
      audioTone(ctx, { freq: 700, to: 340, dur: 0.2, type: 'sine', gain: 0.03 })
    } else if (kind === 'toggle') {
      audioTone(ctx, { freq: 880, dur: 0.08, type: 'triangle', gain: 0.03 })
    }
  } catch {
    // Sound is only a detail; never break the chat because of it.
  }
}

/* The browser unlocks audio on the first gesture from the visitor. */
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const unlockAudio = () => {
    getAudioCtx()
    window.removeEventListener('pointerdown', unlockAudio)
    window.removeEventListener('keydown', unlockAudio)
  }
  window.addEventListener('pointerdown', unlockAudio, { once: true })
  window.addEventListener('keydown', unlockAudio, { once: true })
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
let paintedChatTotal = 0
let paintedUrgTotal = 0
let urgentTimer = null
let urgListTimer = null
let urgMsgTimer = null
let fallbackConvoId = ''
let urgentResuming = false
const fallbackUrgentTokens = {}

/* Os mascotes (desenho e SVG inline) vivem em ./mascot.js. */

let heroMountedKey = ''
let heroMountedState = ''
/* The start screen entrance plays once per visit, not on every repaint. */
let startIntroPlayed = false

function stopHeroMascot() {
  heroMountedKey = ''
  heroMountedState = ''
}

/* Leak is always the agent of this site. Muza only takes over when Leak calls @muza. */
function activeAgentKey() {
  return state.urgentActive && state.urgentAgent === 'muza' ? 'muza' : 'leak'
}

/* Line key of a chat message: Leak (emerald) or Muza (amber). */
function agentKeyOfMessage(message) {
  const role = message.agentRole || (message.fromMikael ? 'muza' : 'leak')
  return role === 'muza' || role === 'mikael' ? 'muza' : 'leak'
}

/* Agent of the reply being typed right now, if any. */
function typingAgent() {
  const typing = state.chatTyping
  if (!typing) return ''
  const message = state.chatMessages[typing.index]
  if (!message || message.role !== 'assistant') return ''
  return agentKeyOfMessage(message)
}

/* Short speaking window for replies that arrive without the typewriter
   (urgent polling): the line vibrates as a voice while the message is read. */
let speakingKey = ''
let speakingTimer = null

function stopAgentSpeaking() {
  if (speakingTimer) {
    clearTimeout(speakingTimer)
    speakingTimer = null
  }
  speakingKey = ''
}

function pulseAgentSpeaking(key, text) {
  if (!key) return
  speakingKey = key
  if (speakingTimer) clearTimeout(speakingTimer)
  const ms = Math.max(2200, Math.min(4200, 1000 + String(text || '').length * 16))
  speakingTimer = setTimeout(() => {
    speakingTimer = null
    speakingKey = ''
    if (document.querySelector('#ot-messages')) paintChat()
  }, ms)
}

/* True while the agent is talking: typing its reply or inside the speech window. */
function agentIsSpeaking(key) {
  if (!key) return false
  return typingAgent() === key || speakingKey === key
}

/* A busy agent first looks like it is thinking (searching for the answer).
   A long wait, or Muza busy with a long task in the urgent chat, turns it
   into executing (tools, searches and longer actions). */
const LONG_BUSY_MS = 6500
let busySince = 0
let busyPhaseTimer = null

function busyPhase() {
  if (state.urgentBusy) return 'executing'
  if (!state.chatBusy) {
    busySince = 0
    return ''
  }
  if (!busySince) busySince = Date.now()
  return Date.now() - busySince >= LONG_BUSY_MS ? 'executing' : 'thinking'
}

function stopBusyPhaseTimer() {
  if (busyPhaseTimer) {
    clearTimeout(busyPhaseTimer)
    busyPhaseTimer = null
  }
}

/* Switches the busy lines' state in place when thinking turns into executing,
   so the line changes behavior without a re-render. */
function markBusyExecuting() {
  busyPhaseTimer = null
  if (!state.chatBusy || busyPhase() !== 'executing') return
  const key = activeAgentKey()
  document.querySelectorAll('.ot-line[data-state="thinking"]').forEach((el) => {
    if (el.getAttribute('data-agent') === key) el.setAttribute('data-state', 'executing')
  })
  const header = document.querySelector('#ot-agent')
  if (header && header.dataset.state === 'thinking') header.dataset.state = 'executing'
}

function startBusyPhaseTimer() {
  stopBusyPhaseTimer()
  busySince = Date.now()
  busyPhaseTimer = setTimeout(markBusyExecuting, LONG_BUSY_MS)
}

/* Live hero mascot. The normal chat and ticket show the active agent of the conversation. */
function mountHeroMascot() {
  const host = document.querySelector('#ot-hero-mascot')
  if (!host) {
    stopHeroMascot()
    return
  }
  const key = activeAgentKey()
  const avatarState = state.chatBusy || state.urgentBusy ? busyPhase() : 'idle'
  if (heroMountedKey === key && heroMountedState === avatarState && host.firstChild) return
  heroMountedKey = key
  heroMountedState = avatarState
  host.innerHTML = agentMascotSVG(key, avatarState, 108)
}

/* Panel header of the public chat: Leak in the normal chat, Muza in the second chat. */
function agentHeaderHTML(agentKey, agentState = 'idle') {
  const key = AGENTS[agentKey] ? agentKey : 'leak'
  const agent = AGENTS[key]
  const waitingLabel = state.urgentNeedsMikael ? t('waitingMikael') : t('waitMuza')
  const live =
    agentState === 'working' || agentState === 'thinking' || agentState === 'executing' || agentState === 'speaking'
      ? t(key === 'muza' ? 'muzaAnalyzing' : 'leakEvaluating')
      : agentState === 'waiting'
        ? waitingLabel
        : ''
  const sub = live || (key === 'muza' ? t('muzaSub') : t('panelSub'))
  const dots = live ? '<span class="ot-live-dots" aria-hidden="true"><i></i><i></i><i></i></span>' : ''
  return `<span class="ot-agent-mark" data-agent="${key}">${mascotSVG(24, key, agentState)}</span>
    <div class="overthinker-title-wrap">
      <h3>${agent.name}</h3>
      <p${live ? ' class="is-live"' : ''}>${dots}${esc(sub)}</p>
    </div>`
}

function paintAgentHeader() {
  const wrap = document.querySelector('#ot-agent')
  if (!wrap) return
  const key = activeAgentKey()
  const busy = state.chatBusy || state.urgentBusy
  const speaking = agentIsSpeaking(key)
  const agentState = busy ? busyPhase() : speaking ? 'speaking' : state.urgentActive && (state.urgentNeedsMikael || state.urgentMuzaPending) ? 'waiting' : 'idle'
  wrap.dataset.agent = key
  wrap.dataset.state = agentState
  wrap.innerHTML = agentHeaderHTML(key, agentState)
  const composer = document.querySelector('#ot-form')
  if (composer) composer.dataset.agent = key
}

/* Only an agent command can animate a handoff. Visitor text never triggers it. */
function isAgentCall(message) {
  return message?.command && (message.content === '@muza' || message.content === '@leak')
}

/* What the active agent is doing now: working, waiting for Mikael, or idle. */
function agentPresenceInfo() {
  const key = activeAgentKey()
  const phase = busyPhase()
  if (phase) {
    return {
      key,
      state: phase,
      label: t(key === 'muza' ? 'muzaAnalyzing' : 'leakEvaluating'),
      visible: true,
    }
  }
  const talker = typingAgent() || speakingKey
  if (talker) {
    return {
      key: talker,
      state: isAgentCall(state.chatMessages.at(-1)) ? 'calling' : 'speaking',
      label: t(talker === 'muza' ? 'muzaAnalyzing' : 'leakEvaluating'),
      visible: true,
    }
  }
  if (state.urgentActive && state.urgentNeedsMikael) {
    return { key: 'muza', state: 'waiting', label: t('waitingMikael'), visible: true }
  }
  if (state.urgentActive && state.urgentMuzaPending) {
    return { key: 'muza', state: 'waiting', label: t('waitMuza'), visible: true }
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
  const mode =
    info.state === 'done' ? 'done' : info.state === 'thinking' || info.state === 'executing' ? 'working' : info.state
  root.hidden = false
  root.dataset.agent = info.key
  root.dataset.mode = mode
  const nameNode = root.querySelector('#ot-companion-name')
  const labelNode = root.querySelector('#ot-companion-state')
  if (nameNode) nameNode.textContent = AGENTS[info.key].name
  if (labelNode) labelNode.textContent = info.label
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
    tile.classList.toggle('is-busy', state.chatBusy || state.urgentBusy)
    tile.classList.toggle('is-waiting', info.state === 'waiting')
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
  urgentMuzaReplied: false,
  urgentMuzaPending: false,
  urgentAgent: 'leak',
  urgentBusy: false,
  urgentNeedsMikael: false,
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

const BOOT_HTML = `<div class="boot" role="status"><p class="boot-mark"><b>$</b> LEAK</p><div class="boot-line" aria-hidden="true"><svg viewBox="0 0 160 28" preserveAspectRatio="none"><path d="M-80 14 Q-70 2 -60 14 Q-50 26 -40 14 Q-30 2 -20 14 Q-10 26 0 14 Q10 2 20 14 Q30 26 40 14 Q50 2 60 14 Q70 26 80 14 Q90 2 100 14 Q110 26 120 14 Q130 2 140 14 Q150 26 160 14 Q170 2 180 14 Q190 26 200 14 Q210 2 220 14 Q230 26 240 14"/></svg></div><p class="boot-note">acordando o leak…</p></div>`

function dismissBoot(boot) {
  if (!boot) return
  app.appendChild(boot)
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce) {
    boot.remove()
    return
  }
  const drop = () => {
    if (boot.isConnected) boot.remove()
  }
  boot.addEventListener('transitionend', (event) => {
    if (event.target === boot && event.propertyName === 'opacity') drop()
  })
  setTimeout(drop, 280)
  requestAnimationFrame(() => boot.classList.add('is-leaving'))
}

let adminCssReady = false
let adminCssLoading = false

function wantsAdminCss() {
  if (!state.user) {
    if (state.health && state.health.adminExists === false) return true
    return onLoginRoute()
  }
  if (onUrgentRoute() && isAdmin()) return false
  return true
}

function render() {
  if (state.ready && wantsAdminCss() && !adminCssReady) {
    if (!adminCssLoading) {
      adminCssLoading = true
      import('./admin.css').catch((error) => {
        console.error('CSS do painel', error)
      }).finally(() => {
        adminCssReady = true
        adminCssLoading = false
        render()
      })
    }
    return
  }
  stopTyping()
  stopUrgentPolling()
  stopUrgentAdminPolling()
  stopHeroMascot()
  stopCompanion()
  stopAgentSpeaking()
  paintedChatTotal = 0
  paintedUrgTotal = 0
  if (!state.ready) {
    if (!app.querySelector('.boot')) app.innerHTML = BOOT_HTML
    return
  }
  const boot = app.querySelector('.boot')
  if (!state.user) {
    state.onLogin = onLoginRoute()
    if (state.health && state.health.adminExists === false) {
      document.documentElement.lang = 'pt-BR'
      document.title = 'Configuração inicial — Leak'
      app.innerHTML = setupHTML()
      bindSetup()
      dismissBoot(boot)
      return
    }
    if (state.onLogin) {
      document.documentElement.lang = 'pt-BR'
      document.title = 'Acesso admin — Leak'
      app.innerHTML = loginHTML()
      bindLogin()
      dismissBoot(boot)
      return
    }
    setPublicMeta()
    app.innerHTML = chatPageHTML()
    bindChatPage()
    dismissBoot(boot)
    return
  } else if (onUrgentRoute() && isAdmin()) {
    document.documentElement.lang = 'pt-BR'
    document.title = 'Chat urgente — Muza'
    app.innerHTML = urgentPageHTML()
    bindUrgentPage()
    dismissBoot(boot)
  } else {
    document.documentElement.lang = 'pt-BR'
    document.title = `${VIEWS[state.view] || 'Painel'} — Leak`
    app.innerHTML = shellHTML()
    bindShell()
    dismissBoot(boot)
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
  const numeric = /^\d+$/.test(String(value))
  return `<div class="stat ${tone || ''}">
    <span class="stat-label">${esc(label)}</span>
    <strong class="stat-value"${numeric ? ` data-count="${esc(value)}"` : ''}>${esc(value)}</strong>
  </div>`
}

/* Count up the dashboard numbers. Keeps the final value when motion is reduced. */
function animateCounts(root) {
  if (!root) return
  const reduce =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  root.querySelectorAll('[data-count]').forEach((node) => {
    const target = Number(node.dataset.count)
    if (reduce || !Number.isFinite(target) || target <= 0) return
    const duration = 700
    const start = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      node.textContent = String(Math.round(target * eased))
      if (t < 1) requestAnimationFrame(tick)
    }
    node.textContent = '0'
    requestAnimationFrame(tick)
  })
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
    animateCounts(stats)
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
      ? `<ul class="admin-items">${activities.slice(0, 6).map((item, index) => activityItemHTML(item, index)).join('')}</ul>`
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

function activityItemHTML(activity, index = 0) {
  const done = activity.status === 'feita'
  const stamp = FMT_SHORT.format(new Date(activity.created_at))
  const due = activity.due_at ? ` · prazo ${FMT_NUM.format(new Date(activity.due_at))}` : ''
  const files = activity.attachments ? ` · ${activity.attachments} anexo(s)` : ''

  return `<li class="${done ? 'done' : ''}" style="animation-delay:${Math.min(index, 12) * 35}ms">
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
        ? `<ul class="admin-items">${state.activities.map((item, index) => activityItemHTML(item, index)).join('')}</ul>`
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
          note: 'Lista só as conversas urgentes pendentes para a Muza: abertas, com a Muza à frente, com @muza do Leak sem resposta ou nova mensagem do visitante depois da resposta da Muza. Conversa devolvida ao Leak com @leak não conta.',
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
            ['all', '1', 'Opcional. Devolve threads e threads_count. Em cada item: thread_id, status, pending (true quando há mensagem do visitante sem resposta humana mikael; leak, muza e sistema não contam), unanswered_count, last_message_at, last_message_role (visitor, mikael, leak, muza, assistente ou sistema) e preview com os primeiros 200 caracteres da última mensagem.'],
          ],
          examples: [
            `curl "${base}/urgent?all=1" ${auth}`,
            `# resposta\n{"threads":[{"thread_id":"ID","status":"open","pending":false,"unanswered_count":0,"last_message_at":"2026-12-22T12:05:00.000Z","last_message_role":"mikael","preview":"Oi! Já estou vendo aqui."}],"threads_count":1}`,
          ],
        },
        {
          method: 'GET',
          path: '/urgent?id=ID',
          note: 'Lê as mensagens da conversa urgente (até 50, em ordem). Cada mensagem tem id, role (visitor, leak, muza, mikael, sistema ou assistente) e content.',
          params: [['id', 'uuid', 'Id da conversa (thread_id). Devolve thread { id, status } e messages [{ id, role, content, created_at }].']],
          examples: [`curl "${base}/urgent?id=ID" ${auth}`],
        },
        {
          method: 'POST',
          path: '/urgent-claim',
          note: 'Reivindica uma pendência da Muza de forma atômica. Só um verificador vence e recebe claim_token (vale 3 minutos); quem perde recebe 409 e não responde.',
          params: [
            ['thread_id', 'uuid', 'Obrigatório. Id da conversa urgente.'],
            ['trigger_message_id', 'inteiro', 'Obrigatório. Id da mensagem que gerou a pendência: o @muza do Leak ou a última mensagem do visitante depois dele.'],
            ['worker_id', 'texto', 'Opcional. Identificação do verificador.'],
          ],
          examples: [
            `curl -X POST ${base}/urgent-claim \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"thread_id":"ID","trigger_message_id":123,"worker_id":"vigia-1"}'`,
            `# venceu\n{"ok":true,"claimed":true,"claim_token":"...","expires_at":"..."}`,
          ],
        },
        {
          method: 'POST',
          path: '/urgent',
          note: 'Responde como Muza/Mikael. Aceita claim_token e/ou idempotency_key (ou cabeçalho Idempotency-Key): post repetido com a mesma chave devolve 200 duplicate e não cria outra mensagem nem outro @leak. O visitante recebe pelo polling do chat. A conversa precisa estar aberta.',
          params: [
            ['thread_id', 'uuid', 'Obrigatório. Id da conversa urgente.'],
            ['content', 'texto', 'Obrigatório. Texto da resposta, até 2000 caracteres. @leak devolve ao Leak; @mikael chama o Mikael.'],
            ['claim_token', 'texto', 'Opcional. Token recebido em POST /urgent-claim. Sem idempotency_key, a chave sai de thread_id + trigger_message_id.'],
            ['trigger_message_id', 'inteiro', 'Opcional. Id da mensagem de acionamento, para derivar a idempotency-key.'],
            ['idempotency_key', 'texto', 'Opcional. Chave de idempotência. Também aceita no cabeçalho Idempotency-Key.'],
          ],
          examples: [
            `curl -X POST ${base}/urgent \\\n  ${auth} \\\n  -H "Content-Type: application/json" \\\n  -d '{"thread_id":"ID","content":"Oi! Já estou vendo aqui.","claim_token":"TOKEN"}'`,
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
      <form id="urgent-limit-form" class="form-grid admin-list urgent-limit-form" novalidate>
        <label class="field">Comandos /carcosa por hora
          <input id="urgent-limit" type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="2" autocomplete="off" />
        </label>
        <p class="hint">Quantas vezes cada visitante pode usar o comando /carcosa em uma hora. O novo valor vale a partir do próximo comando.</p>
        <p class="form-error" id="urgent-limit-error" role="alert" hidden></p>
        <p class="form-success" id="urgent-limit-success" role="status" aria-live="polite" hidden></p>
        <button class="btn primary" type="submit" id="urgent-limit-submit">Salvar limite</button>
      </form>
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
  loadUrgentLimit(token)
  loadMembers(token)
  loadKeys(token)

  const limitForm = document.querySelector('#urgent-limit-form')
  limitForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const input = document.querySelector('#urgent-limit')
    const error = document.querySelector('#urgent-limit-error')
    const success = document.querySelector('#urgent-limit-success')
    error.hidden = true
    success.hidden = true

    try {
      const data = await callApi('/api/admin/urgent-limit', token, {
        method: 'POST',
        body: JSON.stringify({ limit: input.value.trim() }),
      })
      input.value = String(data.limit)
      success.textContent = `Limite atualizado para ${data.limit} comando(s) por hora.`
      success.hidden = false
    } catch (err) {
      showError(error, err.message)
    }
  })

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

async function loadUrgentLimit(token) {
  const input = document.querySelector('#urgent-limit')
  const error = document.querySelector('#urgent-limit-error')
  if (!input) return
  try {
    const data = await callApi('/api/admin/urgent-limit', token)
    input.value = String(data.limit)
  } catch (err) {
    showError(error, err.message)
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

function noteItemHTML(note, index = 0) {
  const stamp = FMT_SHORT.format(new Date(note.updated_at || note.created_at))
  const full = String(note.body || '').replace(/\s+/g, ' ').trim()
  const preview = full.slice(0, 90)
  const more = full.length > 90 ? '…' : ''
  return `<li style="animation-delay:${Math.min(index, 12) * 35}ms">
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
        ? `<ul class="admin-items">${state.notes.map((note, index) => noteItemHTML(note, index)).join('')}</ul>`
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

function audioToggleHTML() {
  const label = audioEnabled ? t('audioOn') : t('audioOff')
  return `<button type="button" class="ot-audio-toggle${audioEnabled ? '' : ' is-muted'}" id="ot-audio-toggle" aria-pressed="${audioEnabled}" title="${esc(label)}" aria-label="${esc(label)}">${icon(audioEnabled ? 'volumeOn' : 'volumeOff')}</button>`
}

function paintAudioToggle() {
  const button = document.querySelector('#ot-audio-toggle')
  if (!button) return
  const label = audioEnabled ? t('audioOn') : t('audioOff')
  button.classList.toggle('is-muted', !audioEnabled)
  button.setAttribute('aria-pressed', String(audioEnabled))
  button.title = label
  button.setAttribute('aria-label', label)
  button.innerHTML = icon(audioEnabled ? 'volumeOn' : 'volumeOff')
}

function paintThemeToggle() {
  const button = document.querySelector('#ot-theme-toggle')
  if (!button) return
  const light = document.documentElement.dataset.theme === 'light'
  const label = t(light ? 'themeDark' : 'themeLight')
  button.title = label
  button.setAttribute('aria-label', label)
  button.innerHTML = icon(light ? 'moon' : 'sun')
}

document.addEventListener('leak-theme-change', paintThemeToggle)

function langSwitchHTML() {
  return `<div class="ot-rail-tools">
            <div class="ot-lang-switch" role="group" aria-label="${esc(t('langAria'))}">
              ${LANGS.map(
                (code) =>
                  `<button type="button" data-lang="${code}" class="${lang === code ? 'active' : ''}" aria-pressed="${lang === code}">${code.toUpperCase()}</button>`,
              ).join('')}
            </div>
            <button type="button" class="ot-theme-toggle" id="ot-theme-toggle"></button>
            ${audioToggleHTML()}
            <a class="ot-home-link" href="https://datazeromi.vercel.app" title="${esc(t('home'))}" aria-label="${esc(t('home'))}">${icon('home')}</a>
          </div>`
}

/* Switch between Portuguese and English on the public page. */
function setLang(next) {
  if (!LANGS.includes(next) || next === lang || state.chatBusy) return
  stopTyping()
  stopAgentSpeaking()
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
  state.urgentMuzaReplied = false
  state.urgentMuzaPending = false
  state.urgentAgent = 'leak'
  state.urgentBusy = false
  state.urgentNeedsMikael = false
  render()
  if (!state.chatEnabled) {
    loadChatStatus().then((changed) => {
      if (changed) render()
    })
  }
}

function chatHeroHTML() {
  const key = activeAgentKey()
  const starters = t('starters')
  const starterButtons = Array.isArray(starters) && starters.length
    ? `<div class="ot-starters" role="group" aria-label="${esc(t('startersAria'))}">
        ${starters
          .map(
            (item, index) =>
              `<button type="button" class="ot-starter" data-starter="${index}"><span class="ot-starter-prompt" aria-hidden="true">&gt;</span><span class="ot-starter-label">${esc(item.label)}</span><span class="ot-starter-arrow" aria-hidden="true"></span></button>`,
          )
          .join('')}
      </div>
      <p class="ot-start-hint">${esc(t('startHint'))}</p>`
    : ''
  const heroSub = String(t('heroSub') || '')
  const heroCut = heroSub.indexOf('. ')
  const heroLead = heroCut < 0 ? heroSub : heroSub.slice(0, heroCut + 1)
  const heroRest = heroCut < 0 ? '' : heroSub.slice(heroCut + 2)
  return `
  <div class="overthinker-hero ot-start${startIntroPlayed ? '' : ' is-enter'}" data-agent="${key}">
    <span class="ot-start-glow" aria-hidden="true"></span>
    <p class="ot-start-status"><i class="ot-start-status-dot" aria-hidden="true"></i><span>${esc(t('heroStatusIdle'))}</span></p>
    <p class="overthinker-hero-sub"><span class="ot-start-lead">${esc(heroLead)}</span>${heroRest ? `<span class="ot-start-rest">${esc(heroRest)}</span>` : ''}</p>
    ${starterButtons}
    <p class="ot-start-urgent">${esc(t('startUrgent'))}</p>
  </div>`
}

function chatMsgHTML(message, index, isNew = false) {
  const agentRole = message.agentRole || (message.fromMikael ? 'muza' : 'leak')
  const mascotKey = agentKeyOfMessage(message)
  const isLatest = index === state.chatMessages.length - 1
  // Agent handoff command typed in the chat: leak@nb:~$ @muza / muza@nb:~$ @leak
  if (message.command) {
    const commandSpeaking = isLatest && agentIsSpeaking(mascotKey)
    const commandState = !commandSpeaking ? 'idle' : isAgentCall(message) ? 'calling' : 'speaking'
    return `<div class="ot-cmd${isNew && commandSpeaking ? ' is-new' : ''}" data-agent="${mascotKey}" data-role="command" data-line-slot="cmd-${index}">
      <span class="ot-cmd-mascot">${mascotSVG(22, mascotKey, commandState)}</span>
      <span class="ot-cmd-line">
        <span class="ot-cmd-prompt"><b>${mascotKey}</b>@nb:~$</span>
        <span class="ot-cmd-text">${esc(message.content)}</span>
        <span class="ot-cmd-caret" aria-hidden="true"></span>
      </span>
    </div>`
  }
  if (message.systemNotice) {
    return `<div class="ot-sys-note" role="note"><span class="ot-sys-dot" aria-hidden="true"></span>${esc(message.content)}</div>`
  }
  const isBot = message.role === 'assistant'
  const fromAssistente = Boolean(message.fromAssistente)
  const who = !isBot ? 'visitor' : agentRole === 'mikael' || agentRole === 'muza' ? 'muza' : t('triageLabel')
  const prompt = `<span class="ot-msg-prompt" aria-hidden="true"><b>${who}</b>@nb:~$</span>`
  const typing = Boolean(state.chatTyping && state.chatTyping.index === index)
  const speaking = typing || (isLatest && agentIsSpeaking(mascotKey))
  let body
  if (isBot && typing) {
    body = `<p class="ot-type-line"><span data-type="1">${esc(state.chatTyping.shown)}</span><span class="ot-type-caret" aria-hidden="true"></span></p>`
  } else if (isBot) {
    body = mdHTML(message.content)
  } else {
    body = `<p class="ot-type-line">${esc(message.content).replace(/\n/g, '<br>')}</p>`
  }
  const badge = isBot && message.registered
    ? `      <span class="overthinker-tool-badge">${esc(message.scheduled ? t('badgeScheduled') : t('badgeRegistered'))}</span>`
    : ''
  const enter = isNew && !typing ? ' msg-enter' : ''
  const enterStyle = enter ? ` style="animation-delay:${Math.min(index, 8) * 35}ms"` : ''
  const agentCls = isBot ? (mascotKey === 'muza' ? ' muza' : ' leak') : ''
  const cls = `overthinker-msg ${isBot ? 'assistant' : 'user'}${agentCls}${fromAssistente ? ' assistente' : ''}${enter}`
  if (!isBot) return `<div class="${cls}"${enterStyle}>${prompt}<div class="ot-msg-body">${body}</div>${badge}</div>`
  const lineState = typing ? 'typing' : speaking ? 'speaking' : 'idle'
  const mascot = `<span class="ot-msg-mascot${speaking ? ' is-speaking' : ''}" data-line-slot="msg-${index}">${mascotSVG(26, mascotKey, lineState)}</span>`
  return `<div class="${cls} has-mascot" data-agent="${mascotKey}"${enterStyle}>${mascot}<div class="ot-msg-main">${prompt}<div class="ot-msg-body">${body}</div>${badge}</div></div>`
}

function chatHistoryHTML() {
  const hasUser = state.chatMessages.some((item) => item.role === 'user')
  if (!hasUser) return chatHeroHTML()
  const busyAgent = activeAgentKey()
  const busy = state.chatBusy || state.urgentBusy
  const busyLabel = busyAgent === 'muza' ? t('muzaAnalyzing') : t('leakEvaluating')
  const busyState = busy ? busyPhase() : 'idle'
  const waitingMuza = state.urgentActive && !busy && (state.urgentNeedsMikael || state.urgentMuzaPending)
  const waitingLabel = state.urgentNeedsMikael ? t('waitingMikael') : t('waitMuza')
  return [
    ...state.chatMessages.map((message, index) => chatMsgHTML(message, index, index >= paintedChatTotal)),
    busy
      ? `<div class="overthinker-thinking" data-agent="${busyAgent}">
          <span class="overthinker-thinking-mascot" data-line-slot="activity">${mascotSVG(26, busyAgent, busyState)}</span>
          <div class="overthinker-thinking-body">
            <span class="ot-msg-prompt" aria-hidden="true"><b>${busyAgent}</b>@nb:~$</span>
            <span class="overthinker-thinking-line">
              <span class="overthinker-thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>
              <span>${esc(busyLabel)}</span>
              <span class="ot-type-caret" aria-hidden="true"></span>
            </span>
          </div>
        </div>`
      : waitingMuza
        ? `<div class="overthinker-thinking" data-agent="muza">
          <span class="overthinker-thinking-mascot" data-line-slot="activity">${mascotSVG(26, 'muza', 'waiting')}</span>
          <div class="overthinker-thinking-body">
            <span class="ot-msg-prompt" aria-hidden="true"><b>muza</b>@nb:~$</span>
            <span class="overthinker-thinking-line">
              <span class="overthinker-thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>
              <span>${esc(waitingLabel)}</span>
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

function paintAgentNote() {
  const note = document.querySelector('#ot-agent-note')
  if (!note) return
  if (!state.urgentActive) {
    note.hidden = true
    note.innerHTML = ''
    return
  }
  const agent = activeAgentKey()
  const busy = state.chatBusy || state.urgentBusy
  const speaking = !busy && agentIsSpeaking(agent)
  const stateName = busy ? busyPhase() : speaking ? 'speaking' : agent === 'muza' && (state.urgentNeedsMikael || state.urgentMuzaPending) ? 'waiting' : 'idle'
  note.hidden = false
  note.dataset.agent = agent
  note.innerHTML = `<span class="ot-agent-note-mascot">${mascotSVG(22, agent, stateName)}</span><span>${esc(agent === 'muza' ? t('noteMuza') : t('noteLeak'))}</span>`
}

function paintChat() {
  const list = document.querySelector('#ot-messages')
  if (!list) return
  list.innerHTML = chatHistoryHTML()
  paintedChatTotal = state.chatMessages.length
  const hasUser = state.chatMessages.some((item) => item.role === 'user')
  if (!hasUser && list.closest('.ot-page')) startIntroPlayed = true
  const reset = document.querySelector('#ot-reset')
  if (reset) reset.hidden = !hasUser
  const pill = document.querySelector('#ot-urgent-pill')
  if (pill) pill.hidden = !state.urgentActive
  paintAgentHeader()
  paintAgentNote()
  mountHeroMascot()
  syncAgentPresence()
  if (!hasUser) {
    list.scrollTop = 0
    if (list.closest('.ot-page')) window.scrollTo(0, 0)
    return
  }
  scrollChatToEnd()
  // Scroll again after the layout settles, so the latest activity stays in view.
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (list.isConnected) scrollChatToEnd()
    })
  }
}

/* The public chat scrolls with the page; the admin ticket scrolls in its own box. */
function scrollChatToEnd() {
  const list = document.querySelector('#ot-messages')
  if (!list) return
  if (list.closest('.ot-page')) {
    window.scrollTo(0, document.documentElement.scrollHeight)
    return
  }
  list.scrollTop = list.scrollHeight
}

function chatNearEnd(list) {
  if (list.closest('.ot-page')) {
    return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 180
  }
  return list.scrollHeight - list.scrollTop - list.clientHeight < 120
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
    if (list && chatNearEnd(list)) {
      scrollChatToEnd()
    }
    if (pos >= full.length) {
      stopTyping()
      markAgentDone(activeAgentKey())
      paintChat()
      playSound('done')
    }
  }, 16)
}

async function sendVisitor(question) {
  const text = String(question || '').trim()
  if (!text || state.chatBusy) return

  state.chatBusy = true
  startBusyPhaseTimer()
  state.chatError = ''
  state.chatMessages.push({ role: 'user', content: text.slice(0, 800) })
  saveChatMessages()
  playSound('send')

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
    const messageId = Number(data.message_id) || 0
    const replyMessageId = Number(data.reply_message_id) || 0
    const commandMessageId = Number(data.command_message_id) || 0
    const agentRole = data.agentRole || data.agent || (data.assistente ? 'leak' : 'leak')
    if (data.token) saveUrgentToken(data.token)
    if (data.urgent) {
      state.urgentActive = !data.closed
      state.urgentAgent = data.active_agent === 'muza' ? 'muza' : 'leak'
      state.urgentBusy = false
      state.urgentNeedsMikael = Boolean(data.needs_mikael)
      if (typeof data.muza_pending === 'boolean') state.urgentMuzaPending = Boolean(data.muza_pending)
      if (data.activated) state.urgentMuzaReplied = false
      if (data.muza_replied) state.urgentMuzaReplied = true
      if (messageId > state.urgentSeen) state.urgentSeen = messageId
      if (replyMessageId > state.urgentSeen) state.urgentSeen = replyMessageId
      if (commandMessageId > state.urgentSeen) state.urgentSeen = commandMessageId
    }
    // A poll that was already in flight can deliver these same messages first.
    // Each bubble carries the id of its own row, so the reply and the command
    // never show up twice.
    const replyUrgentId = data.urgent ? replyMessageId || undefined : undefined
    let replyIndex = -1
    if (reply) {
      const existingReply = replyUrgentId
        ? state.chatMessages.find((item) => item.urgentId === replyUrgentId && !item.command && !item.systemNotice)
        : null
      if (existingReply) {
        if (data.activated) existingReply.content = reply
        replyIndex = state.chatMessages.indexOf(existingReply)
      } else {
        replyIndex = state.chatMessages.length
        state.chatMessages.push({
          role: 'assistant',
          content: reply,
          agentRole,
          registered: Boolean(data.registered),
          scheduled: Boolean(data.scheduled),
          fromAssistente: Boolean(data.assistente),
          urgentId: replyUrgentId,
        })
      }
    } else if (!data.urgent) {
      state.chatMessages.push({ role: 'assistant', content: t('fallbackReply') })
    }
    // Command typed by the agent in the chat: @muza (Leak calls Muza) or @leak (Muza returns).
    if (data.command) {
      const commandUrgentId = data.urgent ? commandMessageId || undefined : undefined
      const hasCommand = Boolean(commandUrgentId) && state.chatMessages.some((item) => item.urgentId === commandUrgentId)
      if (!hasCommand) {
        state.chatMessages.push({
          role: 'assistant',
          content: data.command,
          command: true,
          agentRole,
          urgentId: commandUrgentId,
        })
      }
      pulseAgentSpeaking(agentKeyOfMessage({ agentRole }), data.command)
    }
    if (data.closed) {
      state.chatMessages.push({ role: 'assistant', content: t('urgentClosed'), systemNotice: true })
      state.urgentActive = false
      state.urgentAgent = 'leak'
      state.urgentBusy = false
      state.urgentNeedsMikael = false
      state.urgentMuzaPending = false
    }
    saveChatMessages()
    stopBusyPhaseTimer()
    state.chatBusy = false
    markAgentDone(activeAgentKey())
    if (data.command) playSound('command')
    else if (data.closed) playSound('notice')
    else if (data.urgent && data.activated) playSound('ticket')
    else if (reply) playSound('reply')
    const liveButton = document.querySelector('#ot-send')
    if (liveButton) liveButton.disabled = false
    announce(reply || '')
    if (reply && replyIndex >= 0) {
      if (String(reply).length > 1600) pulseAgentSpeaking(agentKeyOfMessage({ agentRole }), reply)
      startTyping(replyIndex)
    } else {
      if (!reply && !data.command && !data.closed) pulseAgentSpeaking('leak', t('fallbackReply'))
      paintChat()
    }
    if (data.urgent && !data.closed) pollUrgentOnce()
  } catch (err) {
    stopBusyPhaseTimer()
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
    playSound('error')
    paintChat()
    announce(state.chatError)
  } finally {
    stopBusyPhaseTimer()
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
        <div class="ot-rail-right">
          ${langSwitchHTML()}
        </div>
      </header>
      ${state.notice ? `<p class="form-success ot-notice">${esc(state.notice)}</p>` : ''}
      <section class="ot-panel" id="ot-panel" aria-label="${esc(t('chatAria'))}">
        <div class="ot-body">
          <header class="overthinker-header">
            <div class="overthinker-brand" id="ot-agent" data-agent="${activeAgentKey()}">${agentHeaderHTML(activeAgentKey())}</div>
            <div class="overthinker-header-actions">
              <span class="overthinker-tool-badge ot-urgent-pill" id="ot-urgent-pill"${state.urgentActive ? '' : ' hidden'}>${esc(t('urgentPill'))}</span>
              <button type="button" class="overthinker-icon-btn" id="ot-token-btn" title="${esc(t('tokenButton'))}" aria-label="${esc(t('tokenButton'))}">${icon('key')}</button>
              <button type="button" class="overthinker-icon-btn" id="ot-reset" title="${esc(t('reset'))}" aria-label="${esc(t('reset'))}" hidden>${icon('refresh')}</button>
            </div>
          </header>
          <div class="ot-agent-note" id="ot-agent-note" hidden></div>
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
          <form class="ot-composer" id="ot-form" data-agent="${activeAgentKey()}">
            <div class="ot-composer-inner">
              <div class="ot-composer-line">
                <span class="ot-composer-prompt" aria-hidden="true"><b>visitor</b>@nb:~$</span>
                <textarea id="ot-input" rows="1" maxlength="800" placeholder="${esc(t('inputPlaceholder'))}" aria-label="${esc(t('inputAria'))}"></textarea>
                <button type="submit" class="ot-composer-send" id="ot-send" aria-label="${esc(t('sendAria'))}"><span class="ot-composer-key">${esc(t('sendLabel'))}</span>${icon('up')}</button>
              </div>
              <p class="ot-composer-hint">${esc(t('composerHint'))}</p>
            </div>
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
      stopAgentSpeaking()
      playSound('reset')
      state.chatMessages = [initialMessage()]
      state.chatError = ''
      stopBusyPhaseTimer()
      state.chatBusy = false
      state.urgentActive = false
      state.urgentSeen = 0
      state.urgentMuzaReplied = false
      state.urgentMuzaPending = false
      state.urgentAgent = 'leak'
      state.urgentBusy = false
      state.urgentNeedsMikael = false
      clearUrgentToken()
      newConversationId()
      saveChatMessages()
      startIntroPlayed = false
      render()
    })
  }

  const start = document.querySelector('.ot-start')
  if (start) {
    start.addEventListener('click', (event) => {
      const button = event.target && event.target.closest ? event.target.closest('[data-starter]') : null
      if (!button || !start.contains(button)) return
      const starters = t('starters')
      const item = Array.isArray(starters) ? starters[Number(button.dataset.starter)] : null
      if (item && item.text) sendVisitor(item.text)
    })
  }

  document.querySelectorAll('.ot-lang-switch [data-lang]').forEach((button) => {
    button.addEventListener('click', () => setLang(button.dataset.lang))
  })

  paintThemeToggle()
  document.querySelector('#ot-theme-toggle')?.addEventListener('click', window.toggleLeakTheme)

  const audioBtn = document.querySelector('#ot-audio-toggle')
  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      audioEnabled = !audioEnabled
      saveAudioPref()
      paintAudioToggle()
      if (audioEnabled) playSound('toggle')
    })
  }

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
    const snapshot = () =>
      `${state.urgentActive}|${state.urgentAgent}|${state.urgentBusy}|${state.urgentNeedsMikael}|${state.urgentMuzaReplied}|${state.urgentMuzaPending}`
    const before = snapshot()
    const wasActive = state.urgentActive
    if (urgent.active) state.urgentActive = true
    state.urgentAgent = urgent.active_agent === 'muza' ? 'muza' : 'leak'
    const wasUrgentBusy = state.urgentBusy
    state.urgentNeedsMikael = Boolean(urgent.needs_mikael)
    state.urgentBusy = Boolean(urgent.agent_busy) && Boolean(urgent.active)
    if (!wasUrgentBusy && state.urgentBusy) playSound('think')
    if (typeof urgent.muza_replied === 'boolean') state.urgentMuzaReplied = Boolean(urgent.muza_replied)
    if (typeof urgent.muza_pending === 'boolean') state.urgentMuzaPending = Boolean(urgent.muza_pending)
    let added = false
    let lastText = ''
    let lastAgent = ''
    let lastKind = 'reply'
    for (const msg of urgent.messages || []) {
      const id = Number(msg.id) || 0
      if (id > state.urgentSeen) state.urgentSeen = id
      if (!id || msg.role === 'visitor') continue
      if (state.chatMessages.some((item) => item.urgentId === id)) continue
      const content = String(msg.content || '')
      if (!content) continue
      const agentRole = msg.role === 'muza' || msg.role === 'mikael' ? 'muza' : 'leak'
      if (msg.kind === 'comando') {
        state.chatMessages.push({ role: 'assistant', content, command: true, agentRole, urgentId: id })
        lastKind = 'command'
      } else if (msg.role === 'sistema' || msg.kind === 'aviso') {
        state.chatMessages.push({ role: 'assistant', content, systemNotice: true, urgentId: id })
        lastKind = 'notice'
      } else {
        state.chatMessages.push({
          role: 'assistant',
          content,
          agentRole,
          fromAssistente: msg.role === 'assistente' || undefined,
          urgentId: id,
        })
        lastKind = 'reply'
      }
      lastText = content
      lastAgent = agentRole
      added = true
    }
    if (!urgent.active && urgent.status === 'closed' && wasActive) {
      state.urgentActive = false
      state.urgentAgent = 'leak'
      state.urgentBusy = false
      state.urgentNeedsMikael = false
      state.urgentMuzaReplied = false
      state.urgentMuzaPending = false
      state.chatMessages.push({ role: 'assistant', content: t('urgentClosed'), systemNotice: true })
      added = true
      lastKind = 'notice'
    }
    if (urgent.status === 'none' && wasActive) {
      state.urgentActive = false
      state.urgentBusy = false
      state.urgentAgent = 'leak'
      state.urgentMuzaPending = false
    }
    if (added) {
      saveChatMessages()
      playSound(lastKind)
      if (lastText) {
        if (lastAgent) {
          markAgentDone(lastAgent === 'mikael' || lastAgent === 'muza' ? 'muza' : 'leak')
          if (lastKind === 'reply' || lastKind === 'command') {
            pulseAgentSpeaking(agentKeyOfMessage({ agentRole: lastAgent }), lastText)
          }
        }
        announce(lastText)
      }
      paintChat()
      scrollChatToEnd()
    } else if (snapshot() !== before) {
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
    stopAgentSpeaking()
    saveUrgentToken(data.token || token)
    const list = Array.isArray(data.messages) ? data.messages : []
    let seen = 0
    const mapped = list.map((msg) => {
      const content = String(msg.content || '')
      if (msg.role === 'visitor') return { role: 'user', content }
      const id = Number(msg.id) || 0
      if (id > seen) seen = id
      const agentRole = msg.role === 'muza' || msg.role === 'mikael' ? 'muza' : 'leak'
      if (msg.kind === 'comando') {
        return { role: 'assistant', content, command: true, agentRole, urgentId: id || undefined }
      }
      if (msg.role === 'sistema' || msg.kind === 'aviso') {
        return { role: 'assistant', content, systemNotice: true, urgentId: id || undefined }
      }
      return {
        role: 'assistant',
        content,
        agentRole,
        fromAssistente: msg.role === 'assistente' || undefined,
        urgentId: id || undefined,
      }
    })
    state.chatMessages = mapped.length ? mapped : [initialMessage()]
    state.urgentSeen = seen
    state.urgentActive = data.active === true || data.status === 'open'
    state.urgentMuzaReplied = Boolean(data.muza_replied)
    state.urgentMuzaPending = Boolean(data.muza_pending)
    state.urgentAgent = data.active_agent === 'muza' ? 'muza' : 'leak'
    state.urgentNeedsMikael = Boolean(data.needs_mikael)
    state.urgentBusy = false
    state.chatError = ''
    state.chatBusy = false
    if (!state.urgentActive) {
      state.urgentAgent = 'leak'
      state.chatMessages.push({ role: 'assistant', content: t('urgentClosed'), systemNotice: true })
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
            <textarea id="urg-input" rows="1" maxlength="2000" placeholder="Resposta da Muza (use @leak para devolver ao Leak)"></textarea>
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
    .map((thread, index) => {
      const active = thread.id === state.urgSelected
      const preview = String(thread.last_content || '').replace(/\s+/g, ' ').slice(0, 90)
      const unread = thread.unread ? ` <span class="urg-unread">${thread.unread}</span>` : ''
      const agentTag = thread.active_agent === 'muza' ? 'Muza à frente' : 'Leak à frente'
      const called = thread.needs_mikael ? ' · Mikael chamado' : ''
      return `<button type="button" class="urg-thread${active ? ' active' : ''}" data-urg-thread="${esc(thread.id)}"${active ? ' aria-current="true"' : ''} style="animation-delay:${Math.min(index, 10) * 35}ms">
        <span class="urg-thread-top">
          <strong>${thread.lang === 'en' ? 'Inglês' : 'Português'}${unread}</strong>
          <span class="badge ${thread.status === 'open' ? 'ok' : 'neutral'}">${thread.status === 'open' ? 'Aberta' : 'Encerrada'}</span>
        </span>
        <p>${esc(preview || 'Sem mensagens')}</p>
        <small>${esc(agentTag + called)} · ${esc(urgTime(thread.updated_at))}</small>
      </button>`
    })
    .join('')
}

function selectUrgThread(id) {
  if (!id) return
  if (state.urgSelected !== id) {
    state.urgSelected = id
    paintedUrgTotal = 0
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
  const frontKey = thread && thread.active_agent === 'muza' ? 'muza' : 'leak'
  const title = thread ? `Ticket urgente · ${thread.lang === 'en' ? 'inglês' : 'português'}` : 'Ticket urgente'
  const meta = thread
    ? `${urgTime(thread.created_at)} · ${frontKey === 'muza' ? 'Muza' : 'Leak'} à frente${thread.needs_mikael ? ' · Mikael chamado (@mikael)' : ''}`
    : 'carregando...'
  head.innerHTML = `
    <div class="overthinker-brand" data-agent="${frontKey}" data-state="${open ? 'idle' : 'waiting'}">
      <span class="ot-agent-mark" data-agent="${frontKey}">${mascotSVG(20, frontKey, open ? 'idle' : 'waiting')}</span>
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
  state.urgMessages.forEach((msg, index) => {
    const enter = index >= paintedUrgTotal ? ' msg-enter' : ''
    const enterStyle = enter ? ` style="animation-delay:${Math.min(index, 8) * 35}ms"` : ''
    if (msg.kind === 'comando') {
      const cmdAgent = msg.role === 'muza' || msg.role === 'mikael' ? 'muza' : 'leak'
      parts.push(`<div class="ot-cmd${enter ? ' is-new' : ''}" data-agent="${cmdAgent}">
        <span class="ot-cmd-mascot">${mascotSVG(20, cmdAgent, 'idle')}</span>
        <span class="ot-cmd-line"><span class="ot-cmd-prompt"><b>${cmdAgent}</b>@nb:~$</span> <span class="ot-cmd-text">${esc(msg.content)}</span></span>
      </div>`)
      return
    }
    const isMikael = msg.role === 'mikael'
    const isMuza = msg.role === 'muza' || isMikael
    const isLeak = msg.role === 'leak' || msg.role === 'assistente'
    const who = isMuza ? 'muza' : isLeak ? 'leak' : msg.role === 'visitor' ? 'visitante' : 'sistema'
    const prompt = `<span class="ot-msg-prompt" aria-hidden="true"><b>${who}</b>@nb:~$ <span class="urg-msg-time">${esc(urgTime(msg.created_at))}</span></span>`
    const content = isMikael || isMuza || isLeak
      ? mdHTML(String(msg.content || ''))
      : `<p class="ot-type-line">${esc(String(msg.content || '')).replace(/\n/g, '<br>')}</p>`
    const cls = isMuza ? 'assistant mikael' : isLeak ? 'assistant assistente' : 'user'
    if (msg.role === 'visitor') {
      parts.push(`<div class="overthinker-msg ${cls}${enter}"${enterStyle}>${prompt}<div class="ot-msg-body">${content}</div></div>`)
    } else {
      const mascotKey = isMuza ? 'muza' : 'leak'
      const mascot = `<span class="ot-msg-mascot">${mascotSVG(26, mascotKey, 'idle')}</span>`
      parts.push(`<div class="overthinker-msg ${cls} has-mascot${enter}" data-agent="${mascotKey}"${enterStyle}>${mascot}<div class="ot-msg-main">${prompt}<div class="ot-msg-body">${content}</div></div></div>`)
    }
  })
  paintedUrgTotal = state.urgMessages.length
  if (!state.urgMessages.length) parts.push('<p class="hint">Sem mensagens ainda.</p>')
  if (state.urgError) parts.push(`<p class="form-error" role="alert">${esc(state.urgError)}</p>`)
  list.innerHTML = parts.join('')
  input.disabled = !open
  send.disabled = !open
  input.placeholder = open ? 'Resposta da Muza (use @leak para devolver ao Leak)' : 'Conversa encerrada. Reabra para responder.'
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
init()
