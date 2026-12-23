import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { contractTuning, decodeProfile, equipItem, freshProfile, startContract, finishAttempt,
  beginSurvey, discoverMooring, dockSurvey, serviceSurvey, endSurvey, lockSurveyEquipment, settleSurvey, lockEquipment, retreat, unequipSlot, validateProfile, stages } from '../dist/contract.js'
import { starterRig } from '../dist/practice.js'

function settle(profile, outcome = 'hauled') {
  const run = profile.contract
  const next = finishAttempt(profile, run.attemptId, outcome, stages[run.stage] + '-shallow')
  validateProfile(next)
  assert.equal(next.revision, profile.revision)
  assert.equal(finishAttempt(next, run.attemptId, outcome), next)
  return next
}

test('bank once, break, retreat, reload and complete a free repeat', () => {
  const rig = { ...starterRig }
  const fresh = freshProfile()
  validateProfile(fresh)
  const first = startContract(fresh, 42, rig)
  validateProfile(first)
  rig.chain = 'tempered-chain'
  assert.deepEqual(first.contract.rig, starterRig)
  assert.equal(startContract(first, 7, rig), first)
  const hauled = settle(first)
  const broken = settle(hauled, 'failed')
  assert.equal(broken.contract.stage, 1)
  assert.equal(broken.contract.failures, 1)
  assert.notEqual(hauled.contract.attemptId, broken.contract.attemptId)
  assert.deepEqual(broken.banked, hauled.banked)
  const result = retreat(broken)
  const reload = JSON.parse(JSON.stringify(result))
  validateProfile(reload)
  assert.equal(finishAttempt(reload, broken.contract.attemptId, 'hauled'), reload)
  const repeat = startContract(reload, 42, rig)
  assert.equal(repeat.contract.stage, 0)
  assert.notEqual(repeat.contract.seed, first.contract.seed)
  assert.notEqual(repeat.contract.id, first.contract.id)
  const retry = settle(repeat, 'failed')
  const complete = settle(settle(settle(retry)))
  assert.equal(complete.contract.status, 'completed')
  assert.equal(complete.contract.stage, 3)
  assert.equal(complete.contract.failures, 1)
  assert.deepEqual(complete.contract.captures.map(c => c.species), stages)
  assert.equal(complete.banked.length, 4)
  assert.equal(new Set(complete.banked).size, 4)
  assert.deepEqual(complete.history, [reload.contract])
  assert.equal(retreat(complete), complete)
  assert.deepEqual(fresh, freshProfile())
})

test('restored profiles reject incompatible definitions and impossible checkpoints', () => {
  const first = startContract(freshProfile(), 42, starterRig)
  const profile = settle(settle(settle(first), 'failed'))
  for (const corrupt of [
    p => { p.schemaVersion++ },
    p => { p.contentVersion++ },
    p => { p.revision = -1 },
    p => { p.settings.sound = 'false' },
    p => { p.contract.definition = 'gone' },
    p => { p.contract.rig.winch = 'gone' },
    p => { p.contract.captures[0].species = 'gone' },
    p => { p.contract.captures[0].targetId = 'gutfin-deep' },
    p => { p.contract.captures[0].attempt = p.contract.captures[1].attempt },
    p => { p.contract.captures[1].transactionId = p.contract.captures[0].transactionId },
    p => { p.contract.stage++ },
    p => { p.contract.attemptId = first.contract.attemptId },
    p => { p.contract.seed++ },
    p => { p.contract.status = 'completed' },
    p => { p.banked.pop() },
    p => { p.banked.push(p.banked[0]) },
    p => { p.history.push(p.contract) },
  ]) {
    const damaged = structuredClone(profile)
    corrupt(damaged)
    assert.throws(() => validateProfile(damaged))
  }
  assert.throws(() => finishAttempt(first, first.contract.attemptId, 'hauled', 'gutfin-shallow'))
  assert.equal(first.banked.length, 0)
})

test('swapping earned winches replaces the equipped effect and preserves both inventory instances', () => {
  // Seed 26 gives the second shallow haul a winch with +3 reel speed.
  const start = startContract(freshProfile(), 26, { ...starterRig, winch: 'geared-winch' })
  const profile = settle(settle(start))
  const rewards = structuredClone(profile.rewards)
  const [first, second] = rewards.map(reward => reward.item.id)
  const base = contractTuning(profile)
  const worn = equipItem(profile, first)
  assert.equal(contractTuning(worn).reelSpeed, base.reelSpeed + 2)
  const swapped = equipItem(worn, second)
  assert.deepEqual(swapped.equipped, { winch: second })
  assert.equal(contractTuning(swapped).reelSpeed, base.reelSpeed + 3)
  assert.deepEqual(swapped.rewards, rewards)

  const locked = lockEquipment(swapped)
  const restored = decodeProfile(JSON.parse(JSON.stringify(locked)))
  assert.deepEqual(contractTuning(restored), contractTuning(swapped))
  assert.throws(() => equipItem(restored, first), /frozen rig/)
  assert.throws(() => unequipSlot(restored, 'winch'), /frozen rig/)
  const retry = settle(restored, 'failed')
  assert.deepEqual(retry.rewards, rewards)
  const empty = unequipSlot(retry, 'winch')
  assert.deepEqual(empty.equipped, {})
  assert.deepEqual(contractTuning(empty), base)
  assert.deepEqual(empty.rewards, rewards)
  assert.deepEqual(equipItem(empty, first).equipped, { winch: first })
})

test('duplicate settlement leaves a single reward and equipped references must match an owned slot', () => {
  const active = startContract(freshProfile(), 42, starterRig)
  const banked = settle(active)
  const reloaded = decodeProfile(JSON.parse(JSON.stringify(banked)))
  const replayed = finishAttempt(reloaded, active.contract.attemptId, 'hauled', 'wisp-shallow')
  assert.equal(replayed, reloaded)
  assert.deepEqual(replayed.rewards, banked.rewards)
  assert.equal(replayed.rewards.length, 1)
  const id = banked.rewards[0].item.id
  assert.throws(() => equipItem(banked, 'missing'), /Unknown inventory item/)
  for (const equipped of [{ winch: 'missing' }, { chain: id }, { hook: id, winch: id }]) {
    assert.throws(() => decodeProfile({ ...banked, equipped }), /Invalid equipped item/)
  }
})

test('heavy current applies load and bonus XP to each banked haul across reloads', () => {
  const rig = { ...starterRig, winch: 'geared-winch' }
  const start = startContract(freshProfile(), 42, rig, 'heavy-current')
  let next = settle(start, 'failed')
  assert.equal(contractTuning(next).tensionLoad, 22)
  assert.deepEqual(next.rewards, [])
  for (const expected of [15, 45, 23]) {
    next = decodeProfile(JSON.parse(JSON.stringify(settle(next))))
    assert.equal(next.rewards.at(-1).xp, expected)
    assert.equal(next.rewards.at(-1).item.provenance.xpBonus, 5)
  }
  const repeat = startContract(next, 42, rig)
  assert.equal(contractTuning(repeat).tensionLoad, 19)
  assert.equal(settle(repeat).rewards.at(-1).xp, 10)
  const damaged = structuredClone(next)
  delete damaged.contract.modifier
  assert.throws(() => validateProfile(damaged))
  assert.throws(() => startContract(freshProfile(), 42, rig, 'unknown'))
})

test('saved contracts from before modifiers keep their base load and recorded payouts', () => {
  const old = settle(startContract(freshProfile(), 42, { ...starterRig, winch: 'geared-winch' }))
  delete old.contract.modifier
  assert.deepEqual(decodeProfile(structuredClone(old)), old)
  assert.equal(contractTuning(old).tensionLoad, 19)
  assert.equal(settle(old).rewards.at(-1).xp, 40)
})

test('tagged P2.4 inventory, receipts and gear survive migration and the first shared-map bank', async () => {
  for (const [file, expectedXP, expectedTokens] of [['p24-before', 10, 0], ['p24-after', 78, 1]]) {
    const raw = JSON.parse(await readFile(new URL('../Docs/Fixtures/' + file + '.json', import.meta.url), 'utf8'))
    const profile = decodeProfile(structuredClone(raw))
    assert.equal(profile.schemaVersion, 3)
    assert.equal(profile.contract, null)
    assert.equal(profile.survey, null)
    assert.deepEqual(profile.settings, raw.settings)
    assert.deepEqual(profile.rewards, raw.rewards)
    assert.deepEqual(profile.equipped, raw.equipped)
    assert.deepEqual(profile.workshopRig, raw.workshopRig ?? raw.contract.rig)
    assert.deepEqual(profile.banked, raw.banked)
    assert.equal(profile.rewards.reduce((sum, reward) => sum + reward.xp, 0), expectedXP)
    assert.equal(profile.rewards.reduce((sum, reward) => sum + reward.bossTokens, 0), expectedTokens)
    const status = raw.contract.status === 'active' ? 'retreated' : raw.contract.status
    assert.deepEqual(profile.history, [...raw.history, { ...raw.contract, status }])
    assert.equal(finishAttempt(profile, raw.contract.attemptId, 'hauled'), profile)
    const active = beginSurvey(profile, 42)
    const next = settleSurvey(active, active.survey.attemptId, 'hauled', 'chain-eater', 74.125)
    assert.equal(settleSurvey(next, active.survey.attemptId, 'hauled', 'chain-eater', 74.125), next)
    validateProfile(next)
    assert.equal(next.rewards.at(-1).xp, 40)
    assert.equal(next.rewards.at(-1).item.provenance.first, false)
    assert.deepEqual(next.rewards.slice(0, -1), raw.rewards)
  }
})

test('P2.1 reward backfill precedes closure of a partial cast contract', async () => {
  const legacy = JSON.parse(await readFile(new URL('../Docs/Fixtures/p24-before.json', import.meta.url), 'utf8'))
  const expected = decodeProfile(legacy)
  const v1 = { ...legacy, schemaVersion: 1 }
  delete v1.rewards
  delete v1.equipped
  delete v1.contract.equipmentLocked
  assert.deepEqual(decodeProfile(v1), expected)
})

test('shared survey banks any order once, including side catches, and preserves its bank after failure', () => {
  let profile = beginSurvey(freshProfile(), 21, starterRig, 'heavy-current')
  assert.equal(beginSurvey(profile, 321), profile)
  for (const [i, target] of ['gutfin', 'shardback', 'chain-eater', 'wisp'].entries()) {
    const before = profile
    const attempt = profile.survey.attemptId
    if (i > 0) {
      profile = lockSurveyEquipment(equipItem(profile, profile.rewards[0].item.id))
      assert.throws(() => unequipSlot(profile, 'winch'), /frozen rig/)
    }
    profile = settleSurvey(profile, attempt, 'hauled', target, 99 - i * 0.1)
    assert.equal(settleSurvey(profile, attempt, 'hauled', target, 99 - i * 0.1), profile)
    assert.equal(settleSurvey(profile, profile.survey.attemptId, 'hauled', target, 99 - i * 0.1), profile)
    assert.equal(profile.rewards.at(-1).item.provenance.xpBonus, 5)
    assert.equal(profile.rewards.length, before.rewards.length + 1)
    assert.deepEqual(decodeProfile(structuredClone(profile)), profile)
    if (i === 1) {
      const prior = profile
      const failureId = profile.survey.attemptId
      profile = settleSurvey(lockSurveyEquipment(profile), failureId, 'failed', 'chain-eater', 0)
      assert.equal(settleSurvey(profile, failureId, 'failed'), profile)
      assert.deepEqual(profile.banked, prior.banked)
      assert.deepEqual(profile.rewards, prior.rewards)
      assert.deepEqual(profile.survey.captures, prior.survey.captures)
      assert.equal(profile.survey.integrity, prior.survey.integrity)
      assert.equal(profile.survey.failures, 1)
      validateProfile(profile)
    }
  }
  assert.equal(profile.survey.status, 'completed')
  assert.equal(endSurvey(profile), profile)
  const repeat = beginSurvey(profile, 21)
  assert.equal(repeat.surveyHistory.length, 1)
  assert.notEqual(repeat.survey.id, profile.survey.id)
  assert.notEqual(repeat.survey.seed, profile.survey.seed)
  assert.equal(repeat.survey.integrity, 100)
  const retreat = endSurvey(repeat)
  assert.equal(retreat.survey.status, 'retreated')
  assert.deepEqual(retreat.rewards, profile.rewards)
  validateProfile(retreat)
})

test('survey load rejects inconsistent origins, objectives, receipts, wear and rewards', () => {
  const active = beginSurvey(freshProfile(), 42)
  const once = settleSurvey(active, active.survey.attemptId, 'hauled', 'shardback', 67.4)
  assert.throws(() => settleSurvey(active, active.survey.attemptId, 'hauled', 'not-a-creature', 100))
  assert.throws(() => settleSurvey(once, once.survey.attemptId, 'hauled', 'gutfin', 90))
  for (const change of [
    p => { p.survey.origin.x++ },
    p => { p.survey.targets[0] = 'shardback' },
    p => { p.survey.captures[0].targetId = 'gutfin' },
    p => { p.survey.captures.push(p.survey.captures[0]) },
    p => { p.survey.status = 'completed' },
    p => { p.survey.captures[0].attempt = 2 },
    p => { p.survey.integrity++ },
    p => { p.survey.captures[0].integrity = NaN },
    p => { p.rewards[0].item.provenance.seed++ },
    p => { p.banked[0] += '-extra' },
  ]) {
    const corrupted = structuredClone(once)
    change(corrupted)
    assert.throws(() => decodeProfile(corrupted))
  }
})

test('Fork Landing stays open across retreats, reloads and later Bell departures', () => {
  const saved = freshProfile()
  const ride = profile => beginSurvey(profile, 77, starterRig, 'standard', 'fork-landing')
  assert.throws(() => ride(saved), /Reach Fork Landing/)
  const first = beginSurvey(saved, 42)
  const id = first.survey.attemptId
  assert.equal(discoverMooring(first, 'previous-attempt'), first)
  assert.throws(() => dockSurvey(first, id), /Reach Fork Landing/)
  assert.throws(() => settleSurvey(first, id, 'hauled', 'gutfin', 97, 'fork-landing'), /Reach Fork Landing/)
  const discovered = discoverMooring(first, id)
  assert.equal(discoverMooring(discovered, id), discovered)
  assert.deepEqual(discovered.survey.origin, first.survey.origin)
  const docked = dockSurvey(discovered, id)
  assert.equal(dockSurvey(docked, id), docked)
  assert.notDeepEqual(docked.survey.origin, first.survey.origin)
  assert.deepEqual(decodeProfile(structuredClone(docked)), docked)
  const next = ride(endSurvey(docked))
  assert.deepEqual(next.survey.origin, docked.survey.origin)
  const attempt = next.survey.attemptId
  const atLanding = settleSurvey(next, attempt, 'hauled', 'gutfin', 89.5, 'fork-landing')
  assert.equal(atLanding.survey.captures[0].bank, 'fork-landing')
  assert.deepEqual(atLanding.survey.origin, docked.survey.origin)
  assert.equal(settleSurvey(atLanding, attempt, 'hauled', 'gutfin', 89.5, 'fork-landing'), atLanding)
  const reopened = decodeProfile(structuredClone(atLanding))
  const continued = settleSurvey(lockSurveyEquipment(reopened), reopened.survey.attemptId, 'hauled', 'wisp', 88)
  assert.equal(continued.rewards.length, 2)
  assert.deepEqual(continued.survey.captures.map(catchInfo => catchInfo.bank), ['fork-landing', 'fork-landing'])
  assert.deepEqual(continued.survey.origin, docked.survey.origin)
  assert.throws(() => decodeProfile({ ...continued, openMoorings: [] }))
  assert.throws(() => decodeProfile({ ...saved, openMoorings: ['unknown'] }))
  // Profiles written by S5 have neither the unlock list nor a bank per capture.
  const old = settleSurvey(first, id, 'hauled', 'wisp', 99)
  delete old.survey.captures[0].bank
  assert.deepEqual(decodeProfile(structuredClone(old)), old)
})

test('one landing service survives reload and allows a repaired rig to bank a dim-water specimen', () => {
  const fresh = beginSurvey(freshProfile(), 42)
  const opened = discoverMooring(fresh, fresh.survey.attemptId)
  const first = settleSurvey(opened, opened.survey.attemptId, 'hauled', 'shardback', 38, 'fork-landing',
    { dimmed: false, serviceUsed: false, fuel: 62 })
  const active = lockSurveyEquipment(first)
  assert.equal(serviceSurvey(first, first.survey.attemptId, true), first)
  assert.equal(serviceSurvey(active, fresh.survey.attemptId, true), active)
  assert.throws(() => serviceSurvey(fresh, fresh.survey.attemptId, true), /Reach Fork Landing/)
  const serviced = serviceSurvey(active, active.survey.attemptId, true)
  assert.equal(serviced.survey.integrity, 100)
  assert.deepEqual(serviced.survey.lantern, { fuel: 100, dimmed: true, serviceUsed: true })
  assert.equal(serviceSurvey(serviced, active.survey.attemptId, true), serviced)
  const restored = decodeProfile(structuredClone(serviced))
  const rare = settleSurvey(restored, restored.survey.attemptId, 'hauled', 'ember-wisp', 95, 'fork-landing',
    { dimmed: true, serviceUsed: true, fuel: 93.4 })
  validateProfile(rare)
  assert.equal(rare.rewards[1].xp, 16)
  assert.equal(rare.rewards[1].item.provenance.species, 'wisp')
  assert.equal(settleSurvey(rare, restored.survey.attemptId, 'hauled', 'ember-wisp', 95), rare)
  const again = lockSurveyEquipment(rare)
  assert.equal(serviceSurvey(again, again.survey.attemptId, false), again)
  assert.throws(() => settleSurvey(again, again.survey.attemptId, 'hauled', 'gutfin', 94, 'town',
    { dimmed: false, serviceUsed: true, fuel: 100 }), /lantern checkpoint/)
  let ended = settleSurvey(again, again.survey.attemptId, 'hauled', 'gutfin', 90)
  ended = settleSurvey(lockSurveyEquipment(ended), ended.survey.attemptId, 'hauled', 'chain-eater', 89)
  assert.equal(ended.survey.status, 'completed')
  validateProfile(ended)
  const next = beginSurvey(ended, 43)
  assert.deepEqual(next.survey.lantern, { fuel: 100, dimmed: false, serviceUsed: false })
  for (const corrupt of [
    p => { p.survey.serviceAttempt = 0 }, p => { p.survey.serviceAttempt = 8 },
    p => { p.survey.lantern.fuel = -1 }, p => { p.survey.lantern.serviceUsed = false },
    p => { delete p.survey.serviceAttempt; p.survey.lantern.serviceUsed = false },
  ]) {
    const changed = structuredClone(rare)
    corrupt(changed)
    assert.throws(() => decodeProfile(changed))
  }
})
