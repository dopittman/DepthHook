import test from 'node:test'
import assert from 'node:assert/strict'
import { freshProfile, beginSurvey, settleSurvey, endSurvey, decodeProfile } from '../dist/contract.js'
import { campaignStatus, expeditionOptions, redeemSignature, settleExpeditionEvent, startExpedition } from '../dist/expedition-profile.js'

function clearedVerge() {
  const dive = beginSurvey(freshProfile(), 42)
  return endSurvey(settleSurvey(dive, dive.survey.attemptId, 'hauled', 'chain-eater', 80))
}
test('a regional expedition resumes at its bank, preserves unique receipts and cannot overlap a Verge survey', () => {
  assert.throws(() => startExpedition(freshProfile(), 'carry', 8))
  const starter = clearedVerge()
  assert.throws(() => startExpedition(starter, 'carry', 8, 'rib-landing'))
  const current = startExpedition(starter, 'expedition', 8)
  const id = current.campaign.active.id
  assert.throws(() => beginSurvey(current, 17))
  const found = settleExpeditionEvent(current, id, {type:'mooring-reached'})
  const docked = settleExpeditionEvent(found, id, {type:'docked'})
  const bank = {type:'banked',targetId:'reliquary',integrity:97}
  const first = settleExpeditionEvent(docked,id,bank)
  assert.equal(settleExpeditionEvent(first,id,bank),first)
  assert.deepEqual(expeditionOptions(decodeProfile(JSON.parse(JSON.stringify(first)))).banked,['reliquary'])
  assert.equal(expeditionOptions(first).start,'rib-landing')
  assert.equal(campaignStatus(first).materials['Reliquary silver'],3)
  const retreated = settleExpeditionEvent(first,id,{type:'aborted'})
  assert.equal(retreated.campaign.history[0].outcome,'retreated')
  assert.equal(settleExpeditionEvent(retreated,id,bank),retreated)
  const next = startExpedition(retreated,'carry',8,'rib-landing')
  assert.equal(next.campaign.active.seed,9)
  assert.deepEqual(decodeProfile(structuredClone(next)),next)
})
test('repeat boss hunts fund a chosen regional signature with a portable winch effect', () => {
  let profile = clearedVerge()
  for (let count=0, seed=1; count < 12; seed++) {
    if ((Math.imul(seed ^ 0x811c9dc5,16777619)>>>0)%10 === 0) continue
    profile = startExpedition(profile,'mawspawn',seed)
    profile = settleExpeditionEvent(profile,profile.campaign.active.id,{type:'banked',targetId:'mawspawn'})
    count++
  }
  assert.equal(campaignStatus(profile).hasSignature,false)
  const claimed = redeemSignature(profile)
  assert.equal(redeemSignature(claimed),claimed)
  assert.equal(campaignStatus(claimed).tokens,0)
  const next = {...claimed,buildLoadout:{hook:'standard',chain:'standard',winch:'maw-spring',core:'standard',relic:'standard'}}
  assert.deepEqual(decodeProfile(structuredClone(next)),next)
  const expedition = startExpedition(next,'carry',60)
  assert.equal(expeditionOptions(expedition).tuning.reelSpeed,116)
  assert.equal(expeditionOptions(expedition).tuning.rules & 16,16)
  assert.throws(() => decodeProfile({...clearedVerge(),buildLoadout:next.buildLoadout}))
})

test('deeper departures follow banked bosses and Witness choices survive reload exactly once', () => {
  const verge = clearedVerge()
  assert.throws(() => startExpedition(verge, 'ossuary-carry', 7))
  function finishBoss(profile, order, targetId) {
    const next = startExpedition(profile, order, 7)
    return settleExpeditionEvent(next, next.campaign.active.id, { type: 'banked', targetId })
  }
  const hollow = finishBoss(verge, 'mawspawn', 'mawspawn')
  assert.throws(() => startExpedition(hollow, 'veil-leviathan', 1))
  for (const choice of ['free','trade','haul']) {
    const town = startExpedition(hollow, 'ossuary-expedition', 9)
    const id = town.campaign.active.id
    const event = choice === 'haul' ? { type:'banked', targetId:'salt-witness' } : { type:'bargain-resolved', choice }
    const resolved = settleExpeditionEvent(town, id, event)
    const loaded = decodeProfile(structuredClone(resolved))
    assert.equal(settleExpeditionEvent(loaded,id,event),loaded)
    assert.equal(settleExpeditionEvent(loaded,id,{type:'banked',targetId:'salt-witness'}),loaded)
    const status = campaignStatus(loaded)
    assert.equal(status.witnessFavor,Number(choice === 'free'))
    assert.equal(status.materials['Witness salt'] ?? 0,choice === 'trade' ? 3 : 0)
    assert.equal(status.materials['Salt pearl'] ?? 0,choice === 'haul' ? 2 : 0)
  }
  const ossuary = finishBoss(hollow, 'ossuary-saint', 'ossuary-saint')
  const veil = finishBoss(ossuary, 'veil-leviathan', 'hollow-leviathan')
  assert.equal(campaignStatus(decodeProfile(structuredClone(veil))).pinnacleCleared,true)
})
