import test from 'node:test'
import assert from 'node:assert/strict'
import { freshProfile, beginSurvey, settleSurvey, endSurvey, discoverMooring, lockSurveyEquipment, decodeProfile } from '../dist/contract.js'
import { chartStatus, launchChart, pinBranch } from '../dist/abyssal-chart.js'
import { startExpedition, endExpedition, settleExpeditionEvent, expeditionOptions } from '../dist/expedition-profile.js'
import { createExpeditionRun } from '../dist/hollow-encounter.js'
import { createMasteredPull } from '../dist/mastered-line.js'
import {
  claimMooringJob, crateSize, eightHours, lastMooringJob, lineMastery, mooringEarnings, offlineEstimate, settleLinePull,
  startMooringJob, stopMooringJob, suspendMooringJob, unloadCrate
} from '../dist/mooring-jobs.js'

const limits = { count: 100, material: 200, minutes: 480 }, start = 1800000000000
function mastered(times = 5, target = 'wisp') {
  let p = freshProfile()
  for (let i = 0; i < times; i++) {
    p = beginSurvey(p, 42 + i, undefined, 'standard', 'town', target === 'shardback' ? 'salvage' : target === 'wisp' ? 'quick' : 'survey')
    p = lockSurveyEquipment(p)
    p = discoverMooring(p, p.survey.attemptId)
    for (const id of target === 'gutfin' ? ['wisp', 'gutfin', 'chain-eater'] : [target]) p = settleSurvey(p, p.survey.attemptId, 'hauled', id, 100)
  }
  return decodeProfile(structuredClone(p))
}
function pull(p, manual = false, now = start) {
  const job = lastMooringJob(p), run = createMasteredPull(job)
  try {
    for (let i = 0; i < 1800 && !run.result(); i++) {
      const s = run.snapshot()
      if (manual && s.capture) {
        if (s.phase === 'latched' && s.capture.tension < 27) run.control('reel-start')
        if (s.phase === 'reeling' && s.capture.tension > 60) run.control('reel-stop')
      }
      run.advance(now + i * 1000 / 30)
    }
    assert.ok(run.result(), 'Missed catch at ' + JSON.stringify(run.snapshot().hook) + ' / ' + run.snapshot().phase)
    return { profile: settleLinePull(p, job.id, job.pulls.length, run.result(), now + Math.floor(run.result().ticks * 1000 / 30)), result: run.result() }
  } finally { run.dispose() }
}
// All persisted times are integer UTC milliseconds.
function oneMeasured() {
  const p = startMooringJob(mastered(), 'queue', 'smallest', { ...limits, count: 1 }, start)
  const run = createMasteredPull(lastMooringJob(p))
  try {
    while (!run.result() && run.snapshot().tick < 1500) run.advance(start)
    assert.equal(run.result()?.outcome, 'hauled')
    return settleLinePull(p, 'mooring-1', 0, run.result(), start + 30000)
  } finally { run.dispose() }
}
test('only known standard clears unlock the mooring; the repeat goes through a live latch, a manual takeover, and an exactly-once bank', () => {
  assert.throws(() => startMooringJob(mastered(4), 'queue', 'smallest', limits, start))
  const known = mastered()
  assert.deepEqual(lineMastery(known).eligible, ['wisp'])
  assert.throws(() => startMooringJob(known, 'queue', 'shardback', limits, start))
  assert.throws(() => startMooringJob(known, 'queue', 'chain-eater', limits, start))
  assert.throws(() => startMooringJob(known, 'offline', 'wisp', limits, start))
  const p = startMooringJob(known, 'queue', 'wisp', limits, start)
  for (const manual of [true, false]) {
    const result = pull(p, manual).result
    assert.equal(result.outcome, 'hauled')
    assert.equal(result.manual, manual)
    const next = settleLinePull(p, 'mooring-1', 0, result, start + 20000)
    assert.equal(settleLinePull(next, 'mooring-1', 0, result, start + 30000), next)
    assert.deepEqual(mooringEarnings(next), { xp: 3, crate: 1, materials: { 'Wisp filament': 1 } })
    assert.equal(lastMooringJob(next).stopped?.reason, manual ? 'manual override' : undefined)
    assert.deepEqual(decodeProfile(structuredClone(next)), next)
  }
})
test('count, material, defeat, overflow, elapsed and voluntary stops protect earlier settled pulls', () => {
  const p = mastered(), result = { ticks: 270, outcome: 'hauled' }
  for (const [settings, reason] of [[{ ...limits, count: 2 }, 'count'], [{ ...limits, material: 2 }, 'material cap'], [limits, 'full overflow']]) {
    let active = startMooringJob(p, 'queue', 'wisp', settings, start)
    const n = reason === 'full overflow' ? crateSize : 2
    for (let i = 0; i < n; i++) active = settleLinePull(active, 'mooring-1', i, result, start + 1000 * i)
    assert.equal(lastMooringJob(active).stopped.reason, reason)
    assert.equal(mooringEarnings(active).xp, n * 3)
    const emptied = unloadCrate(active)
    assert.equal(mooringEarnings(emptied).crate, 0)
    assert.equal(mooringEarnings(emptied).xp, n * 3)
    assert.deepEqual(decodeProfile(structuredClone(emptied)), emptied)
  }
  const a = startMooringJob(p, 'queue', 'wisp', { ...limits, minutes: 1 }, start)
  const banked = settleLinePull(a, 'mooring-1', 0, result, start + 12000)
  for (const [next, reason] of [[settleLinePull(banked, 'mooring-1', 1, { ticks: 50, outcome: 'defeat' }, start + 14000), 'defeat'],
  [settleLinePull(banked, 'mooring-1', 1, result, start + 65000), 'time limit'], [stopMooringJob(banked, 'mooring-1', start + 13000), 'player stop']]) {
    assert.equal(lastMooringJob(next).stopped.reason, reason)
    assert.equal(mooringEarnings(next).xp, 3)
  }
})
test('offline watch uses measured known material, floors rollback, caps elapsed and replays an interrupted claim exactly once', () => {
  const paid = oneMeasured(), begun = startMooringJob(paid, 'offline', 'wisp', limits, start + 60000), job = lastMooringJob(begun)
  assert.equal(job.secondsPerCatch, 600)
  const initial = job.started
  assert.equal(offlineEstimate(job, initial - 60000).captures, 0)
  assert.equal(offlineEstimate(job, initial + 599999).captures, 0)
  assert.equal(offlineEstimate(job, initial + 600000).captures, 1)
  const far = initial + 100 * eightHours
  assert.equal(offlineEstimate(job, far).elapsed, eightHours)
  assert.equal(offlineEstimate(job, far).captures, 48)
  const claim = claimMooringJob(begun, job.id, far)
  const retry = claimMooringJob(decodeProfile(structuredClone(begun)), job.id, far)
  assert.deepEqual(retry, claim)
  assert.equal(claimMooringJob(claim, job.id, far), claim)
  assert.deepEqual(mooringEarnings(claim), { xp: 147, crate: 1, materials: { 'Wisp filament': 49 } })
  assert.deepEqual(claim.rewards, paid.rewards)
  assert.equal(claim.campaign, paid.campaign)
  assert.throws(() => decodeProfile({ ...begun, endgame: { ...begun.endgame, jobs: [...paid.endgame.jobs, { ...job, secondsPerCatch: 1 }] } }))
  const stopped = suspendMooringJob(begun, initial + 25 * 60000)
  const resumed = beginSurvey(stopped, 99)
  assert.equal(lastMooringJob(resumed).stopped.reason, 'frontier departure')
  assert.equal(offlineEstimate(lastMooringJob(resumed), far).captures, 2)
  assert.equal(mooringEarnings(claimMooringJob(resumed, job.id, far)).xp, 9)
  assert.throws(() => startMooringJob(resumed, 'offline', 'wisp', limits, far))
})
function regional() {
  let p = beginSurvey(freshProfile(), 42)
  p = endSurvey(settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 90))
  for (const [order, target] of [['carry', 'reliquary'], ['herd', 'bell-jellies'], ['mawspawn', 'mawspawn'], ['ossuary-carry', 'cursed-reliquary']]) {
    p = startExpedition(p, order, 42)
    const id = p.campaign.active.id
    p = settleExpeditionEvent(p, id, { type: 'mooring-reached' })
    p = settleExpeditionEvent(p, id, { type: 'banked', targetId: target })
  }
  return p
}
test('charted branches consume only earned charts, guard pool and tier, persist exact modifiers and grant scoped bank receipts', () => {
  let p = regional()
  assert.equal(chartStatus(p).charts, 4)
  p = pinBranch(p, 'carry')
  assert.equal(p.endgame.pin, 'carry')
  assert.throws(() => launchChart(p, 'ossuary-saint', ['titanic'], 60))
  assert.throws(() => launchChart(p, 'carry', ['migration'], 60))
  assert.throws(() => launchChart(p, 'carry', ['brittle', 'hoard'], 60))
  assert.throws(() => launchChart(p, 'carry', ['hoard', 'restless'], 60))
  for (const [order, target, mod] of [['carry', 'reliquary', 'hoard'], ['herd', 'bell-jellies', 'migration'], ['mawspawn', 'mawspawn', 'titanic']]) {
    p = launchChart(p, order, [mod], 100)
    p = decodeProfile(structuredClone(p))
    const options = expeditionOptions(p)
    assert.deepEqual(options.chart, [mod])
    assert.equal(options.start, 'rib-landing')
    if (mod === 'migration') {
      const run = createExpeditionRun(options)
      assert.equal(run.snapshot().school.length, 5)
      run.dispose()
    }
    const id = p.campaign.active.id
    p = settleExpeditionEvent(p, id, { type: 'banked', targetId: target })
    assert.equal(settleExpeditionEvent(p, id, { type: 'banked', targetId: target }), p)
  }
  assert.equal(chartStatus(p).tier, 2)
  assert.deepEqual(chartStatus(p).materials, { 'Vault silver': 4, 'Spectral bell dust': 3, 'Titan sinew': 3 })
  assert.equal(chartStatus(p).charts, 1)
  const last = launchChart(p, 'ossuary-carry', ['brittle', 'restless'], 100)
  const retreated = endExpedition(last)
  assert.equal(chartStatus(retreated).charts, 0)
  assert.deepEqual(chartStatus(retreated).materials, chartStatus(p).materials)
  assert.throws(() => launchChart(retreated, 'carry', ['hoard'], 64))
  assert.deepEqual(decodeProfile(structuredClone(retreated)), retreated)
})
test('a valuable priority picks the mastered Gutfin and safe targeting brings it home from the fork', () => {
  const p = mastered(5, 'gutfin')
  assert.deepEqual(lineMastery(p).eligible, ['wisp', 'gutfin'])
  const queued = startMooringJob(p, 'queue', 'valuable', limits, start)
  assert.equal(lastMooringJob(queued).target, 'gutfin')
  const r = pull(queued)
  assert.equal(r.result.outcome, 'hauled')
  assert.equal(mooringEarnings(r.profile).materials['Gutfin scale'], 2)
})
test('a mastered armor salvage line requires the appropriate fitted hook and banks its own scoped pool', () => {
  const p = mastered(5, 'shardback')
  assert.deepEqual(lineMastery(p).eligible, ['shardback'])
  assert.throws(() => startMooringJob(p, 'queue', 'shardback', limits, start))
  const piercing = { ...p, workshopRig: { hook: 'piercing-hook', chain: 'link-chain', winch: 'hand-winch' } }
  const r = pull(startMooringJob(piercing, 'queue', 'shardback', limits, start))
  assert.equal(r.result.outcome, 'hauled')
  assert.equal(mooringEarnings(r.profile).materials['Shardback plate'], 2)
})
test('both frontier departure paths freeze a running watch in the departure transaction', () => {
  let p = beginSurvey(oneMeasured(), 84)
  p = endSurvey(settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 85))
  const active = startMooringJob(p, 'offline', 'wisp', limits, start + 60000)
  const job = lastMooringJob(active)
  const originalClock = Date.now
  Date.now = () => job.started + 1201000
  try {
    for (const next of [beginSurvey(active, 85), startExpedition(active, 'carry', 86)]) {
      const stopped = lastMooringJob(next)
      assert.deepEqual(stopped.stopped, { reason: 'frontier departure', at: Date.now() })
      assert.equal(offlineEstimate(stopped, Date.now() + eightHours).captures, 2)
      assert.deepEqual(decodeProfile(structuredClone(next)), next)
    }
  } finally { Date.now = originalClock }
})

test('offline rate and unlock text use the measured rig and the full XP ledger', async () => {
  const { nextUnlock } = await import('../dist/field-guide.js')
  const { buildPresets } = await import('../dist/build-gear.js')
  let p=mastered()
  for (const [i,ticks] of [900,10800].entries()) {
    p={...p,buildLoadout:buildPresets[i].loadout}
    p=startMooringJob(p,'queue','wisp',{...limits,count:1},start+(i+1)*600000)
    const job=lastMooringJob(p)
    p=settleLinePull(p,job.id,0,{ticks,outcome:'hauled'},job.started+ticks*1000/30)
  }
  assert.equal(nextUnlock(p).earned,56)
  const watch=startMooringJob(p,'offline','wisp',limits,start+2000000)
  assert.equal(lastMooringJob(watch).secondsPerCatch,1440)
  assert.equal(lastMooringJob(watch).sampleJob,'mooring-2')
  assert.deepEqual(decodeProfile(structuredClone(watch)),watch)
  const historical=structuredClone(watch)
  delete lastMooringJob(historical).sampleJob
  lastMooringJob(historical).secondsPerCatch=780
  assert.deepEqual(decodeProfile(historical),historical)
})
