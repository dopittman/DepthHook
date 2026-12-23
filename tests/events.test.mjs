import assert from 'node:assert/strict'
import test from 'node:test'
import { fixtures } from '../dist/fixture.js'
import { createRun } from '../dist/run.js'

for (const recording of fixtures) {
  test(recording.id + ' publishes its event history once across frame boundaries', () => {
    const run = createRun(recording.seed, recording.commands, recording.encounter)
    run.advance(1000 / 60)
    assert.deepEqual(run.events(), [])
    run.advance(30000)
    assert.deepEqual(run.events(), recording.expectedEvents)
    run.events()[0].tick = -1
    const terminal = run.snapshot()
    assert.deepEqual(run.advance(30000), terminal)
    assert.deepEqual(run.events(), recording.expectedEvents)
  })
}
