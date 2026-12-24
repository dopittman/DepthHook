import assert from 'node:assert/strict'
import test from 'node:test'
import { beginSurvey, decodeProfile, endSurvey, equipItem, freshProfile, settleSurvey } from '../dist/contract.js'
import { inventoryItems, redeemUnique, tokenBalance, uniquePrice } from '../dist/token-exchange.js'

const order = (p, id) => beginSurvey(p, 42, undefined, 'standard', 'town', id)
const haul = (p, id) => settleSurvey(p, p.survey.attemptId, 'hauled', id, 95)

test('focused orders unlock from prior catches, distinguish the elite Wisp and resume after reload', () => {
  const fresh = freshProfile()
  assert.throws(() => order(fresh, 'elite'), /unavailable/)
  assert.throws(() => order(fresh, 'boss'), /unavailable/)
  const quick = haul(order(fresh, 'quick'), 'wisp')
  assert.equal(quick.survey.status, 'completed')
  const hunting = haul(order(quick, 'elite'), 'wisp')
  assert.equal(hunting.survey.status, 'active')
  const elite = haul(decodeProfile(structuredClone(hunting)), 'ember-wisp')
  assert.equal(elite.survey.status, 'completed')
  const salvage = haul(order(elite, 'salvage'), 'shardback')
  assert.equal(salvage.survey.status, 'completed')
  assert.deepEqual(decodeProfile(structuredClone(salvage)), salvage)
})

test('a funded token exchange grants the selected equippable unique once and never debits normal boss entry', () => {
  let profile = endSurvey(haul(order(freshProfile(), 'survey'), 'chain-eater'))
  for (let i = 1; i < uniquePrice; i++) {
    assert.throws(() => redeemUnique(profile, 'maw-coil'), /Insufficient/)
    profile = haul(order(profile, 'boss'), 'chain-eater')
  }
  const redeemed = redeemUnique(profile, 'maw-coil')
  assert.equal(tokenBalance(redeemed), 0)
  assert.equal(redeemUnique(redeemed, 'maw-coil'), redeemed)
  assert.deepEqual(redeemed.banked, profile.banked)
  const item = inventoryItems(redeemed).find(item => item.id === 'token-exchange/maw-coil')
  const equipped = equipItem(redeemed, item.id)
  assert.deepEqual(decodeProfile(structuredClone(equipped)), equipped)
  assert.equal(order(equipped, 'boss').survey.status, 'active')
  const fabricated = structuredClone(equipped)
  fabricated.exchanges[0].afterHauls--
  assert.throws(() => decodeProfile(fabricated), /Unfunded/)
})
