import assert from 'node:assert/strict'
import test from 'node:test'
import { canOccupy, clearSegment, verge, vergeMooring } from '../dist/cavern.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'

const tickMs = 1000 / 30
const pad = { x: vergeMooring.x, y: vergeMooring.y }
const town = { capturedIds: [], integrity: 100, mooring: { open: false, start: 'town' } }
const bell = { ...town, mooring: { open: true, start: 'fork-landing' } }
const approach = diveRecordings.find(f => f.id === 'verge-armored-deflection-v2').commands
const steer = (tick, x, y) => ({ type: 'steer', tick, x, y })

function replay(commands, checkpoint, ticks, tuning = {}, check = () => {}) {
  const runs = [30, 60].map(() => createDiveRun(42, commands, tuning, 2, checkpoint))
  try {
    let state = runs[0].snapshot()
    for (let t = 1; t <= ticks; t++) {
      state = runs[0].advance(tickMs)
      runs[1].advance(tickMs / 2)
      assert.deepEqual(runs[1].advance(tickMs / 2), state)
      assert.ok(canOccupy(state.hook))
      for (let i = 1; i < state.route.length; i++) assert.ok(clearSegment(state.route[i - 1], state.route[i]))
      check(state)
    }
    assert.deepEqual(runs[1].events(), runs[0].events())
    return { state, events: runs[0].events() }
  } finally {
    for (const run of runs) run.dispose()
  }
}

test('Bell starts require a reached mooring, and an idle Bell stays at its chain origin', () => {
  for (const mooring of [null, { open: false, start: 'fork-landing' }, { open: true, start: 'unknown' }, { open: 1, start: 'town' }]) {
    assert.throws(() => createDiveRun(42, [], {}, 2, { ...town, mooring }), /Invalid dive checkpoint/)
  }
  const { state, events } = replay([], bell, 90)
  assert.deepEqual(state.route, [pad])
  assert.deepEqual(state.mooring, { open: true, nearby: true, bank: 'fork-landing' })
  assert.deepEqual(events, [])
})

test('steering discovers once, and docking by the pad resets the chain and brakes the hook', () => {
  const dock = tick => ({ tick, type: 'dock' })
  const { state, events } = replay([...approach, dock(1), dock(61), dock(62), steer(70, 0, 1)], town, 88, {}, s => {
    if (s.tick === 59) assert.equal(s.mooring.open, false)
    if (s.tick === 60) {
      assert.deepEqual(s.mooring, { open: true, nearby: true, bank: 'town' })
      assert.deepEqual(s.route[0], verge.origin)
    }
    if (s.tick >= 61 && s.tick < 70) {
      assert.deepEqual(s.route, [pad])
      assert.deepEqual(s.velocity, { x: 0, y: 0 })
      assert.equal(s.length, 0)
    }
  })
  assert.deepEqual(events, [{ tick: 60, type: 'mooring-reached' }, { tick: 61, type: 'mooring-docked' }])
  assert.deepEqual(state.route[0], pad)
  assert.deepEqual(state.mooring, { open: true, nearby: false, bank: 'fork-landing' })
  assert.ok(state.hook.y > pad.y + 50)
  const known = replay([...approach, dock(1), dock(90), dock(98)], { ...town, mooring: { open: true, start: 'town' } }, 98, { penetration: 2 })
  assert.deepEqual(known.events, [{ type: 'latched', targetId: 'shardback', tick: 97 }])
  assert.deepEqual(known.state.route[0], verge.origin)
})

test('a town chain returning through Fork Landing stops there until the catch is subdued', () => {
  // The fast spool crosses the whole pad in a single tick. Both spools must intercept it.
  for (const [reelSpeed, arrival] of [[98, 181], [10000, 98]]) {
    const { state, events } = replay([...approach, { tick: 98, type: 'reel-start' }], town, 472,
      { penetration: 2, reelSpeed, safeTension: 100 }, s => {
        if (s.tick === arrival - 1) assert.equal(s.mooring.bank, 'town')
        if (s.tick >= arrival) {
          assert.deepEqual(s.route, [pad])
          assert.deepEqual(s.hook, pad)
          assert.equal(s.mooring.bank, 'fork-landing')
          if (s.tick < 472) {
            assert.equal(s.phase, 'reeling')
            assert.ok(s.capture.resistance > 0)
          }
        }
      })
    assert.equal(state.phase, 'hauled')
    assert.equal(state.capture.resistance, 0)
    assert.deepEqual(events.filter(e => e.type === 'hauled'), [{ tick: 472, type: 'hauled', targetId: 'shardback' }])
  }
})

test('Bell excursions can haul a Wisp to the landing or steer past Shardback into the deep room', () => {
  const haul = replay([steer(1, -1, 0), steer(39, 0, -1), { tick: 47, type: 'reel-start' }], bell, 220)
  assert.equal(haul.state.phase, 'hauled')
  assert.deepEqual(haul.state.route, [pad])
  assert.equal(haul.state.contact.targetId, 'wisp')
  assert.equal(haul.state.mooring.bank, 'fork-landing')
  const deep = replay([steer(1, 1, 0), steer(14, 0, 1), steer(81, -1, 0), steer(116, 0, 1)], bell, 166)
  assert.deepEqual(deep.events, [{ type: 'latched', tick: 166, targetId: 'chain-eater' }])
  assert.deepEqual(deep.state.route[0], pad)
  assert.ok(deep.state.route.length > 2)
})

test('a town-side haul stays at the winch when its route misses the open landing', () => {
  const wisp = diveRecordings.find(f => f.id === 'verge-steer-and-haul-v2')
  const { state, events } = replay(wisp.commands, { ...town, mooring: { open: true, start: 'town' } }, wisp.endTick)
  assert.deepEqual(events, wisp.expectedEvents)
  assert.deepEqual(state.route, [verge.origin])
  assert.deepEqual(state.mooring, { open: true, nearby: false, bank: 'town' })
})
