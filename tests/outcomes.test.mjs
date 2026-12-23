import assert from 'node:assert/strict'
import test from 'node:test'
import { createRun } from '../dist/run.js'

const cast = { type: 'cast', tick: 1, aim: { x: 180, y: 500 } }
const start = { type: 'reel-start', tick: 13 }
const targetId = 'wisp-shallow'
const tickMs = 1000 / 30

test('reaching the surface with resistance remaining requires continued reeling', () => {
  const run = createRun(42, [cast, start])
  const surface = run.advance(200 * tickMs)
  assert.equal(surface.phase, 'reeling')
  assert.equal(surface.capture.distance, 0)
  assert.ok(surface.capture.resistance > 0)
  assert.ok(surface.capture.integrity < 100)
  const haul = run.advance(3000)
  assert.equal(haul.tick, 262)
  assert.equal(haul.phase, 'hauled')
  assert.equal(haul.capture.resistance, 0)
  assert.equal(run.isActive(), false)
  assert.deepEqual(run.events().slice(-2), [
    { type: 'stressed', tick: 205, targetId }, { type: 'hauled', tick: 262, targetId },
  ])
  assert.deepEqual(run.advance(2000), haul)
})

test('zero resistance at depth still requires the target to reach the surface', () => {
  const run = createRun(42, [cast, start], { resistance: 1 })
  const exhausted = run.advance(16 * tickMs)
  assert.equal(exhausted.capture.resistance, 0)
  assert.ok(exhausted.capture.distance > 0)
  assert.equal(exhausted.phase, 'reeling')
})

test('depleting integrity on the tick that satisfies both finish conditions breaks the chain', () => {
  const tie = { reelSpeed: 750, hookPower: 3000, tensionLoad: 300, safeTension: 0, wearCoefficient: 300 }
  const run = createRun(42, [cast, start], tie)
  const broken = run.advance(1000)
  assert.deepEqual(broken.capture, { distance: 0, resistance: 0, tension: 10, integrity: 0 })
  assert.equal(broken.phase, 'broken')
  assert.deepEqual(run.events().at(-1), { type: 'broken', tick: 13, targetId })
  assert.equal(run.events().some(event => event.type === 'hauled'), false)
  run.enqueue({ ...cast, tick: 14 })
  const newLatch = run.advance(1000)
  assert.deepEqual(newLatch.capture, { distance: 25, resistance: 100, tension: 0, integrity: 100 })
  assert.deepEqual(newLatch.contact, { targetId, tick: 25 })
})

test('abort interrupts cast or capture before movement and is terminal', () => {
  for (const [tick, attached] of [[5, false], [14, true]]) {
    const run = createRun(42, [cast, start, { type: 'abort', tick }])
    const before = run.advance((tick - 1) * tickMs)
    const aborted = run.advance(1000)
    assert.equal(aborted.phase, 'aborted')
    assert.deepEqual(aborted.hook, before.hook)
    assert.deepEqual(aborted.capture, before.capture)
    assert.deepEqual(run.events().at(-1), attached ? { type: 'aborted', tick, targetId } : { type: 'aborted', tick })
    assert.equal(run.isActive(), false)
  }
})

test('range and penetration independently determine a short miss or an armored deflection', () => {
  const short = createRun(42, [cast], { reach: 110 })
  assert.deepEqual(short.advance(1000).hook, { x: 180, y: 140 })
  assert.deepEqual(short.events(), [{ type: 'missed', tick: 5 }])
  const armored = createRun(42, [cast], { armor: 2 })
  const impact = armored.advance(1000)
  assert.equal(impact.phase, 'deflected')
  assert.equal(impact.contact, null)
  assert.equal(impact.capture, null)
  assert.deepEqual(armored.events(), [{ type: 'deflected', tick: 12, targetId }])
  assert.equal(createRun(42, [cast], { armor: 2, penetration: 2 }).advance(1000).phase, 'latched')
})

test('mass slows pull, increases load and authored retreat can escape during relief', () => {
  const heavy = createRun(42, [cast, start], { mass: 2 })
  const held = heavy.advance(42 * tickMs)
  assert.deepEqual(held.capture, { distance: 23, resistance: 94, tension: 28, integrity: 100 })
  const mobile = createRun(42, [cast, start, { type: 'reel-stop', tick: 43 }], { escapeSpeed: 30 })
  const escaped = mobile.advance(6000)
  assert.equal(escaped.phase, 'escaped')
  assert.equal(escaped.capture.resistance, 88)
  assert.ok(escaped.hook.y - 30 > 500)
  assert.deepEqual(mobile.events().at(-1), { type: 'escaped', targetId, tick: escaped.tick })
})

test('invalid tuning is rejected at recording construction', () => {
  for (const encounter of [{ mass: 0 }, { reach: -1 }, { hookPower: NaN }, { safeTension: 101 }, { typo: 1 }]) {
    assert.throws(() => createRun(42, [cast], encounter), RangeError)
  }
})
