import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDue, spLabel } from '../api/ai.js'

test('horário sem offset é lido como Fortaleza (UTC-3)', () => {
  assert.equal(parseDue('2026-12-22T15:00:00'), '2026-12-22T18:00:00.000Z')
  assert.equal(parseDue('2026-12-22T15:00'), '2026-12-22T18:00:00.000Z')
  assert.equal(parseDue('2026-12-22 15:00:00'), '2026-12-22T18:00:00.000Z')
  assert.equal(parseDue('2026-12-22'), '2026-12-22T03:00:00.000Z')
})

test('horário com offset é respeitado', () => {
  assert.equal(parseDue('2026-12-22T15:00:00-03:00'), '2026-12-22T18:00:00.000Z')
  assert.equal(parseDue('2026-12-22T15:00:00Z'), '2026-12-22T15:00:00.000Z')
  assert.equal(parseDue('2026-12-22T15:00:00+02:00'), '2026-12-22T13:00:00.000Z')
})

test('anotação mostra o horário de Fortaleza em pt-BR, sem UTC', () => {
  assert.equal(spLabel('2026-12-22T18:00:00.000Z'), '22/12/2026 15:00')
  assert.equal(spLabel('2026-12-22T18:00:00.000Z').includes('UTC'), false)
  assert.equal(parseDue(''), null)
  assert.equal(parseDue('data inválida'), null)
})

test('ISO com t minúsculo também respeita o fuso de Fortaleza e offsets explícitos', () => {
  assert.equal(parseDue('2026-12-22t15:00:00'), '2026-12-22T18:00:00.000Z')
  assert.equal(parseDue('2026-12-22t15:00:00-03:00'), '2026-12-22T18:00:00.000Z')
  assert.equal(parseDue('2026-12-22t15:00:00z'), '2026-12-22T15:00:00.000Z')
})
