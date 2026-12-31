import test from 'node:test'
import assert from 'node:assert/strict'
import { readWav } from '../api/_lib/voice.js'
import { chooseVoice, phrases, spoken } from '../src/call-audio.js'
import { maxSeconds, sampleRate } from '../shared/voice.js'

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
