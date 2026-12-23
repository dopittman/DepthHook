import assert from 'node:assert/strict'
import test from 'node:test'
import { contractTuning, decodeProfile, equipItem, freshProfile, startContract, finishAttempt,
  lockEquipment, retreat, unequipSlot, validateProfile, stages } from '../dist/contract.js'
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
