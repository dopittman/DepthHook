import test from 'node:test'
import assert from 'node:assert/strict'
import { createSimulation, firstContact } from '../dist/domain.js'
import { expectedContact, fixture } from '../dist/fixture.js'

test('seeded cast selects the nearer moving Wisp and freezes on latch', () => {
  const sim = createSimulation(fixture.seed)
  const initial = sim.snapshot()
  for (let i = 0; i < expectedContact.tick; i++) sim.step(fixture.commands)
  const hit = sim.snapshot()
  assert.equal(hit.phase, 'latched')
  assert.deepEqual(hit.contact, expectedContact)
  assert.ok(hit.targets.every(t => Math.abs(t.x - 180) < t.radius))
  assert.notDeepEqual(hit.targets, initial.targets)
  assert.deepEqual(sim.step([]), hit)
})

test('miss freezes at maximum reach', () => {
  const sim = createSimulation(42)
  const commands = [{ tick: 1, type: 'cast', aim: { x: 310, y: 510 } }]
  for (let i = 0; i < 23; i++) sim.step(commands)
  const miss = sim.snapshot()
  assert.equal(miss.phase, 'missed')
  assert.equal(miss.contact, null)
  assert.ok(Math.abs(Math.hypot(miss.hook.x - 180, miss.hook.y - 30) - 500) < 1e-8)
  assert.deepEqual(sim.step([]), miss)
})

test('sweep catches moving targets between endpoints and resolves simultaneous contacts by ID', () => {
  const start = { x: 0, y: 0 }
  const end = { x: 20, y: 0 }
  const before = ['z', 'a', 'b'].map(id => ({ id, x: id === 'b' ? 15 : 10, y: -5, radius: 1 }))
  const after = before.map(t => ({ ...t, y: 5 })).reverse()
  const result = firstContact(start, end, before, after)
  assert.equal(result.id, 'a')
  assert.ok(result.fraction > 0.45 && result.fraction < 0.5)
  assert.deepEqual(firstContact(start, end, before, after.reverse()), result)
})

test('seed varies drift and public snapshots isolate simulation state', () => {
  const sim = createSimulation(42)
  const original = sim.snapshot()
  sim.snapshot().targets[0].x = 999
  assert.deepEqual(sim.snapshot(), original)
  assert.notDeepEqual(createSimulation(43).snapshot().targets, original.targets)
  assert.equal(sim.step([{ tick: 2, type: 'cast', aim: { x: 180, y: 500 } }]).phase, 'ready')
})
