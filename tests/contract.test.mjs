import assert from 'node:assert/strict'
import test from 'node:test'
import { freshProfile, startContract, finishAttempt, retreat, validateProfile, stages } from '../dist/contract.js'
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
