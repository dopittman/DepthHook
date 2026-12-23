import assert from 'node:assert/strict'
import test from 'node:test'
import RAPIER from '@dimforge/rapier2d-compat'
import { canOccupy, verge } from '../dist/cavern.js'
import { createDiveRun } from '../dist/dive.js'
import { createHookPhysics, waterCurrent } from '../dist/hook-physics.js'

const tickMs = 1000 / 30

test('identical thrust crosses still water and is displaced in opposite directions at the forks', () => {
  function steerEast(origin) {
    const body = createHookPhysics(origin)
    try {
      let p = origin
      for (let tick = 1; tick <= 14; tick++) {
        const delta = body.step(p, { x: 1, y: 0 }, tick)
        const next = { x: p.x + delta.x, y: p.y + delta.y }
        body.constrain(p, delta, next)
        p = next
      }
      return p.y - origin.y
    } finally {
      body.dispose()
    }
  }
  assert.equal(steerEast(verge.origin), 0)
  assert.ok(steerEast({ x: 168, y: 424 }) > 7)
  assert.ok(steerEast({ x: 552, y: 424 }) < -7)
  assert.ok(waterCurrent({ x: 408, y: 240 }, 30).x < -20)
  assert.ok(waterCurrent({ x: 408, y: 865 }, 30).x > 24)
})

test('a sharp turn retains forward momentum while the hook responds to the new axis', () => {
  const run = createDiveRun(42, [
    { tick: 1, type: 'steer', x: 0, y: 1 },
    { tick: 18, type: 'steer', x: 1, y: 0 },
  ])
  const before = run.advance(17 * tickMs)
  const turn = run.advance(tickMs)
  const later = run.advance(3 * tickMs)
  assert.ok(turn.velocity.y < before.velocity.y && turn.velocity.y > 130)
  assert.ok(turn.velocity.x > 15 && turn.velocity.x < 40)
  assert.ok(later.velocity.x > turn.velocity.x && later.velocity.y < turn.velocity.y)
  run.dispose()
})

test('swimming moves every free target vertically while its body clears the rock', () => {
  const run = createDiveRun(42)
  const heights = new Map(verge.creatures.map(target => [target.id, []]))
  for (let i = 0; i < 180; i++) {
    const state = run.advance(tickMs)
    assert.deepEqual(state.hook, verge.origin)
    for (const target of state.targets) {
      assert.ok(canOccupy(target, target.radius))
      heights.get(target.id).push(target.y)
    }
  }
  for (const path of heights.values()) assert.ok(Math.max(...path) - Math.min(...path) > 6)
  run.dispose()
})

test('latching, aborting and discarding steering each free their Rapier world exactly once', t => {
  const free = t.mock.method(RAPIER.World.prototype, 'free')
  const buried = createDiveRun(42, [{ tick: 1, type: 'abort' }])
  buried.advance(tickMs)
  buried.dispose()
  assert.equal(free.mock.callCount(), 1)
  const haul = createDiveRun(42, [
    { tick: 1, type: 'steer', x: 0, y: 1 }, { tick: 25, type: 'steer', x: -1, y: 0 },
    { tick: 43, type: 'reel-start' },
  ])
  assert.equal(haul.advance(42 * tickMs).phase, 'latched')
  assert.equal(free.mock.callCount(), 2)
  assert.equal(haul.advance(10000).phase, 'hauled')
  haul.dispose()
  assert.equal(free.mock.callCount(), 2)
  assert.throws(() => createDiveRun(42, [], {}, 3), RangeError)
  const run = createDiveRun(42, [{ tick: 1, type: 'steer', x: 0, y: 1 }])
  const before = run.advance(tickMs)
  run.dispose()
  run.dispose()
  assert.equal(free.mock.callCount(), 3)
  assert.deepEqual(run.snapshot(), before)
  assert.throws(() => run.advance(tickMs), /disposed/)
  assert.throws(() => run.enqueue({ tick: 2, type: 'abort' }), /disposed/)
})
