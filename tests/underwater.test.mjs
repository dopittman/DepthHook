import assert from 'node:assert/strict'
import test from 'node:test'
import { clearSegment } from '../dist/cavern.js'
import { createDiveChain } from '../dist/underwater.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'

test('linked chain stays on the wet side of the walls during a recorded deep dive at both frame rates', () => {
  const fixture = diveRecordings.find(f => f.id === 'verge-deep-room')
  function replay(fps) {
    const run = createDiveRun(fixture.seed, fixture.commands, {}, fixture.version)
    const material = createDiveChain()
    let maxPins = 0, lastPose = material.advance(run.snapshot(),false)
    try {
      for (let frame = 0; frame < fixture.endTick * fps / 30; frame++) {
        const state = run.advance(1000 / fps)
        lastPose = material.advance(state,false)
        maxPins = Math.max(maxPins,state.route.length)
        assert.deepEqual(lastPose.chain[0],state.route[0])
        assert.deepEqual(lastPose.chain.at(-1),state.hook)
        for (let i = 1; i < lastPose.chain.length; i++) {
          assert.ok(clearSegment(lastPose.chain[i-1],lastPose.chain[i],2.6,state.passage?.open,state.layoutSeed,state.chaseItems?.grateOpen))
        }
      }
      assert.ok(maxPins > 2)
      return lastPose
    } finally { run.dispose() }
  }
  assert.deepEqual(replay(30),replay(60))
})
