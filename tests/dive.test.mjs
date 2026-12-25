import assert from 'node:assert/strict'
import test from 'node:test'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { canOccupy, clearSegment, verge } from '../dist/cavern.js'
import { maxRoutePoints, routeLength } from '../dist/dive-route.js'

const tickMs = 1000 / 30
const fixture = id => diveRecordings.find(f => f.id === id + '-v2')
function assertChain(s) {
  assert.deepEqual(s.route[0], verge.origin)
  assert.deepEqual(s.route.at(-1), s.hook)
  assert.ok(s.route.length <= maxRoutePoints)
  assert.equal(s.length, routeLength(s.route))
  assert.ok(s.length <= s.reach)
  assert.ok(canOccupy(s.hook))
  for (let i = 1; i < s.route.length; i++) assert.ok(clearSegment(s.route[i - 1], s.route[i]))
}

test('versioned recordings reproduce every tick, obstacle bend and event at 30 and 60 fps', () => {
  assert.equal(new Set(diveRecordings.map(f => f.id)).size, diveRecordings.length)
  for (const f of diveRecordings) {
    assert.equal(f.version, Number(f.id.match(/-v(\d+)$/)?.[1] ?? 1))
    const a = createDiveRun(f.seed, f.commands, f.tuning, f.version), b = createDiveRun(f.seed, f.commands, f.tuning, f.version)
    for (let t = 1; t <= f.endTick; t++) {
      const previous = a.snapshot(), next = a.advance(tickMs)
      assert.deepEqual(b.advance(tickMs / 2), previous)
      assert.deepEqual(b.advance(tickMs / 2), next)
      assertChain(next)
      if (previous.phase === 'steering') {
        assert.ok(clearSegment(previous.hook, next.hook))
        assert.ok(Math.hypot(next.hook.x - previous.hook.x, next.hook.y - previous.hook.y) <= 195 / 30 + 1e-9)
      }
    }
    assert.equal(a.snapshot().tick, f.endTick)
    assert.deepEqual(a.events(), f.expectedEvents)
    assert.deepEqual(b.events(), f.expectedEvents)
    a.dispose()
    b.dispose()
  }
})

test('neutral input brakes; a reel press during steering cannot carry through a latch', () => {
  const r = createDiveRun(42, [{ tick: 1, type: 'steer', x: 0, y: 1 }, { tick: 9, type: 'steer', x: 0, y: 0 }])
  const full = r.advance(8 * tickMs)
  assert.ok(full.velocity.y > 100 && full.velocity.y < 170, 'thrust builds momentum over several ticks')
  const coast = r.advance(tickMs)
  assert.ok(coast.hook.y > full.hook.y && coast.velocity.y < full.velocity.y)
  const still = r.advance(15 * tickMs)
  assert.deepEqual(still.hook, r.advance(1000).hook)
  const f = fixture('verge-grazing-touch')
  const held = createDiveRun(42, [...f.commands, { tick: f.endTick, type: 'reel-start' }], {}, f.version)
  assert.equal(held.advance(3000).phase, 'latched')
  assert.deepEqual(held.events(), f.expectedEvents)
  r.dispose()
})

test('haul requires zero resistance and zero routed distance, with wear settled first', () => {
  const f = fixture('verge-steer-and-haul')
  const atSurface = createDiveRun(42, f.commands, { reelSpeed: 10000 }).advance(43 * tickMs)
  assert.equal(atSurface.length, 0)
  assert.ok(atSurface.capture.resistance > 0)
  assert.equal(atSurface.phase, 'reeling')
  const atDepth = createDiveRun(42, f.commands, { hookPower: 10000 }).advance(43 * tickMs)
  assert.ok(atDepth.length > 0)
  assert.equal(atDepth.capture.resistance, 0)
  assert.equal(atDepth.phase, 'reeling')
  const tie = createDiveRun(42, f.commands, { reelSpeed: 10000, hookPower: 10000, tensionLoad: 3000, safeTension: 0, wearCoefficient: 40 })
  const end = tie.advance(2000)
  assert.equal(end.length, 0)
  assert.equal(end.capture.resistance, 0)
  assert.equal(end.integrity, 0)
  assert.equal(end.phase, 'broken')
  assert.deepEqual(tie.events().slice(-2).map(e => e.type), ['stressed', 'broken'])
  assert.deepEqual(tie.advance(5000), end)
})

function approach(id) {
  const f = fixture(id)
  const r = createDiveRun(f.seed, f.commands, { penetration: 2 }, f.version)
  for (let t = 0; t < f.endTick; t++) r.advance(tickMs)
  assert.equal(r.snapshot().phase, 'latched')
  return r
}

test('all four sizes reach home on their chain or can release while pulling', () => {
  for (const id of ['verge-grazing-touch', 'verge-left-fork', 'verge-armored-deflection', 'verge-deep-room']) {
    const release = approach(id)
    release.enqueue({ type: 'reel-start', tick: release.snapshot().tick + 1 })
    const active = release.advance(tickMs)
    release.enqueue({ type: 'abort', tick: active.tick + 1 })
    const aborted = release.advance(tickMs)
    assert.equal(aborted.phase, 'aborted')
    assert.deepEqual(aborted.hook, active.hook)
    const r = approach(id)
    let s = r.snapshot(), held = false, snagged = false
    const witnessed = new Set()
    if (id === 'verge-deep-room') {
      assert.ok(s.route.length > 2)
      assert.ok(!clearSegment(verge.origin, s.hook))
      assert.ok(s.length > Math.hypot(s.hook.x - verge.origin.x, s.hook.y - verge.origin.y))
    }
    for (let tries = 0; tries < 5000 && ['latched', 'reeling'].includes(s.phase); tries++) {
      if (s.threat) witnessed.add(s.threat.bossPhase + '-' + s.threat.stage)
      const reel = !s.threat && s.capture.tension < (held ? 70 : 20)
      if (held !== reel) r.enqueue({ type: reel ? 'reel-start' : 'reel-stop', tick: s.tick + 1 })
      held = reel
      const last = s
      s = r.advance(tickMs)
      assertChain(s)
      if (reel) assert.ok(s.length <= last.length && s.capture.resistance <= last.capture.resistance)
      else assert.equal(s.capture.resistance, last.capture.resistance)
      snagged ||= s.capture.snagged
    }
    assert.equal(s.phase, 'hauled', id)
    assert.deepEqual(s.hook, verge.origin)
    assert.equal(s.capture.resistance, 0)
    if (id === 'verge-deep-room') {
      assert.ok(snagged)
      assert.deepEqual([...witnessed].sort(), ['1-active', '1-warning', '2-active', '2-warning'])
    }
  }
})

test('swing moves the attached body, changes corner clearance and can clear a snag', () => {
  const plain = approach('verge-deep-room'), swung = approach('verge-deep-room')
  for (const r of [plain, swung]) r.enqueue({ type: 'reel-start', tick: r.snapshot().tick + 1 })
  swung.enqueue({ type: 'swing', x: -1, tick: swung.snapshot().tick + 1 })
  // Remove surge wear from the comparison by keeping both lines slack during warnings.
  let cleared = false, differentLoad = false
  for (let i = 0; i < 3000; i++) {
    for (const r of [plain, swung]) {
      const s = r.snapshot()
      if (s.phase === 'latched' && !s.threat && s.capture.tension < 40) {
        r.enqueue({ type: 'reel-start', tick: s.tick + 1 })
        if (r === swung) r.enqueue({ type: 'swing', x: -1, tick: s.tick + 1 })
      } else if (s.phase === 'reeling' && (s.threat || s.capture.tension > 72)) r.enqueue({ type: 'reel-stop', tick: s.tick + 1 })
    }
    const a = plain.advance(tickMs), b = swung.advance(tickMs)
    const left = a.targets.find(t => t.id === 'chain-eater'), right = b.targets.find(t => t.id === 'chain-eater')
    differentLoad ||= Math.hypot(left.x - right.x, left.y - right.y) > 1
    cleared ||= a.capture.snagged && !b.capture.snagged && b.capture.swing < -0.5
    if (differentLoad && cleared) break
  }
  assert.ok(differentLoad && cleared)
})

test('run validates, copies and replays live tick-stamped commands', () => {
  for (const seed of [-1, 1.5, 2 ** 32]) assert.throws(() => createDiveRun(seed), RangeError)
  for (const tuning of [{ reach: 0 }, { invalid: 1 }, { safeTension: 101 }, { hookPower: NaN }]) {
    assert.throws(() => createDiveRun(0, [], tuning), RangeError)
  }
  const r = createDiveRun(42)
  for (const cmd of [{ tick: 0, type: 'abort' }, { tick: 1, type: 'steer', x: 2, y: 0 },
    { tick: 1, type: 'swing', x: NaN }, { tick: 1, type: 'cast' }]) assert.throws(() => r.enqueue(cmd), RangeError)
  const live = { tick: 1, type: 'steer', x: 0, y: 1 }
  r.enqueue(live)
  live.y = 0
  r.commands()[0].y = 0
  r.snapshot().route[0].x = 0
  const end = r.advance(500)
  assert.throws(() => r.enqueue({ type: 'abort', tick: end.tick }), RangeError)
  assert.deepEqual(createDiveRun(42, r.commands()).advance(500), end)
  assert.throws(() => r.advance(Infinity), RangeError)
})

test('a resumed dive preserves banked wear and removes captures without changing other patrols', () => {
  const f = fixture('verge-left-fork')
  const checkpoint = { capturedIds: ['wisp', 'shardback'], integrity: 68.25 }
  const at30 = createDiveRun(f.seed, f.commands, {}, 2, checkpoint)
  const at60 = createDiveRun(f.seed, f.commands, {}, 2, checkpoint)
  const practice = createDiveRun(f.seed, f.commands, {}, f.version)
  for (let tick = 0; tick < f.endTick; tick++) {
    const state = at30.advance(tickMs)
    at60.advance(tickMs / 2)
    assert.deepEqual(at60.advance(tickMs / 2), state)
    assert.equal(state.integrity, checkpoint.integrity)
    assert.deepEqual(state.targets, practice.advance(tickMs).targets.filter(t => !checkpoint.capturedIds.includes(t.id)))
  }
  assert.equal(at30.snapshot().contact.targetId, 'gutfin')
  for (const run of [at30, at60, practice]) run.dispose()
  for (const invalid of [{ capturedIds: ['missing'], integrity: 100 }, { capturedIds: ['wisp','wisp'], integrity: 90 },
      { capturedIds: [], integrity: 0 }, { capturedIds: [], integrity: Infinity }]) {
    assert.throws(() => createDiveRun(42, [], {}, 2, invalid), /Invalid dive checkpoint/)
  }
})

test('the guaranteed Quickspool changes distance in the same pull and Heavy current adds reel load', async () => {
  const { surveyRigTuning } = await import('../dist/dive-rig.js')
  const { rollReward } = await import('../dist/rewards.js')
  const { starterRig } = await import('../dist/practice.js')
  const first = rollReward({ transactionId: 'first', attemptId: 'one', seed: 42, species: 'wisp', targetId: 'wisp', first: true })
  const plain = surveyRigTuning(starterRig, [], 'standard')
  const equipped = surveyRigTuning(starterRig, [first.item], 'standard')
  assert.equal(surveyRigTuning(starterRig, [], 'heavy-current').tensionLoad, plain.tensionLoad + 3)
  const f = fixture('verge-steer-and-haul')
  function pull(tuning) {
    const run = createDiveRun(f.seed, f.commands, tuning)
    run.advance(42 * tickMs)
    const before = run.snapshot()
    assert.equal(before.phase, 'latched')
    const after = run.advance(10 * tickMs)
    run.dispose()
    return before.length - after.length
  }
  assert.equal(equipped.reelSpeed - plain.reelSpeed, 26)
  assert.ok(pull(equipped) > pull(plain) + 3, 'Quickspool gains distance through the same snag')
})
