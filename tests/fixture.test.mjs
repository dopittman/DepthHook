import assert from 'node:assert/strict'
import test from 'node:test'
import { fixture, fixtures, validateFixtures } from '../dist/fixture.js'
import { createRun } from '../dist/run.js'

test('each authored event matches playback at 30 and 60 fps', () => {
  validateFixtures(fixtures)
  for (const entry of fixtures) {
    const states = [30, 60].map(fps => {
      const run = createRun(entry.seed, entry.commands)
      for (let frame = 0; run.isActive() && frame < fps * 5; frame++) run.advance(1000 / fps)
      assert.equal(run.isActive(), false, entry.id)
      assert.deepEqual(run.events(), entry.expectedEvents)
      const state = run.snapshot()
      const latch = entry.expectedEvents.find(event => event.type === 'latched')
      assert.equal(state.phase, latch ? 'latched' : 'missed')
      assert.deepEqual(state.contact, latch ? { tick: latch.tick, targetId: latch.targetId } : null)
      return state
    })
    assert.deepEqual(states[0], states[1], entry.id)
  }
})

test('fixture schema catches duplicate IDs and malformed replay data', () => {
  assert.throws(() => validateFixtures([fixture, fixture]), /Duplicate fixture ID/)
  for (const patch of [
    { id: ' ' }, { contentVersion: 0 }, { seed: -1 }, { commands: [] },
    { commands: [{ tick: 1, type: 'cast', aim: { x: 361, y: 30 } }] },
    { expectedEvents: [] }, { expectedEvents: [{ type: 'latched', tick: 12 }] },
    { expectedEvents: [{ type: 'missed', tick: 0 }] },
    { expectedEvents: [{ type: 'missed', tick: 23, targetId: 'wisp-shallow' }] },
    { expectedEvents: [{ type: 'unknown', tick: 12 }] },
  ]) {
    assert.throws(() => validateFixtures([{ ...fixture, ...patch }]), Error, JSON.stringify(patch))
  }
})
