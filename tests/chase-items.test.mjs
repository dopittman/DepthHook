import assert from 'node:assert/strict'
import test from 'node:test'
import { canOccupy, clearSegment, guidePath, jawGrate } from '../dist/cavern.js'
import { canBankWhiteEel, chaseCheckpoint, chaseLoadout, fitCandle, hasCandle, hasJaw, whiteEel } from '../dist/chase-items.js'
import { beginSurvey, decodeProfile, endSurvey, freshProfile, lockSurveyEquipment, settleSurvey } from '../dist/contract.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { fullLantern } from '../dist/lantern.js'
import { replayDive } from '../scripts/dive-replay.mjs'

const tickMs = 1000 / 30
const jaw = { jaw: true, grateOpen: false, candle: false, eel: 'unseen' }
const checkpoint = items => ({ encounters: true, layoutSeed: 42, integrity: 100, capturedIds: [], lantern: fullLantern(), chaseItems: items })
const steer = (tick, x, y) => ({ type: 'steer', tick, x, y })
const bite = tick => ({ type: 'jaw', tick })
function drive(items, commands, ticks, inspect = () => {}, tuning = {}) {
  const options = checkpoint(items)
  const run = createDiveRun(42, commands, tuning, 2, options)
  let s = run.snapshot()
  try {
    while (s.tick < ticks && ['steering', 'latched', 'reeling'].includes(s.phase)) {
      const inputs = inspect(s) ?? []
      for (const cmd of inputs) run.enqueue({ ...cmd, tick: s.tick + 1 })
      s = run.advance(tickMs)
    }
    const events = run.events()
    const recording = { version: 2, seed: 42, commands: run.commands(), endTick: s.tick, tuning, checkpoint: options, expectedEvents: events }
    for (const fps of [30, 60]) assert.deepEqual(replayDive(recording, fps), s)
    return { s, events }
  } finally { run.dispose() }
}

test('the Jaw opens a separate grate on all seeded maps and strips armor once', () => {
  const mouth = { x: jawGrate.x + 24, y: jawGrate.y - 8 }, exit = { ...mouth, y: jawGrate.y + jawGrate.height + 8 }
  for (let seed = 0; seed < 512; seed++) {
    assert.ok(!clearSegment(mouth, exit, 5, true, seed))
    assert.ok(clearSegment(mouth, exit, 5, false, seed, true))
    assert.deepEqual(guidePath(mouth, exit, false, seed, true), [exit])
    assert.ok(canOccupy(whiteEel, whiteEel.radius, false, seed, true))
  }
  const approach = diveRecordings.find(f => f.id === 'verge-armored-deflection-v2').commands
  const attemptBite = s => s.chaseItems.jawUse === 'armor' ? [bite(0), bite(0)] : []
  const bare = drive({ ...jaw, jaw: false }, [...approach, bite(90)], 120, attemptBite)
  assert.equal(bare.s.phase, 'deflected')
  const armed = drive(jaw, approach, 120, attemptBite)
  assert.equal(armed.events.filter(e => e.type === 'jaw-broke-armor').length, 1)
  assert.equal(armed.s.contact.targetId, 'shardback')
  assert.equal(armed.s.priedShell, true)
  const piercing = drive(jaw, approach, 110, s => s.contact ? [bite(0)] : [], { penetration: 2 })
  assert.equal(piercing.s.capture.resistance, 70)
  assert.equal(piercing.events.filter(e => e.type === 'jaw-broke-armor').length, 1)
})

function swimGrate(s) {
  if (s.phase !== 'steering') {
    if (s.phase === 'latched' && !s.threat && s.capture.tension < 24) return [{ type: 'reel-start' }]
    if (s.phase === 'reeling' && (s.threat || s.capture.tension >= 65)) return [{ type: 'reel-stop' }]
    return []
  }
  const aim = s.hook.y < 220 ? { x: 408, y: 260 } : Math.abs(s.hook.x - 360) > 9 && s.hook.y < 294 ?
    { x: 360, y: 267 } : { x: 360, y: 438 }
  const dx = aim.x - s.hook.x, dy = aim.y - s.hook.y, length = Math.max(10, Math.hypot(dx, dy))
  return [...(s.chaseItems.jawUse === 'grate' ? [bite(0), bite(0)] : []), steer(0, dx / length, dy / length)]
}
test('sight the White Eel, return on another excursion, bank its candle once and preserve both discoveries across reload', () => {
  let p = beginSurvey(freshProfile(), 42)
  assert.ok(!hasJaw(p))
  assert.throws(() => fitCandle(endSurvey(p), true))
  p = settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 100)
  assert.ok(hasJaw(p))
  p = lockSurveyEquipment(p)
  const glimpse = drive(chaseLoadout(p), [], 150, swimGrate)
  assert.deepEqual(glimpse.events.filter(e => ['eel-sighted', 'grate-opened'].includes(e.type)).map(e => e.type), ['eel-sighted', 'grate-opened'])
  assert.equal(glimpse.s.contact, null)
  assert.ok(!glimpse.s.targets.some(t => t.id === whiteEel.id))
  p = chaseCheckpoint(p, p.survey.attemptId, glimpse.s)
  assert.equal(chaseCheckpoint(p, p.survey.attemptId, glimpse.s), p)
  p = decodeProfile(JSON.parse(JSON.stringify(p)))
  assert.equal(chaseLoadout(p).eel, 'sighted')
  assert.throws(() => settleSurvey(p, p.survey.attemptId, 'hauled', whiteEel.id, 100))
  p = lockSurveyEquipment(settleSurvey(p, p.survey.attemptId, 'failed'))
  assert.equal(chaseLoadout(p).eel, 'returning')
  assert.ok(canBankWhiteEel(p, p.survey.id, 3))
  const actual = drive(chaseLoadout(p), [], 1600, swimGrate)
  assert.equal(actual.s.phase, 'hauled')
  assert.equal(actual.s.contact.targetId, whiteEel.id)
  const attempt = p.survey.attemptId
  p = settleSurvey(p, attempt, 'hauled', whiteEel.id, actual.s.integrity)
  assert.ok(hasCandle(p))
  assert.equal(settleSurvey(p, attempt, 'hauled', whiteEel.id, actual.s.integrity), p)
  assert.equal(chaseLoadout(p).eel, 'caught')
  assert.ok(!drive(chaseLoadout(p), [], 10).s.targets.some(t => t.id === whiteEel.id))
  const previous = structuredClone(p)
  for (const mutate of [q => { delete q.chase }, q => { q.chase.grateAfterHauls = 0 }, q => { q.chase.sighting.attempt = 3 }]) {
    const forged = structuredClone(p)
    mutate(forged)
    assert.throws(() => decodeProfile(forged))
  }
  p = fitCandle(endSurvey(p), true)
  assert.deepEqual(decodeProfile(structuredClone(p)), p)
  assert.ok(chaseLoadout(p).candle && !chaseLoadout(fitCandle(p, false)).candle)
  assert.deepEqual(p.rewards, previous.rewards)
})

test('the candle preserves fuel throughout a latch and draws earlier empty-line bites', () => {
  const gear = { ...jaw, eel: 'caught', candle: true }
  const commands = diveRecordings.find(f => f.id === 'verge-steer-and-haul-v2').commands
  let latchedFuel
  const lit = drive(gear, [...commands, { tick: 45, type: 'lantern-toggle' }], 200, s => {
    if (s.contact) {
      latchedFuel ??= s.lantern.fuel
      assert.equal(s.lantern.fuel, latchedFuel)
      assert.equal(s.lantern.dimmed, false)
    }
  })
  assert.equal(lit.s.phase, 'hauled')
  const standard = drive({ ...gear, candle: false }, commands, 200)
  assert.ok(standard.s.lantern.fuel < lit.s.lantern.fuel)
  const deep = diveRecordings.find(f => f.id === 'verge-deep-room-v2').commands
  const linger = [...deep, steer(201, 0, 0)]
  const plain = drive({ ...gear, candle: false }, linger, 390)
  const exposed = drive(gear, linger, 390)
  assert.ok(exposed.events.find(e => e.type === 'line-bitten').tick < plain.events.find(e => e.type === 'line-bitten').tick)
})
