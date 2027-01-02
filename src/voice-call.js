import { callApi } from './api.js'
import { narrator, tones, holdMusic, isMuzaMessage } from './call-audio.js'
import { microphone } from './call-mic.js'
import { greeting, callEvent, audioMime, maxSeconds } from '../shared/voice.js'
import { playbackEcho, callSummary, needsReview } from './call-transcript.js'
import './voice-call.css'

const copy = {
  pt: {
    call: 'Ligar para o Leak', privacy: 'Sua fala será transcrita pela Groq e enviada ao chat. O site não guarda o áudio.',
    ring: 'Chamando', connect: 'Conectando', welcome: 'Leak atendeu', calling: 'Chamando a Muza',
    waiting: 'Aguardando a Muza', mikael: 'Aguardando o Mikael', joined: 'Muza entrou na chamada',
    listen: 'Ouvindo', hearing: 'Captando sua voz', talking: 'Falando', working: 'Pensando',
    still: 'Você ainda está aí? Pode falar quando quiser.',
    reconnect: 'Reconectando', unstable: 'Conexão instável. Retomaremos automaticamente. Você também pode digitar.',
    unsent: 'Não foi possível confirmar o envio. Confira o chat antes de repetir.',
    missed: 'Parte da fala ficou indisponível. A mensagem está no chat.',
    expired: 'A sessão de voz expirou. Continue por texto ou ligue novamente.',
    transcribe: 'Transcrevendo', sent: 'Enviado',
    mic: 'Silenciar microfone', unmute: 'Ativar microfone', muted: 'Microfone desligado',
    sound: 'Desligar som da chamada', audio: 'Ativar som da chamada', cc: 'Legendas', type: 'Digitar no chat',
    back: 'Voltar à voz', end: 'Encerrar chamada', ending: 'Encerrando', ended: 'Chamada encerrada',
    cut: 'Interromper', speak: 'Falar agora', retry: 'Tentar de novo', resume: 'Retomar chamada',
    record: 'Gravar fala', recording: 'Gravando', recorded: 'Gravação pronta', remaining: 'Tempo restante',
    manualHint: 'Faça pausas à vontade. Toque em Enviar quando terminar.',
    readyHint: 'Tempo de gravação atingido. Envie ou descarte esta fala.',
    standby: 'Escuta automática pausada. Toque em Falar agora para gravar.',
    review: 'Você disse',
    submit: 'Enviar', discard: 'Descartar',
    hold: 'Já chamei a Muza. Como as chamadas são novidade, ela pode levar um pouco para atender.',
    denied: 'Microfone indisponível. Confira a permissão ou digite no chat.',
    busyMic: 'Microfone ocupado por outro app. Feche o outro app e tente de novo, ou digite no chat.',
    noDevice: 'Nenhum microfone encontrado. Conecte um microfone ou digite no chat.',
    audioLost: 'Áudio interrompido. Toque em Tentar de novo ou digite no chat.',
    noVoice: 'Não ouvi sua voz. Tente falar de novo ou digite no chat.',
    quiet: 'Se a sua voz estiver baixa, use a gravação manual.',
    failed: 'Não consegui transcrever. Tente falar de novo ou digite no chat.',
    offline: 'Chamada indisponível. Tente mais tarde ou continue por texto.',
    limited: 'Limite de falas atingido. Aguarde alguns minutos antes de tentar de novo.',
    noMic: 'Transcrição indisponível. Continue pelo chat de texto.',
    blocked: 'Som indisponível. Desligue e religue o som ou acompanhe pelas legendas.',
    paused: 'Chamada pausada', pending: 'Aguardando o microfone', text: 'Modo texto',
  },
  en: {
    call: 'Call Leak', privacy: 'Groq will transcribe your speech and send the text to chat. This site does not store audio.',
    ring: 'Ringing', connect: 'Connecting', welcome: 'Leak picked up', calling: 'Calling Muza',
    waiting: 'Waiting for Muza', mikael: 'Waiting for Mikael', joined: 'Muza joined the call',
    listen: 'Listening', hearing: 'Hearing you', talking: 'Speaking', working: 'Thinking',
    still: 'Are you still there? Take your time.',
    reconnect: 'Reconnecting', unstable: 'Connection lost. We’ll reconnect automatically. You can also type.',
    unsent: 'Delivery could not be confirmed. Check the chat before repeating.',
    missed: 'Part of the audio was unavailable. Read the message in chat.',
    expired: 'The voice session expired. Continue by text or call again.',
    transcribe: 'Transcribing', sent: 'Sent',
    mic: 'Mute microphone', unmute: 'Enable microphone', muted: 'Microphone off',
    sound: 'Turn off call sound', audio: 'Enable call sound', cc: 'Captions', type: 'Type in chat',
    back: 'Return to voice', end: 'End call', ending: 'Ending call', ended: 'Call ended',
    cut: 'Interrupt', speak: 'Speak now', retry: 'Try again', resume: 'Resume call',
    record: 'Record a message', recording: 'Recording', recorded: 'Recording ready', remaining: 'Time remaining',
    manualHint: 'Pause as needed. Tap Send when you finish.',
    readyHint: 'Recording limit reached. Send or discard this message.',
    standby: 'Automatic listening is paused. Tap Speak now to record.',
    review: 'Did you say',
    submit: 'Send', discard: 'Discard',
    hold: 'I’ve called Muza. Voice calls are new, so she may take a little longer to pick up.',
    denied: 'Microphone unavailable. Check permission or type in chat.',
    busyMic: 'Microphone is in use by another app. Close it and try again, or type in chat.',
    noDevice: 'No microphone found. Connect a microphone or type in chat.',
    audioLost: 'Audio interrupted. Tap Try again or type in chat.',
    noVoice: 'I didn’t hear your voice. Try speaking again or type in chat.',
    quiet: 'If your voice is quiet, try recording manually.',
    failed: 'Couldn’t transcribe. Try speaking again or type in chat.',
    offline: 'Call unavailable. Try later or continue by text.',
    limited: 'Voice limit reached. Wait a few minutes before trying again.',
    noMic: 'Transcription unavailable. Continue in text chat.',
    blocked: 'Audio unavailable. Toggle sound off and on or follow the captions.',
    paused: 'Call paused', pending: 'Waiting for microphone', text: 'Text mode',
  },
}

const paths = {
  phone: 'M6 3H4a2 2 0 0 0-2 2c1 9 8 16 17 17a2 2 0 0 0 2-2v-3l-5-2-2 2a16 16 0 0 1-7-7l2-2-2-5Z',
  mic: 'M9 6a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0ZM5 11a7 7 0 1 0 14 0M12 18v4',
  sound: 'M3 9h4l5-4v14l-5-4H3ZM16 9q3 3 0 6M19 6q6 6 0 12',
  cc: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM10 10a3 3 0 1 0 0 4M18 10a3 3 0 1 0 0 4',
  type: 'M4 4h16q2 0 2 2v10q0 2-2 2H9l-5 4v-4q-2 0-2-2V6q0-2 2-2ZM7 9h10M7 13h6',
}

function button(action, label, icon = action) {
  return `<button type="button" data-call="${action}" aria-label="${label}" title="${label}">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="${paths[icon]}"/><path class="vc-slash" d="M3 3l18 18"/>
    </svg></button>`
}

export function callButton(lang) {
  return button('start', copy[lang].call, 'phone')
}

export function callPanel(lang) {
  const ui = copy[lang]
  return `<div class="vc-panel" hidden>
    <div class="vc-copy"></div>
    <div class="vc-hint" role="status"></div>
    <div class="vc-actions">
      <button type="button" class="vc-discard" hidden>${ui.discard}</button>
      <span class="vc-remaining" role="timer" aria-label="${ui.remaining}" hidden></span>
      <button type="button" class="vc-action" hidden></button>
    </div>
    <div class="vc-tools">
      <time aria-live="off">00:00</time>
      ${button('mic', ui.mic)}${button('sound', ui.sound)}${button('cc', ui.cc)}${button('type', ui.type)}${button('end', ui.end, 'phone')}
    </div>
  </div><div class="vc-ended" role="status"></div>`
}

function micErrorKind(err) {
  const name = String(err?.name || '')
  if (/NotReadable|TrackStart|Abort/i.test(name)) return 'busyMic'
  if (/NotFound|DevicesNotFound/i.test(name)) return 'noDevice'
  return 'denied'
}

function blobBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result || '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(Error('read'))
    reader.readAsDataURL(blob)
  })
}

async function sniffMime(blob) {
  const known = audioMime(blob.type)
  if (known) return known
  try {
    const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer())
    const text = String.fromCharCode(...head)
    if (text.startsWith('RIFF') && text.slice(8, 12) === 'WAVE') return 'audio/wav'
    if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'audio/webm'
    if (text.startsWith('OggS')) return 'audio/ogg'
    if (text.slice(4, 8) === 'ftyp') return 'audio/mp4'
  } catch { /* fall through */ }
  return ''
}

export function bindCall(page, { lang, state, send, sessionInfo, stage, restore, summarize, reconnect }) {
  const ui = copy[lang]
  const panel = page.querySelector('.vc-panel')
  const form = page.querySelector('#ot-form')
  const input = page.querySelector('#ot-input')
  const clock = panel.querySelector('time')
  const hint = panel.querySelector('.vc-hint')
  const subtitle = panel.querySelector('.vc-copy')
  const action = panel.querySelector('.vc-action')
  const discard = panel.querySelector('.vc-discard')
  const remaining = panel.querySelector('.vc-remaining')
  const ended = page.querySelector('.vc-ended')
  const controls = Object.fromEntries([...page.querySelectorAll('[data-call]')].map(el => [el.dataset.call, el]))
  let call
  let closing
  let noticeTimer

  function enable(name, on, label) {
    const btn = controls[name]
    if (btn.getAttribute('aria-pressed') === String(on) && btn.title === ui[label]) return
    btn.setAttribute('aria-pressed', String(on))
    btn.title = ui[label]
    btn.setAttribute('aria-label', ui[label])
  }

  function finish(immediate = false, notice = ui.ended) {
    const c = call
    if (!c) return
    call = null
    c.abort.abort()
    clearTimeout(c.permissionTimer)
    window.removeEventListener('offline', offline)
    window.removeEventListener('online', reconnect)
    stage.speech(undefined)
    c.manual = c.review = null
    hint.textContent = ''
    c.delivery?.abort()
    c.request?.abort()
    clearInterval(c.tick)
    clearTimeout(c.timer)
    clearTimeout(c.sentTimer)
    clearTimeout(c.reopenTimer)
    c.mic?.close()
    c.voice.destroy()
    c.tones.stop()
    panel.dataset.phase = 'ended'
    panel.dataset.music = 'off'
    panel.dataset.mic = 'off'
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('pagehide', hide)
    panel.hidden = true
    page.classList.remove('in-call', 'vc-text')
    form.hidden = false
    if (c.ready) {
      const summary = callSummary(state.chatMessages.slice(c.first), lang)
      if (summary) summarize(summary)
    }
    if (!immediate) {
      if (c.sound && !c.text && !document.hidden) c.tones.play('end')
      ended.textContent = ui.ending
      controls.start.focus({ preventScroll: true })
      restore()
    }
    closing = () => {
      c.ctx?.close().catch(() => {})
      closing = null
    }
    if (immediate) return closing()
    noticeTimer = setTimeout(() => {
      closing?.()
      ended.textContent = notice
      noticeTimer = setTimeout(() => { ended.textContent = '' }, 2400)
    }, 460)
  }

  // The existing status poll is the heartbeat. Never repeat a chat POST:
  // a lost response can still represent a committed message or handoff.
  function offline() {
    const c = call
    if (!c?.ready || c.reconnecting) return
    c.reconnecting = true
    c.review = null
    c.voice.stop()
    render(c)
  }

  function networkReporter() {
    const c = call
    if (!c?.ready) return
    const id = ++c.pollId
    return ok => {
      if (call !== c || id <= c.lastPoll) return
      c.lastPoll = id
      if (!ok) return offline()
      if (!c.reconnecting || navigator.onLine === false) return
      c.reconnecting = false
      sync()
    }
  }

  function hide() { finish(true); restore() }
  function visibility() {
    const c = call
    if (!c || !document.hidden) return
    if (!c.ready || c.closed) return finish()
    c.paused = true
    c.voice.stop()
    c.queue.length = 0
    c.pendingTurn = null
    c.pendingText = null
    c.turnCancelled = true
    c.request?.abort()
    releaseMic(c)
    c.ctx?.suspend().catch(() => {})
    render(c)
  }

  function releaseMic(c, keepDraft = false) {
    const mic = c.mic
    c.mic = null
    c.review = null
    if (!keepDraft) c.manual = null
    c.micVersion++
    clearTimeout(c.permissionTimer)
    clearTimeout(c.reopenTimer)
    c.pending = false
    c.activity = ''
    c.barged = false
    c.quiet = false
    c.pendingTurn = null
    mic?.close()
  }

  function micError(c, reason) {
    if (c !== call) return
    releaseMic(c)
    c.error = reason
    render(c)
  }

  function micFail(c, kind) {
    if (c !== call) return
    // A recorder can accept a Web Audio track but fail asynchronously.
    // For the next attempt in this call, record the device stream directly.
    if (kind === 'recorder' || kind === 'empty') c.nativeOnly = true
    if (kind === 'ended' || kind === 'context' || kind === 'recorder') {
      // Route change, headphone unplug or iOS audio interruption: reopen the mic.
      c.reopenCount = (c.reopenCount || 0) + 1
      const canRetry = c.reopenCount <= 2 && c.mic && c.muted !== true && !c.paused && !c.text && Boolean(c.session)
      releaseMic(c)
      if (canRetry) {
        c.error = ''
        render(c)
        c.reopenTimer = setTimeout(() => {
          if (call === c && !c.paused && !c.text && !c.muted) {
            c.ctx?.resume().catch(() => {})
            openMic(c)
          }
        }, 300)
        return
      }
      micError(c, 'audioLost')
      return
    }
    micError(c, kind === 'empty' ? 'noVoice' : kind)
  }

  async function openMic(c) {
    if (c.pending || c.mic || c !== call || c.paused || c.text || (c.ready && !c.session)) return
    const version = ++c.micVersion
    c.pending = true
    c.permissionTimer = setTimeout(() => {
      if (call === c && c.micVersion === version && c.pending) micError(c, 'denied')
    }, 20000)
    c.error = ''
    c.quiet = false
    c.activity = ''
    render(c)
    let stream
    try {
      if (!c.ctx || !window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) {
        throw Object.assign(Error(), { name: 'NotSupportedError' })
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: {
          echoCancellation: { ideal: true }, noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true }, channelCount: { ideal: 1 },
        } })
      } catch (err) {
        if (call !== c || version !== c.micVersion) return
        if (err?.name === 'OverconstrainedError' || err?.name === 'TypeError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        } else throw err
      }
      if (call !== c || version !== c.micVersion) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      c.pending = false
      clearTimeout(c.permissionTimer)
      c.mic = microphone(c.ctx, stream, {
        onError: kind => micFail(c, kind),
        onInterrupt: () => interrupt(c, true),
        onLevel: value => { if (call === c) stage.level(value) },
        onTurn: (blob, seconds, manual, voicedMs) => receiveTurn(c, blob, seconds, manual, voicedMs),
        onState: value => {
          if (call !== c) return
          c.quiet = value === 'quiet'
          if (value === 'hearing') {
            c.idleSince = 0
            c.review = null
          }
          if (!value && c.barged) c.barged = c.speakNow = false
          if (c.activity !== value) {
            c.activity = value
            render(c)
          }
        },
      }, { nativeOnly: c.nativeOnly })
      render(c)
    } catch (err) {
      stream?.getTracks().forEach(t => t.stop())
      if (call === c && version === c.micVersion) {
        c.pending = false
        micError(c, micErrorKind(err))
      }
    }
  }

  function waitingForReply() {
    return state.urgentActive && (state.urgentMuzaPending || state.urgentNeedsMikael)
  }

  function receiveTurn(c, blob, seconds, manual = false, voicedMs = 0) {
    if (c !== call || c.paused || c.text || (manual && !c.manual)) return
    if (manual) {
      // Hitting the time limit must not implicitly send a manual recording.
      if (!c.manual.submitting) {
        c.manual.draft = { blob, seconds }
        releaseMic(c, true)
        render(c)
        return
      }
      c.manual = null
    }
    c.activity = ''
    c.quiet = false
    if (!blob || blob.size < 400 || !(seconds >= 0.25)) {
      micError(c, 'noVoice')
      return
    }
    c.reopenCount = 0
    const playback = c.barged || Date.now() - c.playedAt < 5000 ? c.playback : ''
    // Interrupting Leak can start a turn before the call handshake completes.
    // Preserve it for review even if Muza joins during transcription.
    const early = c.barged && c.interruptedGreeting
    c.pendingTurn = { blob, seconds, manual, playback, voicedMs, early }
    c.barged = false
    startTurn(c)
  }

  function startTurn(c) {
    if (c !== call || c.request || state.chatBusy || !c.pendingTurn) return
    if (c.paused || c.text) return
    if (!c.ready || c.reconnecting || !c.session) return
    const turn = c.pendingTurn
    c.pendingTurn = null
    transcribe(c, turn)
  }

  async function deliver(c, text, mode) {
    if (c !== call || c.paused || c.text || c.closed) return false
    // Recheck at delivery time, including after reconnect. Only an explicit
    // Send can post during the initial hold, regardless of the transcript.
    if (mode === 'auto' && !c.muzaEntered && waitingForReply()) mode = 'review'
    if (state.chatBusy || c.reconnecting) {
      c.pendingText = { text, mode }
      render(c)
      return false
    }
    if (mode === 'review') {
      c.review = { text, until: performance.now() + 15000 }
      render(c)
      return false
    }
    const delivery = c.delivery = new AbortController()
    const limit = setTimeout(() => delivery.abort(), 45000)
    let sent
    try {
      sent = await send(text, 'turn', delivery.signal)
    } finally {
      clearTimeout(limit)
      c.delivery = null
    }
    if (!sent && c === call) {
      c.error = 'unsent'
      render(c)
    }
    if (sent && c === call && !c.paused) {
      c.sentUntil = Date.now() + 1200
      clearTimeout(c.sentTimer)
      c.sentTimer = setTimeout(() => { if (call === c) render(c) }, 1250)
    }
    return Boolean(sent)
  }

  async function transcribe(c, turn) {
    const { blob, seconds } = turn
    if (c !== call || c.paused || c.request || state.chatBusy) return
    const request = new AbortController()
    c.turnCancelled = false
    c.request = request
    c.speakNow = false
    c.error = ''
    c.activity = ''
    render(c)
    const timeout = setTimeout(() => request.abort(), 20000)
    try {
      const mime = await sniffMime(blob)
      if (request.signal.aborted) throw Error()
      const audio = await blobBase64(blob)
      if (request.signal.aborted) throw Error()
      const data = await callApi('/api/ai', '', {
        method: 'POST', signal: request.signal,
        body: JSON.stringify({
          visitor: true, voice: 'transcribe', lang, ...sessionInfo(), session: c.session,
          mime, duration: Math.round(seconds * 100) / 100, audio,
        }),
      })
      if (!data.text || request.signal.aborted) throw Error()
      clearTimeout(timeout)
      if (c === call && !c.paused && !c.text && (turn.manual || !playbackEcho(data.text, turn.playback))) {
        const mode = turn.manual ? 'confirmed'
          : turn.early || needsReview(data.text, turn.voicedMs) ? 'review' : 'auto'
        await deliver(c, data.text, mode)
      }
    } catch (err) {
      const cancelled = request.signal.aborted && c.turnCancelled
      if (!cancelled && c === call && !c.paused && !c.text) {
        if (!turn.retried && !request.signal.aborted && (err instanceof TypeError || err?.status >= 502 || (c.reconnecting && !err?.status))) {
          c.pendingTurn = { ...turn, retried: true }
          offline()
          return
        }
        if (err?.status === 403) c.session = null
        const code = err?.data?.code
        const reason = err?.status === 403 ? 'noMic'
          : err?.status === 429 ? 'limited'
            : ['speech', 'audio', 'rejected'].includes(code) ? 'noVoice' : 'failed'
        if (reason === 'noVoice') c.nativeOnly = true
        micError(c, reason)
      }
    } finally {
      clearTimeout(timeout)
      if (c.request === request) c.request = null
      if (c === call) {
        startTurn(c)
        if (c.queue.length) drain(c)
        render(c)
      }
    }
  }

  function caption(c, text, parts, index) {
    if (call !== c) return
    c.captionUntil = 0
    subtitle.replaceChildren()
    if (parts) {
      const mark = document.createElement('mark')
      mark.textContent = text
      subtitle.append(mark)
      if (parts[index + 1]) subtitle.append(' ' + parts[index + 1])
      c.playback = [c.currentLine, text].filter(Boolean).join(' ')
      c.currentLine = text
      c.playedAt = Date.now()
    } else subtitle.textContent = text
    subtitle.scrollTop = 0
  }

  function interrupt(c, automatic = false) {
    if (call !== c) return
    c.queue.length = 0
    c.barged = automatic
    c.interruptedGreeting = !c.ready
    c.speakNow = true
    c.voice.stop()
    render(c)
  }

  async function drain(c) {
    if (c.speaker || c.manual || c.paused || !c.ready || c.reconnecting || c.activity === 'hearing' || c.pendingTurn || c.request) return
    while (call === c && c.queue.length && !c.paused && !c.reconnecting) {
      const msg = c.queue.shift()
      c.review = null
      c.last = msg
      c.missed = false
      c.speaker = msg.agentRole === 'muza' ? 'muza' : 'leak'
      c.speakNow = false
      if (c.speaker === 'muza') {
        c.muzaEntered = true
        if (!c.joined) {
          c.joined = true
          c.joinedUntil = Date.now() + 3200
        }
      }
      render(c)
      if (!c.text && c.sound && !c.voiceBlocked) await c.voice.say(msg.content, c.speaker)
      else caption(c, msg.content)
      c.speaker = ''
    }
    if (call === c && c.closed && !c.queue.length) return finish()
    if (call === c) render(c)
  }

  function sync() {
    const c = call
    if (!c) return
    for (const msg of state.chatMessages.slice(c.cursor)) {
      if (msg.closed && c.ready) c.closed = true
      if (msg.role === 'assistant' && !msg.command && !msg.systemNotice && msg.content !== greeting[lang]) c.queue.push(msg)
      if (isMuzaMessage(msg)) {
        c.muzaEntered = true
        if (!c.joined) {
          c.joined = true
          c.joinedUntil = Date.now() + 3200
        }
      }
    }
    c.cursor = state.chatMessages.length
    if (c.muzaEntered && c.music) {
      c.music = false
      c.tones.stop()
    }
    if (state.chatError && c.ready && state.chatError !== c.chatError) c.error = 'unsent'
    c.chatError = state.chatError
    if (c.pendingText && !c.reconnecting && !state.chatBusy && !c.request && !c.paused && !c.text) {
      const { text, mode } = c.pendingText
      c.pendingText = null
      deliver(c, text, mode)
    }
    if (c.pendingTurn && !state.chatBusy && !c.request) startTurn(c)
    if (c.closed) {
      releaseMic(c)
      c.request?.abort()
      if ((!c.speaker && !c.queue.length) || c.paused || c.reconnecting) return finish()
    }
    if (c.queue.length) drain(c)
    render(c)
  }

  function render(c) {
    if (call !== c) return
    const active = state.urgentActive && state.urgentAgent === 'muza' ? 'muza' : 'leak'
    const waiting = waitingForReply()
    const standby = waiting && !c.muzaEntered && !c.barged
    if (c.review && performance.now() >= c.review.until) c.review = null
    const agent = c.ready ? c.speaker || active : 'leak'
    const listening = Boolean((c.ready || c.barged) && c.mic && !c.paused && !c.text &&
      (!c.speaker || c.speakNow) && !c.request && !c.pendingTurn &&
      ((!c.reconnecting && !state.chatBusy) || c.activity === 'hearing' || c.barged))
    const output = c.speaker && c.sound && !c.paused && !c.reconnecting && !c.text
    const micMode = c.manual ? (c.manual.draft ? 'off' : 'manual')
      : listening && standby ? 'standby'
      : listening ? 'input' : output ? 'output' : 'off'
    let phase = c.phase
    let motion = 'waiting'
    let option = ''
    if (c.paused) {
      phase = 'paused'
      option = 'resume'
    } else if (c.manual) {
      phase = c.manual.draft ? 'recorded' : 'recording'
      motion = 'idle'
      option = 'submit'
    } else if (c.reconnecting) {
      phase = 'reconnect'
      motion = 'calling'
    } else if (c.speaker && !c.speakNow) {
      phase = c.ready ? 'talking' : 'welcome'
      motion = 'speaking'
      option = 'cut'
    } else if (!c.ready) {
      motion = phase === 'ring' || phase === 'calling' ? 'calling' : 'thinking'
    } else if (listening && c.activity === 'hearing') {
      phase = 'hearing'
      motion = 'idle'
    } else if (state.chatBusy || c.request || (state.urgentBusy && !standby)) {
      phase = c.request && !state.chatBusy ? 'transcribe' : 'working'
      motion = 'thinking'
    } else if (c.sentUntil > Date.now()) {
      phase = 'sent'
      motion = 'idle'
    } else if (waiting && (standby || !c.speakNow)) {
      phase = state.urgentNeedsMikael ? 'mikael' : 'waiting'
    } else {
      phase = c.text ? 'text' : c.mic ? 'listen' : c.pending ? 'pending' : 'muted'
      motion = 'idle'
    }
    if (listening && !c.manual && !c.error && !c.pendingText && !c.speaker && c.ready &&
        ['waiting', 'mikael', 'listen'].includes(phase)) {
      option = phase === 'listen' ? 'record' : 'speak'
    }
    if (c.error && c.error !== 'unsent' && c.session && !c.paused && !c.speaker && !c.text && !c.reconnecting) option = 'retry'
    if (c.review) option = 'confirm'
    const hold = !c.text && (phase === 'waiting' || phase === 'mikael')
    const music = holdMusic({ muzaEntered: c.muzaEntered, paused: c.paused, sound: c.sound, waiting: hold })
    if (music !== c.music) {
      c.music = music
      c.tones.play(music ? 'hold' : '')
    }
    panel.dataset.music = music ? 'on' : 'off'
    panel.dataset.mic = c.mic ? micMode : 'off'
    if (!hold) c.holdSince = 0
    else if (!c.holdSince) c.holdSince = Date.now()
    const remind = phase === 'waiting' && (Date.now() - c.holdSince) % 45000 > 35000
    const message = (c.phase === 'ring' && 'privacy') || (c.reconnecting && 'unstable') ||
      (c.manual && (c.manual.draft ? 'readyHint' : 'manualHint')) ||
      (c.error === 'unsent' && c.error) || (!c.text && c.error) || (c.missed && 'missed') ||
      (!c.text && !c.error && c.quiet && 'quiet') ||
      (c.sound && (c.blocked || c.voiceBlocked) && 'blocked') || (!c.ready && 'privacy') ||
      (micMode === 'standby' && option === 'speak' && 'standby') ||
      (remind && 'hold') || (c.joinedUntil > Date.now() && 'joined')
    const info = c.review ? ui.review + ' “' + c.review.text + '”?' : ui[message] || ''
    if (hint.textContent !== info) hint.textContent = info
    panel.dataset.error = String(Boolean(c.error && !c.text || c.reconnecting || message === 'blocked' || c.missed))
    panel.dataset.agent = agent
    panel.dataset.phase = phase
    panel.dataset.activity = c.activity || ''
    // Voz, gravação e música de espera têm prioridade sobre o palco.
    const quiet = !c.ready || !c.sound || c.paused || c.reconnecting || music ||
      c.speaker || c.manual || c.activity === 'hearing'
    stage.update({ agent, motion, text: ui[phase], callLevel: quiet ? 0 : .14 })
    const version = c.micVersion
    c.mic?.set(micMode)
    if (version !== c.micVersion) return
    enable('mic', Boolean(c.mic || c.pending), c.mic || c.pending ? 'mic' : 'unmute')
    enable('sound', c.sound, c.sound ? 'sound' : 'audio')
    enable('cc', c.captions, 'cc')
    enable('type', c.text, c.text ? 'back' : 'type')
    const captionExpired = !c.speaker && c.captionUntil > 0 && c.captionUntil <= Date.now()
    subtitle.hidden = !c.captions || Boolean(c.manual) || c.text || c.activity === 'hearing' || captionExpired
    discard.hidden = !c.manual && !c.review
    remaining.hidden = !c.manual
    action.disabled = discard.disabled = Boolean(c.manual?.submitting)
    if (c.manual) {
      const left = c.manual.draft ? 0 : Math.max(0, maxSeconds - Math.floor((performance.now() - c.manual.start) / 1000))
      remaining.textContent = '0:' + String(left).padStart(2, '0')
    }
    action.hidden = !option
    if (action.dataset.option !== option) {
      action.dataset.option = option
      action.textContent = option === 'confirm' ? ui.submit : ui[option] || ''
    }
    controls.type.disabled = !c.ready || c.paused
    controls.mic.disabled = c.paused || c.text || Boolean(c.manual?.draft) || (c.ready && !c.session)
    controls.sound.disabled = c.paused || c.text
    if (phase !== 'listen' || c.review || c.error || !c.sound || c.voiceBlocked) c.idleSince = 0
    else if (!c.idleSince) c.idleSince = Date.now()
  }

  async function start() {
    if (call || state.chatBusy) return
    clearTimeout(noticeTimer)
    closing?.()
    ended.textContent = ''
    let ctx
    try { ctx = new AudioContext() } catch { /* voice synthesis can still work */ }
    const c = call = {
      first: state.chatMessages.length, pollId: 0, lastPoll: 0,
      ctx, tones: tones(ctx), phase: 'ring', micVersion: 0, captions: true, sound: true,
      music: false, queue: [], cursor: state.chatMessages.length, abort: new AbortController(),
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('offline', offline)
    window.addEventListener('online', reconnect)
    c.voice = narrator(lang, (...args) => caption(c, ...args), () => {
      c.voiceBlocked = true
      if (c.last) caption(c, c.last.content)
      c.captions = true
      render(c)
    }, {
      onSpeech(playing, boundary) {
        if (call !== c) return
        if (!playing) {
          c.playedAt = Date.now()
          const mark = subtitle.querySelector('mark')
          if (mark) {
            subtitle.textContent = mark.textContent
            c.captionUntil = Date.now() + 4000
          }
        }
        stage.speech(playing, boundary)
      },
      onMiss() {
        if (call !== c) return
        c.missed = true
        c.captions = true
        render(c)
      },
    })
    // Unlock speech synthesis inside the visitor's click, before any await.
    c.voice.prime()
    ctx?.resume().catch(() => { c.blocked = true })
    panel.hidden = false
    form.hidden = true
    page.classList.add('in-call')
    controls.end.focus({ preventScroll: true })
    caption(c, '')
    clock.textContent = '00:00'
    c.tones.play('ring')
    render(c)
    c.tick = setInterval(() => {
      if (c.paused) return
      if (c.queue.length) drain(c)
      if (c !== call) return
      if (c.session?.expires <= Date.now()) {
        c.session = null
        micError(c, 'expired')
      }
      if (!c.prompted && c.idleSince && Date.now() - c.idleSince >= 45000) {
        c.prompted = true
        c.queue.push({ content: ui.still, agentRole: state.urgentAgent })
        drain(c)
      }
      c.blocked = Boolean(ctx && ctx.state !== 'running')
      const seconds = c.started ? Math.floor((Date.now() - c.started) / 1000) : 0
      clock.textContent = [Math.floor(seconds / 60), seconds % 60].map(v => String(v).padStart(2, '0')).join(':')
      render(c)
    }, 1000)
    const delay = ms => new Promise(resolve => { c.timer = setTimeout(resolve, ms) })
    await delay(950)
    if (call !== c) return
    c.phase = 'connect'
    render(c)
    if (!c.muted) openMic(c)
    await delay(650)
    if (call !== c) return
    c.started = Date.now()
    if (c.sound) c.tones.play('pickup')
    c.speaker = 'leak'
    render(c)
    c.last = { content: greeting[lang], agentRole: 'leak' }
    if (c.sound) await c.voice.say(greeting[lang], 'leak')
    else caption(c, greeting[lang])
    if (call !== c) return
    c.speaker = ''
    c.phase = 'calling'
    c.speakNow = Boolean(c.barged)
    render(c)
    c.timer = setTimeout(() => c.abort.abort(), 16000)
    const data = await send(callEvent[lang], 'start', c.abort.signal)
    clearTimeout(c.timer)
    if (call !== c) return
    if (!data?.urgent) return finish(false, ui.offline)
    c.session = data.session
    c.ready = true
    if (!c.session) micError(c, 'noMic')
    sync()
  }

  function toggleMic(c) {
    if (c.mic || c.pending) {
      c.pendingText = null
      c.muted = true
      if (c.request) {
        c.turnCancelled = true
        c.request.abort()
      }
      releaseMic(c)
    } else {
      c.muted = false
      c.error = ''
      c.ctx?.resume().catch(() => {})
      openMic(c)
    }
  }

  function retry(c) {
    c.error = ''
    c.activity = ''
    c.quiet = false
    if (c.mic || c.pending) releaseMic(c)
    c.muted = false
    c.ctx?.resume().catch(() => {})
    openMic(c)
    render(c)
  }

  function click(event) {
    const key = event.target.closest('[data-call]')?.dataset.call
    if (key === 'start') return start()
    const c = call
    if (!c) return
    if (key === 'end') return finish()
    const option = event.target === action && action.dataset.option
    if (c.review && (event.target === discard || option === 'confirm')) {
      const review = c.review
      c.review = null
      if (option === 'confirm' && performance.now() < review.until) deliver(c, review.text, 'confirmed')
    } else if (option === 'cut') interrupt(c)
    else if ((option === 'speak' || option === 'record') && c.mic && !c.manual) {
      c.manual = { start: performance.now() }
      c.quiet = false
    } else if (event.target === discard && c.manual && !c.manual.submitting) {
      c.mic?.discardManual()
      c.manual = null
      if (!c.mic && !c.muted) openMic(c)
    } else if (option === 'submit' && c.manual && !c.manual.submitting) {
      c.manual.submitting = true
      const draft = c.manual.draft
      if (draft) {
        receiveTurn(c, draft.blob, draft.seconds, true)
        if (!c.muted) openMic(c)
      } else c.mic.finishManual()
    } else if (option === 'resume') {
      c.paused = false
      c.ctx?.resume().catch(() => {})
      if (!c.muted && !c.text) openMic(c)
      drain(c)
    } else if (option === 'retry') retry(c)
    else if (key === 'mic') toggleMic(c)
    else if (key === 'cc') c.captions = !c.captions
    else if (key === 'sound') {
      c.sound = !c.sound
      c.blocked = false
      if (!c.sound) { c.voice.stop(); c.tones.stop() }
      else {
        c.ctx?.resume().catch(() => {})
        c.music = false
        if (c.voiceBlocked && c.last && c.ready) {
          c.voiceBlocked = false
          c.queue.push(c.last)
          drain(c)
        }
      }
    } else if (key === 'type') {
      c.text = !c.text
      page.classList.toggle('vc-text', c.text)
      form.hidden = !c.text
      if (c.text) {
        c.voice.stop()
        c.queue.length = 0
        c.turnCancelled = true
        c.pendingTurn = null
        c.pendingText = null
        c.request?.abort()
        releaseMic(c)
        input.focus({ preventScroll: true })
      } else if (!c.muted) openMic(c)
    } else return
    render(c)
  }

  page.addEventListener('click', click)
  return {
    get active() { return Boolean(call) },
    sync, networkReporter,
    destroy() {
      finish(true)
      clearTimeout(noticeTimer)
      closing?.()
      page.removeEventListener('click', click)
    },
  }
}
