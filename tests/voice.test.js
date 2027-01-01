import test from 'node:test'
import assert from 'node:assert/strict'
import { readWav } from '../api/_lib/voice.js'
import { chooseVoice, phrases, spoken, narrator, tones, holdMusic, isMuzaMessage } from '../src/call-audio.js'
import { maxSeconds, sampleRate } from '../shared/voice.js'

class FakeUtterance {
  constructor(text) {
    this.text = text
    this.volume = 1
  }
}

function fakeSynth({ voices = [], speak } = {}) {
  const synth = new EventTarget()
  synth.voices = voices
  synth.paused = false
  synth.spoken = []
  synth.cancels = 0
  synth.resumes = 0
  synth.getVoices = () => synth.voices
  synth.speak = line => {
    synth.spoken.push(line)
    if (speak) return speak(line, synth)
    line.onstart()
    setTimeout(() => line.onend(), 2)
  }
  synth.cancel = () => { synth.cancels++ }
  synth.resume = () => { synth.resumes++ }
  return synth
}

const fast = { voicesTimeout: 40, voicesLangTimeout: 15, startTimeout: 60, retryTimeout: 40, cancelGap: 2, phraseGap: 2, pollInterval: 10 }

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

test('fala sem comandos, marcas, URL e emoji, com legendas originais por frase', () => {
  const original = 'Oi! **Veja** [aqui](https://example.org/path) 🌿 @muza @leak https://example.org'
  const parts = phrases(original, 'pt')
  assert.equal(parts.join(' '), original)
  assert.equal(spoken(original), 'Oi! Veja aqui')
  const long = 'palavra comprida '.repeat(50).trim()
  const chunks = phrases(long, 'pt')
  assert.equal(chunks.join(' '), long)
  assert.ok(chunks.every(part => part.length <= 145))
})

test('prefere voz por idioma, agente e qualidade, com fallback local', () => {
  const voices = ['Francisca', 'Francisca Neural', 'Antônio Enhanced'].map(name => ({ name, lang: 'pt-BR' }))
  voices.push({ name: 'David', lang: 'en-US' })
  assert.equal(chooseVoice(voices, 'pt', 'muza'), voices[1])
  assert.equal(chooseVoice(voices, 'pt', 'leak'), voices[2])
  assert.equal(chooseVoice(voices, 'en', 'muza'), voices[3])
  assert.equal(chooseVoice([], 'pt', 'leak'), undefined)
})

test('prime desbloqueia a síntese no gesto com utterance silenciosa', () => {
  const synth = fakeSynth()
  const voice = narrator('pt', () => {}, undefined, { synth, Utterance: FakeUtterance })
  voice.prime()
  assert.equal(synth.spoken.length, 1)
  assert.equal(synth.spoken[0].volume, 0)
  assert.equal(synth.spoken[0].lang, 'pt-BR')
})

test('aguarda vozes assíncronas e escolhe a voz diferenciada quando chegam', async () => {
  const synth = fakeSynth({ voices: [], speak: line => { line.onstart(); setTimeout(() => line.onend(), 2) } })
  const captions = []
  const voice = narrator('pt', text => captions.push(text), undefined, { synth, Utterance: FakeUtterance, timing: fast })
  setTimeout(() => {
    synth.voices = [
      { name: 'Luciana', lang: 'pt-BR' },
      { name: 'Felipe', lang: 'pt-BR' },
      { name: 'Daniel Enhanced', lang: 'pt-BR' },
    ]
    synth.dispatchEvent(new Event('voiceschanged'))
  }, 15)
  await voice.say('Oi! **Tudo** bem?', 'leak')
  assert.equal(synth.spoken.length, 2)
  assert.ok(synth.spoken.every(line => line.voice?.name === 'Daniel Enhanced'))
  assert.deepEqual(synth.spoken.map(line => line.text), ['Oi!', 'Tudo bem?'])
  assert.ok(captions.some(text => text.includes('**Tudo**')))
})

test('fala com a voz padrão do idioma quando não há voz ideal ou a lista não chega', async () => {
  const synth = fakeSynth({ voices: [] })
  const voice = narrator('en', () => {}, undefined, { synth, Utterance: FakeUtterance, timing: fast })
  await voice.say('Hello there.', 'muza')
  assert.equal(synth.spoken.length, 1)
  assert.equal(synth.spoken[0].lang, 'en-US')
  assert.equal(synth.spoken[0].voice, undefined)
  assert.equal(synth.spoken[0].volume, 1)

  const wrong = fakeSynth({ voices: [{ name: 'Luciana', lang: 'pt-BR' }] })
  const second = narrator('en', () => {}, undefined, { synth: wrong, Utterance: FakeUtterance, timing: fast })
  await second.say('Hello there.', 'leak')
  assert.equal(wrong.spoken.length, 1)
  assert.equal(wrong.spoken[0].lang, 'en-US')
  assert.equal(wrong.spoken[0].voice, undefined)

  const opposite = fakeSynth({ voices: [{ name: 'Luciana', lang: 'pt-BR' }] })
  const third = narrator('pt', () => {}, undefined, { synth: opposite, Utterance: FakeUtterance, timing: fast })
  await third.say('Olá, tudo bem?', 'leak')
  assert.equal(opposite.spoken.length, 1)
  assert.equal(opposite.spoken[0].voice?.name, 'Luciana')
  assert.ok(opposite.spoken[0].pitch < 1)
})

test('utterance que falha não silencia a fila e cai para a voz padrão', async () => {
  let failures = 2
  const synth = fakeSynth({
    voices: [{ name: 'Luciana', lang: 'pt-BR' }, { name: 'Felipe', lang: 'pt-BR' }],
    speak: line => {
      if (failures-- > 0) return queueMicrotask(() => line.onerror?.({ error: 'voice-unavailable' }))
      line.onstart()
      setTimeout(() => line.onend(), 2)
    },
  })
  let blocked = 0
  const voice = narrator('pt', () => {}, () => blocked++, { synth, Utterance: FakeUtterance, timing: fast })
  await voice.say('Primeira frase. Segunda frase.', 'muza')
  assert.equal(blocked, 0)
  assert.equal(synth.spoken.length, 3)
  assert.equal(synth.spoken[0].text, 'Primeira frase.')
  assert.ok(synth.spoken[0].voice)
  assert.equal(synth.spoken[1].text, 'Primeira frase.')
  assert.equal(synth.spoken[1].voice, undefined)
  assert.equal(synth.spoken[2].text, 'Segunda frase.')
  assert.equal(synth.spoken[2].voice?.name, 'Luciana')
})

test('utterance travada sem onstart recupera sozinha e segue para a próxima frase', async () => {
  let hang = true
  const synth = fakeSynth({
    voices: [{ name: 'Felipe', lang: 'pt-BR' }],
    speak: line => {
      if (hang) { hang = false; return }
      line.onstart()
      setTimeout(() => line.onend(), 2)
    },
  })
  let blocked = 0
  const voice = narrator('pt', () => {}, () => blocked++, { synth, Utterance: FakeUtterance, timing: fast })
  const started = Date.now()
  await voice.say('Primeira. Segunda.', 'leak')
  assert.ok(Date.now() - started < 1000)
  assert.equal(blocked, 0)
  assert.deepEqual(synth.spoken.map(line => line.text), ['Primeira.', 'Primeira.', 'Segunda.'])
  assert.ok(synth.cancels >= 1)
})

test('utterance que falha sempre não prende a fila e não bloqueia as seguintes', async () => {
  const synth = fakeSynth({
    voices: [{ name: 'Felipe', lang: 'pt-BR' }],
    speak: line => {
      if (line.text === 'Primeira.') return queueMicrotask(() => line.onerror?.({ error: 'synthesis-failed' }))
      line.onstart()
      setTimeout(() => line.onend(), 2)
    },
  })
  let blocked = 0
  const voice = narrator('pt', () => {}, () => blocked++, { synth, Utterance: FakeUtterance, timing: fast })
  await voice.say('Primeira. Segunda.', 'leak')
  assert.equal(blocked, 0)
  assert.equal(synth.spoken.at(-1).text, 'Segunda.')
})

test('fim de fala perdido é detectado pelo estado do sintetizador', async () => {
  const synth = fakeSynth({
    voices: [{ name: 'Felipe', lang: 'pt-BR' }],
    speak: line => {
      synth.speaking = true
      line.onstart()
      setTimeout(() => { synth.speaking = false }, 15)
    },
  })
  const voice = narrator('pt', () => {}, undefined, { synth, Utterance: FakeUtterance, timing: { ...fast, pollInterval: 5 } })
  await voice.say('Uma frase.', 'leak')
  assert.equal(synth.spoken.length, 1)
})

test('not-allowed informa indisponibilidade sem travar a chamada', async () => {
  const synth = fakeSynth({
    voices: [{ name: 'Felipe', lang: 'pt-BR' }],
    speak: line => queueMicrotask(() => line.onerror?.({ error: 'not-allowed' })),
  })
  let blocked = 0
  const voice = narrator('pt', () => {}, () => blocked++, { synth, Utterance: FakeUtterance, timing: fast })
  await voice.say('Primeira. Segunda.', 'leak')
  assert.equal(blocked, 1)
  assert.equal(synth.spoken.length, 1)
})

test('interrupção cancela a fala pendente e não avança para a próxima frase', async () => {
  const synth = fakeSynth({
    voices: [{ name: 'Luciana', lang: 'pt-BR' }],
    speak: line => { line.onstart() },
  })
  const voice = narrator('pt', () => {}, undefined, { synth, Utterance: FakeUtterance, timing: { ...fast, startTimeout: 5000 } })
  const said = voice.say('Primeira frase. Segunda frase.', 'muza')
  while (!synth.spoken.length) await delay(2)
  voice.stop()
  await said
  assert.equal(synth.cancels, 1)
  assert.equal(synth.spoken.length, 1)
})

test('encerrar cancela fala e timers sem falar depois', async () => {
  const synth = fakeSynth({
    voices: [{ name: 'Luciana', lang: 'pt-BR' }],
    speak: line => { line.onstart() },
  })
  const voice = narrator('pt', () => {}, undefined, { synth, Utterance: FakeUtterance, timing: { ...fast, startTimeout: 5000 } })
  const said = voice.say('Primeira. Segunda.', 'muza')
  while (!synth.spoken.length) await delay(2)
  voice.destroy()
  await said
  await delay(15)
  assert.equal(synth.spoken.length, 1)
  assert.equal(synth.cancels, 1)
})

test('música de espera só antes da primeira mensagem da Muza', () => {
  assert.equal(holdMusic({ muzaEntered: false, paused: false, sound: true, waiting: true }), true)
  assert.equal(holdMusic({ muzaEntered: true, paused: false, sound: true, waiting: true }), false)
  assert.equal(holdMusic({ muzaEntered: false, paused: true, sound: true, waiting: true }), false)
  assert.equal(holdMusic({ muzaEntered: false, paused: false, sound: false, waiting: true }), false)
  assert.equal(holdMusic({ muzaEntered: false, paused: false, sound: true, waiting: false }), false)
  assert.equal(isMuzaMessage({ role: 'assistant', agentRole: 'muza', content: 'Oi' }), true)
  assert.equal(isMuzaMessage({ role: 'assistant', agentRole: 'mikael', content: 'Oi' }), true)
  assert.equal(isMuzaMessage({ role: 'assistant', agentRole: 'leak', content: 'Oi' }), false)
  assert.equal(isMuzaMessage({ role: 'assistant', agentRole: 'muza', command: true, content: '@leak' }), false)
  assert.equal(isMuzaMessage({ role: 'assistant', systemNotice: true, content: 'aviso' }), false)
  assert.equal(isMuzaMessage({ role: 'user', agentRole: 'muza', content: 'Oi' }), false)
})

test('música para com fade e libera o barramento', async () => {
  const starts = []
  const targets = []
  let disconnected = 0
  const gain = () => {
    const node = {
      gain: {
        value: 0,
        cancelScheduledValues() {},
        setTargetAtTime(value) { targets.push(value) },
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
      },
      connect() { return node },
      disconnect() { disconnected++ },
    }
    return node
  }
  const ctx = {
    currentTime: 0,
    destination: {},
    createGain: gain,
    createOscillator() {
      const node = {
        frequency: { value: 0 },
        connect(target) { return target },
        start(when) { starts.push(when) },
        stop() {},
      }
      return node
    },
  }
  const music = tones(ctx)
  music.play('hold')
  assert.ok(starts.length > 0)
  music.stop()
  assert.ok(targets.includes(0))
  await delay(400)
  assert.ok(disconnected > 0)
  assert.equal(holdMusic({ muzaEntered: true, paused: false, sound: true, waiting: true }), false)
})

test('rejeita base64 inválido, tipo incorreto, duração falsa, curta e excessiva', () => {
  const bytes = Buffer.alloc(44 + 2 * sampleRate * maxSeconds)
  bytes.write('RIFF')
  bytes.write('WAVEfmt ', 8)
  bytes.write('data', 36)
  for (const [pos, val] of [[4,bytes.length-8],[16,16],[24,16000],[28,32000],[40,bytes.length-44]]) bytes.writeUInt32LE(val,pos)
  for (const [pos, val] of [[20,1],[22,1],[32,2],[34,16]]) bytes.writeUInt16LE(val,pos)
  assert.deepEqual(readWav(bytes.toString('base64')), bytes)
  assert.equal(readWav('abc%'), null)
  assert.equal(readWav(bytes.subarray(0, 120).toString('base64')), null)
  assert.equal(readWav(Buffer.concat([bytes, Buffer.alloc(2)]).toString('base64')), null)
  for (const pos of [0,4,8,16,20,22,24,28,32,34,36,40]) {
    const invalid = Buffer.from(bytes)
    invalid[pos] ^= 1
    assert.equal(readWav(invalid.toString('base64')), null)
  }
})

test('legenda e onda seguem o início real, as palavras e o cancelamento', async () => {
  const events = []
  const synth = fakeSynth({ voices: [{ name: 'Reed', lang: 'en' }], speak() {} })
  const voice = narrator('en', part => events.push(part), undefined, {
    synth, Utterance: FakeUtterance, timing: fast,
    onSpeech: (playing, event) => events.push(event?.name || playing),
  })
  const done = voice.say('**Hello** there. Next.', 'leak')
  await delay(6)
  assert.deepEqual(events, [])
  const first = synth.spoken[0]
  first.onstart()
  first.onboundary({ name: 'word' })
  voice.stop()
  first.onboundary({ name: 'word' })
  first.onend()
  await done
  assert.deepEqual(events, ['**Hello** there.', true, 'word', false])
  assert.equal(synth.spoken.length, 1)
})
