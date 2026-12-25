import assert from 'node:assert/strict'
import test from 'node:test'
import { beginSurvey, decodeProfile, freshProfile, settleSurvey } from '../dist/contract.js'
import { baseDiveRig, createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { allocatePassives, applyPassives, passiveBranches, passiveBudget, passiveOrigin, passives, validatePassives } from '../dist/passives.js'

function earnWisp(profile) {
  const survey = beginSurvey(profile, 42, undefined, 'standard', 'town', 'quick')
  return settleSurvey(survey, survey.survey.attemptId, 'hauled', 'wisp', 100)
}

test('banked XP unlocks connected passives, validating allocations on confirmation and import', () => {
  const fresh = freshProfile(), first = earnWisp(fresh)
  assert.equal(passiveBudget(fresh), 0)
  assert.equal(passiveBudget(first), 1)
  const spend = allocatePassives(first, ['ballast'])
  assert.deepEqual(decodeProfile(JSON.parse(JSON.stringify(spend))), spend)
  assert.equal(allocatePassives(spend, ['ballast']), spend)
  assert.equal(first.passives, undefined)
  for (const ids of [['ballast', 'crosscurrent'], ['ballast', 'ballast'], ['dead-lift'], ['unknown']]) {
    assert.throws(() => allocatePassives(first, ids))
    assert.throws(() => decodeProfile({ ...first, passives: ids }))
  }
  assert.throws(() => validatePassives({ ...first, passives: null }))
  const active = beginSurvey(spend, 42)
  assert.throws(() => allocatePassives(active, []), /town/)
  assert.deepEqual(allocatePassives(spend, []).rewards, first.rewards)

  let veteran = first
  while (passiveBudget(veteran) < 9) veteran = earnWisp(veteran)
  assert.equal(passiveBudget(earnWisp(earnWisp(earnWisp(veteran)))), 9)
  for (const branch of passiveBranches) {
    const nodes = passives.filter(node => node.branch === branch)
    assert.equal(nodes.length, 6)
    const learned = []
    for (const node of nodes) {
      assert.ok(node.requires.every(prerequisite => prerequisite === passiveOrigin.id || learned.includes(prerequisite)))
      learned.push(node.id)
      validatePassives(allocatePassives(veteran, learned))
    }
    const fitted = allocatePassives(veteran, [...learned].reverse())
    assert.deepEqual(fitted.passives, learned)
    assert.throws(() => allocatePassives(fitted, learned.slice(1)), /prerequisite/)
    assert.deepEqual(applyPassives(baseDiveRig, [...learned].reverse()),
      applyPassives(baseDiveRig, decodeProfile(JSON.parse(JSON.stringify(fitted))).passives))
  }
})

test('a free respec trades a faster Wisp haul for six metres of scouting line in practice at 30 and 60 fps', () => {
  const recording = diveRecordings.find(entry => entry.id === 'verge-steer-and-haul-v2')
  const hauler = allocatePassives(earnWisp(freshProfile()), ['ballast'])
  const scout = allocatePassives(hauler, ['sounding-line'])
  function practice(profile, fps) {
    const tuning = applyPassives({ ...baseDiveRig, reach: 800 }, profile.passives)
    const run = createDiveRun(recording.seed, recording.commands, tuning)
    try {
      for (let frame = 0; frame < recording.endTick * fps / 30; frame++) run.advance(1000 / fps)
      assert.equal(run.snapshot().phase, 'hauled')
      return { reach: run.snapshot().reach, tick: run.events().at(-1).tick }
    } finally { run.dispose() }
  }
  const lift = practice(hauler, 30), range = practice(scout, 30)
  assert.equal(lift.reach + 60, range.reach)
  assert.ok(lift.tick < range.tick)
  assert.deepEqual(practice(hauler, 60), lift)
  assert.deepEqual(practice(scout, 60), range)
  assert.deepEqual(hauler.rewards, scout.rewards)
})
