import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { inspectAudio, readAudio } from '../api/_lib/voice.js'
import { createGate, micDefaults } from '../src/call-mic.js'
import { audioMime, audioLimits } from '../shared/voice.js'

const fixture = name => fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url)).toString('base64')

function feed(gate, rms, from, to, step = 50, recordStart = 0) {
  const events = { hearing: 0, end: 0, restart: 0, endAt: 0, firstHearingAt: 0 }
  for (let now = from; now <= to; now += step) {
    const out = gate.push(rms, now, recordStart)
    if (out.hearing) {
      events.hearing++
      if (!events.firstHearingAt) events.firstHearingAt = now
    }
    if (out.end && !events.endAt) events.endAt = now
    if (out.end) events.end++
    if (out.restart) events.restart++
  }
  return events
}

function steady(gate, rms, from, to, step = 50) {
  let result
  for (let now = from; now <= to; now += step) {
    const out = gate.push(rms, now, from)
    if (out.hearing) result = 'hearing'
    if (out.end) result = 'end'
    if (out.restart) result = 'restart'
  }
  return result
}

test('gate detecta voz baixa de celular e fecha o turno só depois do silêncio', () => {
  const gate = createGate()
  gate.push(0.003, 0, 0) // ruído de fundo inicial
  const speech = feed(gate, 0.012, 50, 600, 50, 50)
  assert.ok(speech.hearing >= 1, 'voz baixa precisa ser detectada')
  assert.ok(speech.firstHearingAt <= 350, `detectou tarde: ${speech.firstHearingAt}`)
  assert.equal(speech.end, 0)
  // pausa curta no meio da frase (900 ms) não pode cortar
  const pause = feed(gate, 0.003, 650, 1500)
  assert.equal(pause.end, 0, 'pausa de 900 ms não pode fechar o turno')
  const more = feed(gate, 0.012, 1550, 1900)
  assert.equal(more.end, 0)
  // silêncio real fecha depois de silenceMs
  const silence = feed(gate, 0.003, 1950, 3700)
  assert.ok(silence.endAt >= 1850 + micDefaults.silenceMs - 50, `fechou cedo demais: ${silence.endAt}`)
  assert.ok(silence.endAt <= 1850 + micDefaults.silenceMs + 150)
})

test('gate não confunde ruído ambiente moderado com fala', () => {
  const gate = createGate()
  const noise = feed(gate, 0.02, 0, 6000, 50, 0)
  assert.equal(noise.hearing, 0, 'ruído constante não pode virar fala')
  assert.equal(noise.end, 0)
  assert.ok(noise.restart >= 1, 'gravação silenciosa reinicia para não acumular silêncio')
  const voice = feed(gate, 0.06, 6050, 6450)
  assert.ok(voice.hearing >= 1, 'fala normal acima do ruído precisa ser detectada')
  const silence = feed(gate, 0.02, 6500, 8500)
  assert.ok(silence.end >= 1, 'silêncio após a fala fecha o turno')
})

test('gate fecha fala longa com encerramento gracioso no limite', () => {
  const gate = createGate({ maxMs: 3000 })
  gate.push(0.003, 0, 0)
  const long = feed(gate, 0.05, 50, 5000, 50, 50)
  assert.ok(long.hearing >= 1)
  assert.ok(long.endAt >= 3000 && long.endAt <= 3300, `limite errado: ${long.endAt}`)
})

test('gate trata silêncio total sem turno e sem travar', () => {
  const gate = createGate()
  const silent = feed(gate, 0.002, 0, 5200, 50, 0)
  assert.equal(silent.hearing, 0)
  assert.equal(silent.end, 0)
  assert.ok(silent.restart >= 1)
  assert.ok(gate.threshold >= micDefaults.minFloor)
})

test('formatos reais de gravação são aceitos com mime e extensão coerentes', () => {
  const cases = [
    ['turn.webm', 'webm', 'audio/webm', 'webm', 'audio/webm;codecs=opus'],
    ['turn.ogg', 'ogg', 'audio/ogg', 'ogg', 'audio/ogg;codecs=opus'],
    ['turn.mp4', 'mp4', 'audio/mp4', 'mp4', 'audio/mp4;codecs=mp4a.40.2'],
    ['turn.wav', 'wav', 'audio/wav', 'wav', 'audio/wav'],
  ]
  for (const [name, format, mime, ext, declared] of cases) {
    const audio = fixture(name)
    const result = inspectAudio(audio, 1, declared)
    assert.equal(result.ok, true, `${name} rejeitado: ${JSON.stringify(result)}`)
    assert.equal(result.format, format)
    assert.equal(result.mime, mime)
    assert.equal(result.ext, ext)
    assert.ok(result.seconds > 0.9 && result.seconds < 1.2, `${name} duração ${result.seconds}`)
    assert.deepEqual(readAudio(audio, 1, declared).buffer, Buffer.from(audio, 'base64'))
  }
})

test('rejeita mime incoerente, áudio curto, longo, grande e conteúdo inválido', () => {
  const mp4 = fixture('turn.mp4')
  const webm = fixture('turn.webm')
  assert.equal(inspectAudio(mp4, 1, 'audio/webm').code, 'mime')
  assert.equal(inspectAudio(webm, 1, 'audio/mp4').code, 'mime')
  assert.equal(inspectAudio(mp4, 60, 'audio/mp4').code, 'duration')
  assert.equal(inspectAudio(fixture('short.webm'), 0.1, 'audio/webm').code, 'duration')
  assert.equal(inspectAudio(fixture('short.webm'), 0.1, '').code, 'duration')
  assert.equal(inspectAudio(Buffer.from('não é áudio').toString('base64'), 1, '').code, 'format')
  assert.equal(inspectAudio('', 1, '').code, 'audio')
  assert.equal(inspectAudio('***', 1, '').code, 'audio')
  const huge = 'A'.repeat(Math.ceil(audioLimits.maxBytes / 3) * 4 + 8)
  assert.equal(inspectAudio(huge, 1, '').code, 'size')
  // duração ausente no contêiner usa a duração declarada, que é limitada
  const noDuration = Buffer.from(mp4, 'base64')
  const mvhd = noDuration.indexOf('mvhd')
  assert.ok(mvhd > 0)
  noDuration.writeUInt32BE(0, mvhd + 16)
  noDuration.writeUInt32BE(0, mvhd + 20)
  const declared = inspectAudio(noDuration.toString('base64'), 1, 'audio/mp4')
  assert.equal(declared.ok, true)
  assert.equal(declared.seconds, 1)
  assert.equal(inspectAudio(noDuration.toString('base64'), 0, 'audio/mp4').ok, false)
})

test('audioMime normaliza os tipos gravados pelos navegadores', () => {
  assert.equal(audioMime('audio/webm;codecs=opus'), 'audio/webm')
  assert.equal(audioMime('video/mp4'), 'audio/mp4')
  assert.equal(audioMime('audio/mp4;codecs=mp4a.40.2'), 'audio/mp4')
  assert.equal(audioMime('audio/m4a'), 'audio/mp4')
  assert.equal(audioMime('audio/ogg;codecs=opus'), 'audio/ogg')
  assert.equal(audioMime(''), '')
})

test('cadência contínua fecha antes que fala hesitante e respeita a duração do arquivo', () => {
  const gate = createGate()
  gate.push(.001, 0, 0)
  feed(gate, .03, 50, 700)
  const pause = feed(gate, .001, 750, 2300)
  assert.ok(pause.endAt >= 1700 && pause.endAt < 1900)
  gate.reset()
  gate.push(.001, 0, 0)
  const long = feed(gate, .03, 3800, 28000)
  assert.equal(long.endAt, micDefaults.maxMs)
})

test('a onda ignora cliques e ruído constante sem alterar o turno gravado', () => {
  const gate = createGate()
  let now = 0
  const level = rms => gate.push(rms, now += 50, 0).level
  assert.equal(level(.002), 0)
  assert.equal(level(.35), 0)
  assert.equal(level(.002), 0)
  assert.equal(gate.hadSpeech, false)
  for (let i = 0; i < 3; i++) assert.equal(level(.012), 0)
  assert.ok(level(.012) > 0, 'voz baixa sustentada deve aparecer')
  assert.equal(level(.002), 0)
  assert.equal(level(.8), 0)
  assert.equal(level(.002), 0)
  for (let i = 0; i < 35; i++) level(.035)
  assert.equal(level(.035), 0, 'fundo constante deve perder força visual')
  level(.16)
  const peak = level(.16)
  assert.ok(peak > .5 && peak <= 1)
  assert.equal(gate.hadSpeech, true)
  assert.equal(gate.lastSpeech, now)
})

test('reconhece uma voz baixa com uma breve queda de energia já no início', () => {
  const gate = createGate()
  gate.push(.0009, 100, 0)
  gate.push(.005, 150, 0)
  gate.push(.005, 200, 0)
  gate.push(.0008, 250, 0)
  assert.equal(gate.push(.005, 300, 0).hearing, true)
  gate.push(.0035, 350, 0)
  assert.equal(gate.lastSpeech, 350)
})

test('calibra ruído inicial elevado sem tratar o fundo como uma fala de 24 segundos', () => {
  const gate = createGate()
  assert.equal(feed(gate, .034, 0, 2800).hearing, 0)
  assert.equal(feed(gate, .089, 2850, 3250).hearing, 1)
  assert.equal(feed(gate, .034, 3300, 4900).endAt, 4300)
})

test('um clique isolado no fim da pausa não adia o envio', () => {
  const gate = createGate()
  gate.push(.001, 0, 0)
  feed(gate, .04, 50, 800)
  feed(gate, .001, 850, 1650)
  gate.push(.12, 1700, 0)
  assert.equal(gate.lastSpeech, 800)
  assert.equal(feed(gate, .001, 1750, 2300).endAt, 1850)
})

test('a evidência de voz exclui o silêncio, cliques isolados e a gravação anterior', () => {
  const gate = createGate()
  gate.push(.001, 0)
  feed(gate, .05, 50, 150)
  feed(gate, .001, 200, 900)
  gate.push(.08, 950)
  feed(gate, .001, 1000, 1250)
  assert.equal(gate.voicedMs, 150)
  assert.ok(gate.voicedMs < micDefaults.minVoicedMs)
  gate.restart()
  assert.equal(gate.voicedMs, 0)
  feed(gate, .06, 1300, 1750)
  assert.equal(gate.voicedMs, 500)
  gate.reset()
  assert.equal(gate.voicedMs, 0)
})
