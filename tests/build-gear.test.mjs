import assert from 'node:assert/strict'
import test from 'node:test'
import { buildChoices, buildPresets, buildSlots, starterBuildLoadout, surveyAffixes, surveyBases,
  surveyUniques, validateBuildLoadout } from '../dist/build-gear.js'
import { starterRig } from '../dist/practice.js'
import { surveyRigTuning } from '../dist/dive-rig.js'
import { describeItem, rollReward, rollSurveyReward, validateReward, validateSurveyReward } from '../dist/rewards.js'

function capture(seed, species = 'wisp', first = false) {
  return { transactionId: 'survey-1/' + species, attemptId: 'survey-1/attempt-1', seed, species, targetId: species, first }
}

test('all five slots and three core utilities have equal-access workshop fittings', () => {
  assert.equal(surveyBases.length, 12)
  assert.equal(surveyUniques.length, 5)
  assert.equal(new Set([...surveyBases, ...surveyUniques].map(p => p.id)).size, 17)
  assert.equal(new Set(surveyAffixes.map(a => a.stat)).size, 12)
  assert.equal(new Set(surveyAffixes.map(a => a.id)).size, 12)
  for (const slot of buildSlots) {
    const loans = buildChoices(slot).map(p => p.id)
    assert.deepEqual(loans.slice(1), surveyBases.filter(p => p.slot === slot).map(p => p.id))
    assert.ok(surveyAffixes.filter(a => a.slots.includes(slot)).length >= 2)
  }
  const utilities = buildPresets.map(preset => {
    validateBuildLoadout(preset.loadout)
    return surveyRigTuning(starterRig, [], 'standard', preset.loadout).build
  })
  assert.deepEqual(utilities, [0, 1, 2, 3])
  for (const invalid of [{ ...starterBuildLoadout(), core: 'ghost-eye' }, {},
    { ...starterBuildLoadout(), hook: 'weight-of-sins' }, { ...starterBuildLoadout(), extra: 'standard' }]) {
    assert.throws(() => validateBuildLoadout(invalid))
  }
})

test('survey drops cover twelve bases, twelve affix families and all five boss rules', () => {
  const found = new Map(), families = new Set()
  for (const species of ['wisp', 'chain-eater']) {
    for (let seed = 0; seed < 1024; seed++) {
      const source = capture(seed, species)
      const prize = rollSurveyReward(source)
      validateSurveyReward(JSON.parse(JSON.stringify(prize)), source)
      assert.deepEqual(rollSurveyReward(source), prize)
      const { item } = prize
      found.set(item.baseId, item)
      for (const roll of item.affixes) families.add(roll.id)
      assert.equal(new Set(item.affixes.map(a => a.stat)).size, item.affixes.length)
      if (item.rarity === 'Unique') assert.equal(species, 'chain-eater')
    }
  }
  assert.deepEqual(new Set(found.keys()), new Set([...surveyBases, ...surveyUniques].map(p => p.id)))
  assert.deepEqual(families, new Set(surveyAffixes.map(a => a.id)))
  for (const unique of surveyUniques) {
    assert.equal(surveyRigTuning(starterRig, [found.get(unique.id)], 'standard').rules, unique.rule)
    assert.ok(describeItem(found.get(unique.id)).includes(unique.description))
  }
})

test('earned parts replace one matching fitting and apply their affixes exactly once', () => {
  const source = capture(42, 'wisp', true), item = rollSurveyReward(source).item
  const preset = buildPresets.find(p => p.id === 'storm').loadout
  const tuned = (items, parts = preset) => surveyRigTuning(starterRig, items, 'standard', parts)
  const loaners = tuned([])
  const owned = tuned([item])
  assert.deepEqual(owned, { ...loaners, reelSpeed: loaners.reelSpeed + 26 })
  assert.deepEqual(tuned([item], { ...preset, winch: 'braced-winch' }), owned)
  assert.deepEqual(tuned([item], { ...preset, winch: 'standard' }), owned)
  assert.deepEqual(surveyRigTuning({ ...starterRig, winch: 'geared-winch' }, [item], 'standard', preset), owned)
  assert.match(describeItem(item), /\+26 haul speed/)
  assert.throws(() => tuned([item, item]))
  assert.equal(tuned([rollReward(source).item], starterBuildLoadout()).reelSpeed, 124)
})

test('survey ledger accepts v1 drops and rejects illegal v2 submissions without rerolling', () => {
  const first = capture(42, 'wisp', true)
  validateSurveyReward(rollReward(first), first)
  assert.throws(() => validateReward(rollSurveyReward(first), first))
  const source = capture(0)
  const wrong = change => {
    const prize = rollSurveyReward(source)
    change(prize)
    assert.throws(() => validateSurveyReward(prize, source), /Invalid reward/)
  }
  wrong(p => { p.item.provenance.version = 9 })
  wrong(p => { p.item.provenance.first = true })
  wrong(p => { p.item.baseId = 'not-a-gear-id' })
  wrong(p => { p.item.id += 'copy' })
  wrong(p => { p.item.rarity = 'Unique' })
  wrong(p => { p.item.affixes = [{ id: 'swift', stat: 'steerSpeed', value: 3 }] })
  wrong(p => { p.item.affixes = [{ id: 'swift', stat: 'reelSpeed', value: 9 }] })
  wrong(p => {
    p.item = { ...p.item, baseId: 'quickspool', slot: 'winch', name: 'Quickspool winch', rarity: 'Magic',
      affixes: Array.from({ length: 2 }, () => ({ id: 'swift', stat: 'reelSpeed', value: 2 })) }
  })
})
