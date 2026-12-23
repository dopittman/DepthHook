import assert from 'node:assert/strict'
import test from 'node:test'
import { createRun } from '../dist/run.js'

const cast = { tick: 1, type: 'cast', aim: { x: 180, y: 500 } }
const start = tick => ({ type: 'reel-start', tick })
const stop = tick => ({ type: 'reel-stop', tick })
const tickMs = 1000 / 30

test('live hold moves only the attached Wisp and hook, release cools and resume keeps the capture', () => {
  const run = createRun(42, [cast])
  const latch = run.advance(120000)
  assert.equal(latch.tick, 12)
  assert.deepEqual(latch.capture, { distance: 25, resistance: 100, tension: 0, integrity: 100 })
  assert.equal(run.isActive(), false)
  run.advance(60000)
  run.enqueue(start(13))
  assert.equal(run.isActive(), true)
  assert.deepEqual(run.advance(tickMs / 2), latch)
  run.advance(tickMs / 2)
  const held = run.advance(29 * tickMs)
  assert.deepEqual(held.contact, latch.contact)
  assert.deepEqual(held.capture, { distance: 21, resistance: 88, tension: 14, integrity: 100 })
  assert.equal(held.phase, 'reeling')
  assert.deepEqual(held.targets.map(t => t.id), latch.targets.map(t => t.id))
  for (const target of held.targets) {
    const before = latch.targets.find(t => t.id === target.id)
    if (target.id !== held.contact.targetId) assert.deepEqual(target, before)
    else {
      assert.equal(target.x, before.x)
      assert.ok(Math.abs((before.y - target.y) - 43.2) < 1e-9)
      assert.ok(Math.abs((before.y - latch.hook.y) - (target.y - held.hook.y)) < 1e-9)
    }
  }
  run.enqueue(stop(43))
  const released = run.advance(5 * tickMs)
  assert.equal(released.phase, 'latched')
  assert.deepEqual(released.capture, { distance: 21, resistance: 88, tension: 10, integrity: 100 })
  assert.deepEqual(released.hook, held.hook)
  run.enqueue(start(48))
  const resumed = run.advance(tickMs)
  assert.equal(resumed.phase, 'reeling')
  assert.ok(resumed.capture.tension > released.capture.tension)
  assert.ok(resumed.capture.resistance < released.capture.resistance)
  assert.deepEqual(resumed.contact, latch.contact)
  resumed.capture.distance = -1
  assert.ok(run.snapshot().capture.distance > 0)
})

test('illegal controls and repeats emit no transitions, a same-tick tap emits both without pulling', () => {
  const run = createRun(42, [
    start(1), cast, stop(2), start(12), stop(13), { ...cast, tick: 14 },
    start(15), start(15), stop(15), stop(15),
  ])
  const rested = run.advance(1000)
  assert.equal(rested.tick, 15)
  assert.deepEqual(rested.capture, { distance: 25, resistance: 100, tension: 0, integrity: 100 })
  assert.deepEqual(run.events(), [
    { type: 'latched', tick: 12, targetId: 'wisp-shallow' },
    { type: 'reel-started', tick: 15, targetId: 'wisp-shallow' },
    { type: 'reel-stopped', tick: 15, targetId: 'wisp-shallow' },
  ])
  assert.equal(run.isActive(), false)
  assert.throws(() => run.enqueue(start(15)), RangeError)
})

test('repeated taps cool by elapsed release ticks, and prolonged holds respect capture bounds', () => {
  const run = createRun(42, [cast, start(13), stop(43), start(43), stop(43)])
  const released = run.advance(43 * tickMs)
  assert.deepEqual(released.capture, { distance: 21, resistance: 88, tension: 13.2, integrity: 100 })
  assert.equal(run.advance(1000).tick, 60)
  assert.equal(run.isActive(), false)
  run.enqueue(start(61))
  const surface = run.advance(20000)
  assert.equal(surface.capture.distance, 0)
  assert.equal(surface.capture.resistance, 0)
  assert.equal(surface.capture.tension, 100)
  assert.ok(surface.capture.integrity > 0 && surface.capture.integrity < 100)
  assert.ok(Math.abs(surface.targets.find(t => t.id === surface.contact.targetId).y - 30) < 1e-9)
  assert.equal(surface.phase, 'hauled')
  assert.deepEqual(run.advance(1000).hook, surface.hook)
})

test('miss stops despite scheduled or newly queued reel input', () => {
  const run = createRun(42, [{ ...cast, aim: { x: 310, y: 510 } }, start(24)])
  const miss = run.advance(2000)
  run.enqueue(start(25))
  assert.deepEqual(run.advance(1000), miss)
  assert.deepEqual(run.events(), [{ type: 'missed', tick: 23 }])
  assert.equal(run.isActive(), false)
})
