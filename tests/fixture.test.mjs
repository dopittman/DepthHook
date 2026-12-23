import assert from 'node:assert/strict'
import test from 'node:test'
import { fixture, fixtures, validateFixtures } from '../dist/fixture.js'
import { createRun } from '../dist/run.js'

test('each authored event matches playback at 30 and 60 fps', () => {
  validateFixtures(fixtures)
  for (const entry of fixtures) {
    const [expected] = entry.expectedEvents
    const states = [30, 60].map(fps => {
      const run = createRun(entry.seed, entry.commands)
      for (let frame = 0; frame < expected.tick * (fps / 30); frame++) run.advance(1000 / fps)
      const state = run.snapshot()
      assert.equal(state.phase, expected.type, entry.id)
      assert.equal(state.tick, expected.tick, entry.id)
      const contact = expected.type === 'latched' ? { tick: expected.tick, targetId: expected.targetId } : null
      assert.deepEqual(state.contact, contact, entry.id)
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
