import assert from 'node:assert/strict'
import test from 'node:test'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { fullLantern } from '../dist/lantern.js'
import { vergeMooring } from '../dist/cavern.js'

const steer = (tick, x, y) => ({ type: 'steer', tick, x, y })
const command = (tick, type) => ({ tick, type })
const town = { capturedIds: [], integrity: 100, lantern: fullLantern(), mooring: { open: false, start: 'town' } }
const bell = { ...town, mooring: { open: true, start: 'fork-landing' } }
const dim = { ...fullLantern(), dimmed: true }
const bellDeep = [steer(1, 1, 0), steer(14, 0, 1), steer(81, -1, 0), steer(116, 0, 1)]
const pocket = [steer(1, 0, 1), steer(32, -1, 0), steer(64, 0, 1), steer(88, -1, 0)]
const fixture = id => diveRecordings.find(recording => recording.id === id).commands

function replay(commands, checkpoint, ticks, inspect = () => {}) {
  const runs = [30, 60].map(() => createDiveRun(42, commands, { reach: 800 }, 2, checkpoint))
  try {
    let state
    for (let i = 0; i < ticks; i++) {
      state = runs[0].advance(1000 / 30)
      runs[1].advance(1000 / 60)
      assert.deepEqual(state, runs[1].advance(1000 / 60))
      inspect(state)
    }
    assert.deepEqual(runs[0].events(), runs[1].events())
    return { state, events: runs[0].events() }
  } finally {
    for (const run of runs) run.dispose()
  }
}

test('a full wick lasts 140 s bright or 455 s dim, then permits steering on the small glow', () => {
  for (const [lantern, seconds, radius] of [[fullLantern(), 140, 280], [dim, 455, 155]]) {
    const last = seconds * 30
    const { state, events } = replay([steer(last + 1, 0, 1)], { ...town, lantern }, last + 10, s => {
      if (s.tick === last - 1) {
        assert.ok(s.lantern.fuel > 0 && s.lantern.fuel < 0.1)
        assert.equal(s.lantern.radius, radius)
      }
      if (s.tick >= last) {
        assert.equal(s.lantern.fuel, 0)
        assert.equal(s.lantern.radius, 78)
      }
    })
    assert.equal(state.phase, 'steering')
    assert.ok(state.length > 20)
    assert.deepEqual(events, [])
  }
})

test('only a fueled dim approach meets the Ember Wisp, and an existing latch survives brightening', () => {
  const rare = s => s.targets.find(t => t.id === 'ember-wisp')
  for (const lantern of [fullLantern(), { ...dim, fuel: 0 }]) {
    const { state } = replay(pocket, { ...town, lantern }, 125, s => assert.equal(rare(s), undefined))
    assert.equal(state.phase, 'steering')
  }
  const { state } = replay([...pocket, command(98, 'lantern-toggle'), command(100, 'lantern-toggle'),
    command(101, 'reel-start')], town, 330, s => {
    if (s.tick < 98) assert.equal(rare(s), undefined)
    else assert.equal(rare(s)?.species, 'wisp')
  })
  assert.equal(state.phase, 'hauled')
  assert.equal(state.lantern.dimmed, false)
  assert.deepEqual(state.contact, { targetId: 'ember-wisp', tick: 99 })
  assert.equal(replay(pocket, { ...town, capturedIds: ['ember-wisp'], lantern: dim }, 125).state.phase, 'steering')
})

test('servicing at a reached mooring parks the chain, refills both resources and spends the survey allowance', () => {
  const damaged = { ...town, integrity: 35, lantern: { ...dim, fuel: 10 } }
  const approach = fixture('verge-armored-deflection-v2')
  const { state: serviced, events } = replay([...approach, command(1, 'service'), command(61, 'service')], damaged, 61, s => {
    if (s.tick <= 60) {
      assert.equal(s.lantern.serviceUsed, false)
      assert.equal(s.integrity, 35)
    }
  })
  assert.deepEqual(events.map(e => e.type), ['mooring-reached', 'mooring-serviced'])
  assert.deepEqual(serviced.route, [{ x: vergeMooring.x, y: vergeMooring.y }])
  assert.equal(serviced.mooring.bank, 'fork-landing')
  assert.equal(serviced.integrity, 100)
  assert.deepEqual(serviced.lantern, { ...dim, serviceUsed: true, fuel: 100, radius: 155, reachLimited: false, biteWarning: false })
  const continued = replay([command(1, 'service')], { ...bell, lantern: { ...serviced.lantern, fuel: 15 }, integrity: 10 }, 1)
  assert.deepEqual(continued.events, [])
  assert.equal(continued.state.integrity, 10)
  assert.ok(continued.state.lantern.fuel < 15)
})

test('paid-out town chain reaches its stop before the boss while the Bell can reach the encounter', () => {
  let approaching = false
  const { state } = replay(fixture('verge-deep-room-v2'), town, 220, s => {
    assert.ok(s.length <= s.reach)
    if (s.length >= 0.9 * s.reach && !s.lantern.reachLimited) approaching = true
  })
  assert.ok(approaching)
  assert.equal(state.phase, 'steering')
  assert.equal(state.lantern.reachLimited, true)
  assert.ok(state.reach - state.length < 0.001)
  const { state: latched } = replay(bellDeep, bell, 166)
  assert.equal(latched.contact.targetId, 'chain-eater')
  assert.equal(latched.lantern.biteWarning, false)
  assert.equal(latched.integrity, 100)
})

test('an exposed empty chain warns, breaks sooner when dimmed and clears the warning on retreat', () => {
  const linger = [...bellDeep, steer(155, 0, 0)]
  for (const [lantern, firstBite, breakTick] of [[fullLantern(), 211, 391], [dim, 181, 271]]) {
    const { state, events } = replay(linger, { ...bell, lantern }, breakTick + 1, s => {
      if (s.tick >= 152 && s.tick < firstBite) {
        assert.equal(s.lantern.biteWarning, true)
        assert.equal(s.integrity, 100)
      }
    })
    assert.deepEqual(events[0], { tick: 152, type: 'line-threatened' })
    assert.deepEqual(events.filter(e => e.type === 'line-bitten').map(e => e.tick),
      [firstBite, firstBite + (breakTick - firstBite) / 3, breakTick - (breakTick - firstBite) / 3, breakTick])
    assert.deepEqual(events.at(-1), { tick: breakTick, type: 'broken' })
    assert.equal(state.phase, 'broken')
    assert.equal(state.contact, null)
    assert.equal(state.capture, null)
    assert.equal(state.integrity, 0)
  }
  const evade = replay([...bellDeep, steer(155, 0, -1)], { ...bell, lantern: dim }, 200)
  assert.equal(evade.state.lantern.biteWarning, false)
  assert.equal(evade.state.integrity, 100)
  assert.deepEqual(evade.events.map(e => e.type), ['line-threatened'])
  const cleared = replay(linger, { ...bell, capturedIds: ['chain-eater'] }, 395)
  assert.deepEqual(cleared.events, [])
})

test('lantern checkpoint fields reject malformed and out-of-range values', () => {
  for (const lantern of [null, {}, { ...dim, fuel: NaN }, { ...dim, fuel: -1 }, { ...dim, fuel: 101 },
    { ...dim, dimmed: 1 }, { ...dim, serviceUsed: 'false' }]) {
    assert.throws(() => createDiveRun(42, [], {}, 2, { ...town, lantern }), /Invalid dive checkpoint lantern/)
  }
})
