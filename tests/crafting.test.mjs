import { rescueOdda } from '../dist/town.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { beginSurvey, contractTuning, decodeProfile, endSurvey, equipItem, finishAttempt, freshProfile, lockSurveyEquipment,
  settleSurvey, startContract, unequipSlot } from '../dist/contract.js'
import { affixSealed, honeAffix, setAffixSeal, craftingScrap, isItemLocked, rerollAffix, rerollCost, rollRange, salvageItems, salvageYield, setItemLock } from '../dist/crafting.js'
import { surveyRigTuning } from '../dist/dive-rig.js'
import { starterTuning } from '../dist/domain.js'
import { starterRig } from '../dist/practice.js'
import { inventoryItems, rawInventoryItems } from '../dist/token-exchange.js'

function earnLegacyGear() {
  let p = startContract(freshProfile(), 26, starterRig)
  for (let i = 0; i < 3; i++) p = finishAttempt(p, p.contract.attemptId, 'hauled')
  const diving = beginSurvey(p, 100)
  return endSurvey(rescueOdda(diving, diving.survey.attemptId))
}
function earnSurveyGear(seed) {
  let p = beginSurvey(freshProfile(), seed)
  p = rescueOdda(p, p.survey.attemptId)
  for (const [i, species] of ['wisp', 'chain-eater', 'gutfin'].entries()) {
    if (i) p = lockSurveyEquipment(p)
    p = settleSurvey(p, p.survey.attemptId, 'hauled', species, 90)
  }
  return p
}
const reload = p => decodeProfile(JSON.parse(JSON.stringify(p)))

test('protected items reject an entire bulk salvage, and lock status survives reload', () => {
  const base = earnLegacyGear()
  const [kept, locked, spare] = inventoryItems(base)
  const protectedGear = reload(setItemLock(equipItem(base, kept.id), locked.id, true))
  assert.equal(isItemLocked(protectedGear, locked.id), true)
  for (const ids of [[spare.id, kept.id], [spare.id, locked.id], [spare.id, 'missing'], [spare.id, spare.id], []]) {
    assert.throws(() => salvageItems(protectedGear, ids))
    assert.equal(craftingScrap(protectedGear), 0)
    assert.deepEqual(inventoryItems(protectedGear), [kept, locked, spare])
  }
  const unlocked = setItemLock(protectedGear, locked.id, false)
  const sold = reload(salvageItems(unlocked, [locked.id, spare.id]))
  assert.deepEqual(inventoryItems(sold), [kept])
  assert.deepEqual(rawInventoryItems(sold), [kept, locked, spare])
  assert.equal(craftingScrap(sold), salvageYield(locked) + salvageYield(spare))
  assert.throws(() => salvageItems(sold, [locked.id]))
  const emptied = reload(salvageItems(unequipSlot(sold, kept.slot), [kept.id]))
  assert.deepEqual(inventoryItems(emptied), [])
  assert.deepEqual(emptied.rewards, base.rewards)
})

test('a chosen reroll spends Scrap once, keeps the drop and provenance, and restores the altered stat on legacy and survey rigs', () => {
  for (const base of [earnLegacyGear(), earnSurveyGear(42)]) {
    const [target, feed] = inventoryItems(base)
    assert.equal(target.affixes[0].id, 'swift')
    assert.deepEqual([rollRange(target, 'swift').min, rollRange(target, 'swift').max], [1, 3])
    assert.throws(() => rerollAffix(base, target.id, 'swift'), /Scrap/)
    const funded = salvageItems(base, [feed.id])
    const cash = craftingScrap(funded)
    assert.throws(() => rerollAffix(funded, target.id, 'extended'), /eligible/)
    assert.throws(() => rerollAffix(setItemLock(funded, target.id, true), target.id, 'swift'), /unlock/)
    assert.throws(() => rerollAffix(equipItem(funded, target.id), target.id, 'swift'), /Unequip/)
    const crafted = reload(rerollAffix(funded, target.id, 'swift'))
    // Retry from the interrupted pre-save state reproduces the exact stored debit and roll.
    assert.deepEqual(rerollAffix(funded, target.id, 'swift'), crafted)
    const gear = inventoryItems(crafted)[0], roll = gear.affixes[0].value
    assert.ok(roll >= 1 && roll <= 3)
    assert.deepEqual(gear.provenance, target.provenance)
    assert.deepEqual(crafted.rewards, base.rewards)
    assert.equal(craftingScrap(crafted), cash - rerollCost)
    const empty = surveyRigTuning(starterRig, [], 'standard')
    assert.equal(surveyRigTuning(starterRig, [gear], 'standard').reelSpeed, empty.reelSpeed + roll * 13)
    if (gear.provenance.version === 1) {
      const equipped = startContract(equipItem({ ...crafted, survey: null }, gear.id), 27, starterRig)
      const plain = startContract({ ...crafted, survey: null }, 27, starterRig)
      assert.equal(contractTuning(equipped).reelSpeed, (contractTuning(plain).reelSpeed ?? starterTuning.reelSpeed) + roll)
      assert.throws(() => salvageItems(plain, [target.id]), /town/)
    }
    for (const mutate of [
      p => p.crafting.operations.reverse(),
      p => { p.crafting.operations[0].afterHauls = 0 },
      p => { p.crafting.operations[1].affixId = 'illegal' },
      p => { p.crafting.operations[1].value = 999 },
      p => { p.crafting.operations.push(p.crafting.operations[0]) },
      p => { p.crafting.locked.push(feed.id) },
    ]) {
      const corrupt = structuredClone(crafted)
      mutate(corrupt)
      assert.throws(() => reload(corrupt))
    }
  }
})

test('unique effects remain fixed and the historical recovery receipt verifies even if the Coil is later salvaged', () => {
  let p, coil
  for (let seed = 0; seed < 4096 && !coil; seed++) {
    p = beginSurvey(freshProfile(), seed)
    p = settleSurvey(p, p.survey.attemptId, 'hauled', 'wisp', 50)
    p = settleSurvey(lockSurveyEquipment(p), p.survey.attemptId, 'hauled', 'chain-eater', 40)
    coil = inventoryItems(p).find(item => item.baseId === 'maw-coil')
  }
  assert.ok(coil)
  p = settleSurvey(lockSurveyEquipment(equipItem(p, coil.id)), p.survey.attemptId, 'hauled', 'shardback', 55)
  assert.equal(p.survey.captures.at(-1).recoveryItem, coil.id)
  p = endSurvey(p)
  p = beginSurvey(p, 12345)
  p = endSurvey(rescueOdda(p, p.survey.attemptId))
  const released = unequipSlot(p, 'chain')
  assert.throws(() => rerollAffix(released, coil.id, 'armor-restored'), /eligible/)
  const sold = reload(salvageItems(released, [coil.id]))
  assert.equal(rawInventoryItems(sold).find(item => item.id === coil.id).baseId, 'maw-coil')
  assert.ok(!inventoryItems(sold).some(item => item.id === coil.id))
  assert.equal(craftingScrap(sold), 8)
})

test('sealing protects a roll and honing charges once for a permanent bounded improvement', () => {
  const town = earnLegacyGear()
  const [item,...spares] = inventoryItems(town)
  const funded = salvageItems(town,spares.map(i=>i.id))
  const locked = reload(setAffixSeal(funded,item.id,'swift',true))
  assert.ok(affixSealed(locked,item.id,'swift'))
  assert.equal(setAffixSeal(locked,item.id,'swift',true),locked)
  assert.throws(()=>rerollAffix(locked,item.id,'swift'))
  assert.throws(()=>honeAffix(locked,item.id,'swift'))
  const open = setAffixSeal(locked,item.id,'swift',false)
  const improved = reload(honeAffix(open,item.id,'swift'))
  assert.equal(inventoryItems(improved)[0].affixes[0].value,3)
  assert.equal(craftingScrap(improved),craftingScrap(funded)-4)
  assert.throws(()=>honeAffix(improved,item.id,'swift'))
})

test('opt-in salvage converts only new duplicate Common bases at the bank', async () => {
  const {configureAutoSalvage} = await import('../dist/crafting.js')
  let profile = configureAutoSalvage(earnSurveyGear(42),true)
  let scrapped = false
  for (let i=0;i<200 && !scrapped;i++){
    const before = inventoryItems(profile), balance=craftingScrap(profile)
    const active=beginSurvey(profile,i,undefined,'standard','town','quick')
    const next=reload(settleSurvey(active,active.survey.attemptId,'hauled','wisp',100))
    const item=next.rewards.at(-1).item
    const shouldConvert = item.rarity==='Common' && before.some(old=>old.baseId===item.baseId)
    assert.equal(inventoryItems(next).some(old=>old.id===item.id),!shouldConvert)
    if(shouldConvert){
      assert.equal(craftingScrap(next),balance+salvageYield(item))
      assert.equal(settleSurvey(next,active.survey.attemptId,'hauled','wisp',100),next)
      scrapped=true
    }
    profile=next
  }
  assert.ok(scrapped)
  assert.equal(configureAutoSalvage(profile,false).crafting.autoCommon,undefined)
})
