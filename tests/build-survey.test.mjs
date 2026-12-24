import test from 'node:test'
import assert from 'node:assert/strict'
import { beginSurvey, decodeProfile, equipItem, freshProfile, lockSurveyEquipment, settleSurvey } from '../dist/contract.js'
import { buildPresets } from '../dist/build-gear.js'
import { caughtSpecimens } from '../dist/survey.js'

test('a spectral pair banks atomically against one attempt and advances both objectives', () => {
  const base = freshProfile()
  const active = beginSurvey({ ...base, buildLoadout: buildPresets.find(p => p.id === 'thousand').loadout }, 42)
  const attempt = active.survey.attemptId
  const failed = settleSurvey(active, attempt, 'failed', 'gutfin', 0, 'town', undefined, 'ember-wisp')
  assert.deepEqual(failed.rewards, [])
  assert.deepEqual(failed.survey.captures, [])
  const bank = profile => settleSurvey(profile, attempt, 'hauled', 'gutfin', 91, 'town', undefined, 'ember-wisp')
  assert.throws(() => bank(beginSurvey(base, 42)), /spectral core/)
  const settled = bank(active)
  assert.equal(bank(settled), settled)
  assert.deepEqual(caughtSpecimens(settled.survey.captures).map(c => c.targetId), ['gutfin','ember-wisp'])
  assert.deepEqual(settled.rewards.map(r => r.item.provenance.attemptId), [attempt,attempt])
  assert.deepEqual(settled.rewards.map(r => r.xp), [18,16])
  assert.equal(new Set(settled.banked).size, 2)
  assert.deepEqual(decodeProfile(structuredClone(settled)), settled)
  assert.equal(settleSurvey(settled, settled.survey.attemptId, 'hauled', 'ember-wisp', 90), settled)
  const complete = settleSurvey(lockSurveyEquipment(settled), settled.survey.attemptId, 'hauled', 'chain-eater', 85)
  assert.equal(complete.survey.status, 'completed')
  assert.equal(complete.rewards.length, 3)
  assert.deepEqual(decodeProfile(structuredClone(complete)), complete)
  const badEcho = structuredClone(settled)
  badEcho.survey.captures[0].echo.targetId = 'gutfin'
  assert.throws(() => decodeProfile(badEcho))
})

test('a bank above prior integrity requires the physical recovery item and an eligible catch', () => {
  let profile, coil
  for (let seed = 0; seed < 4096 && !coil; seed++) {
    const first = beginSurvey(freshProfile(), seed)
    const wisp = settleSurvey(first, first.survey.attemptId, 'hauled', 'wisp', 50)
    profile = settleSurvey(lockSurveyEquipment(wisp), wisp.survey.attemptId, 'hauled', 'chain-eater', 40)
    coil = profile.rewards.map(r => r.item).find(i => i.baseId === 'maw-coil')
  }
  assert.ok(coil)
  const attempt = profile.survey.attemptId
  assert.throws(() => settleSurvey(profile, attempt, 'hauled', 'shardback', 50), /integrity/)
  const wearing = lockSurveyEquipment(equipItem(profile, coil.id))
  assert.throws(() => settleSurvey(wearing, attempt, 'hauled', 'gutfin', 50), /integrity/)
  assert.throws(() => settleSurvey(wearing, attempt, 'hauled', 'shardback', 56), /integrity/)
  const awarded = settleSurvey(wearing, attempt, 'hauled', 'shardback', 55)
  assert.equal(awarded.survey.captures.at(-1).recoveryItem, coil.id)
  assert.deepEqual(decodeProfile(structuredClone(awarded)), awarded)
})
