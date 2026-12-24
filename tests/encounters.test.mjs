import assert from 'node:assert/strict'
import test from 'node:test'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { fullLantern } from '../dist/lantern.js'

const tickMs = 1000 / 30
const town = { integrity: 100, capturedIds: [], encounters: true, layoutSeed: 42, lantern: fullLantern() }
const bell = { ...town, mooring: { open: true, start: 'fork-landing' } }
const dim = { ...town, lantern: { ...fullLantern(), dimmed: true } }
const steer = (tick, x, y) => ({ tick, type: 'steer', x, y })
const west = [steer(1, 0, 1), steer(32, -1, 0), steer(64, 0, 1)]
const deep = [steer(1, 1, 0), steer(14, 0, 1), steer(81, -1, 0), steer(116, 0, 1)]
const armored = diveRecordings.find(r => r.id === 'verge-armored-deflection-v2').commands

function play(inputs, checkpoint, ticks, tuning = {}, observe = () => {}) {
  const runs = [30, 60].map(() => createDiveRun(42, inputs, { reach: 800, ...tuning }, 2, checkpoint))
  try {
    for (let i = 0; i < ticks; i++) {
      const previous = runs[0].snapshot()
      assert.deepEqual(runs[1].advance(tickMs / 2), previous)
      const state = runs[0].advance(tickMs)
      assert.deepEqual(runs[1].advance(tickMs / 2), state)
      const nextInput = observe(state, previous)
      if (nextInput) for (const run of runs) run.enqueue({ tick: state.tick + 1, ...nextInput })
      if (!['steering', 'latched', 'reeling'].includes(state.phase)) break
    }
    assert.deepEqual(runs[1].events(), runs[0].events())
    return { state: runs[0].snapshot(), events: runs[0].events() }
  } finally {
    for (const run of runs) run.dispose()
  }
}

test('Pry requires hooking the southern plate, pulling it down, and returning to the opening', () => {
  const approach = [steer(1, 1, 0), steer(14, 0, 1), steer(64, -1, 0), steer(74, 0, -1)]
  const inputs = [...approach, steer(86, 0, 1), steer(105, 0, -1)]
  const opened = play(inputs, bell, 122, {}, s => {
    if (s.tick === 85) assert.equal(s.encounter.kind, 'Pry')
    if (s.tick === 97) {
      assert.equal(s.priedShell, true)
      assert.equal(s.contact, null)
    }
  })
  assert.deepEqual(opened.events.map(e => [e.type, e.tick]), [['plate-hooked', 85], ['plate-pried', 97], ['latched', 122]])
  assert.equal(opened.state.contact.targetId, 'shardback')
  const wrongSide = play(armored, town, 120)
  assert.equal(wrongSide.state.phase, 'deflected')
  assert.equal(wrongSide.state.priedShell, undefined)
  const bypass = play(armored, town, 120, { penetration: 2 })
  assert.deepEqual(bypass.events.map(e => e.type), ['latched'])
  const reopened = play(armored, { ...town, priedShell: true }, 120)
  assert.deepEqual(reopened.events, bypass.events)
})

test('Stalk rewards a slow dim approach and gives a startled Ember Wisp another chance after backing away', () => {
  const slow = [...west, steer(85, 0, .18), steer(94, -.4, -.10)]
  const dark = play(slow, dim, 117)
  assert.equal(dark.state.contact.targetId, 'ember-wisp')
  const bright = play(slow, town, 117)
  assert.equal(bright.state.contact, null)
  const fast = [...west, steer(88, -1, 0)]
  const retry = play([...fast, steer(100, 1, 0), steer(112, 0, 0), steer(141, -.32, -.16)], dim, 168, {}, s => {
    if (s.tick === 99) {
      assert.equal(s.encounter.kind, 'Stalk')
      assert.equal(s.targets.some(t => t.id === 'ember-wisp'), false)
      assert.equal(s.contact, null)
    }
  })
  assert.deepEqual(retry.events.map(e => [e.type, e.tick]), [['wisp-startled', 99], ['grazed', 168], ['latched', 168]])
  assert.equal(retry.state.contact.targetId, 'ember-wisp')
  const spectral = play(fast, dim, 110, { build: 3 })
  assert.equal(spectral.state.contact.targetId, 'ember-wisp')
})

test('Chase follows the paid line, bites a stationary hook, and leads into two readable Wrestle phases after evasion', () => {
  const caught = play([...deep, steer(167, 0, 0)], bell, 230)
  assert.deepEqual(caught.events.map(e => e.type), ['line-threatened', 'chase-started', 'line-bitten', 'escaped'])
  assert.equal(caught.state.integrity, 75)
  assert.equal(caught.state.contact, null)
  const threats = new Set()
  const fought = play([...deep, steer(167, 0, -1), steer(209, 0, 1)], bell, 6000, {}, (s, before) => {
    if (s.tick === 179) {
      assert.equal(s.encounter.kind, 'Chase')
      assert.notDeepEqual(s.targets.find(t => t.species === 'chain-eater'), before.targets.find(t => t.species === 'chain-eater'))
    }
    if (s.phase !== 'latched' && s.phase !== 'reeling') return
    assert.equal(s.encounter.kind, 'Wrestle')
    if (s.threat) threats.add(s.threat.bossPhase + '-' + s.threat.stage)
    const reeling = s.phase === 'reeling'
    const hold = !s.threat && s.capture.tension < (reeling ? 70 : 20)
    if (hold !== reeling) return { type: hold ? 'reel-start' : 'reel-stop' }
  })
  assert.equal(fought.state.phase, 'hauled')
  assert.deepEqual(fought.events.filter(e => ['chase-started', 'chase-evaded', 'latched'].includes(e.type)).map(e => [e.type, e.tick]),
    [['chase-started', 166], ['chase-evaded', 191], ['latched', 220]])
  assert.deepEqual([...threats].sort(), ['1-active', '1-warning', '2-active', '2-warning'])
})

test('practice mass changes the same pull and invalid encounter settings are rejected', () => {
  const quick = diveRecordings.find(r => r.id === 'verge-steer-and-haul-v2').commands
  const light = play(quick, town, 55, { massScale: .75 }).state
  const heavy = play(quick, town, 55, { massScale: 1.5 }).state
  assert.ok(heavy.length > light.length && heavy.capture.tension > light.capture.tension)
  for (const bad of [{ encounters: false }, { priedShell: false }, { layoutSeed: -1 }, { layoutSeed: 2 ** 32 }]) {
    assert.throws(() => createDiveRun(42, [], {}, 2, { ...town, ...bad }), /Invalid dive checkpoint/)
  }
  for (const massScale of [.749, 1.501, Infinity]) assert.throws(() => createDiveRun(42, [], { massScale }), /Invalid dive tuning/)
})
