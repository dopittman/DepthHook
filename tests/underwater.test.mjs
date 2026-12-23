import assert from 'node:assert/strict'
import test from 'node:test'
import { clearSegment } from '../dist/cavern.js'
import { underwaterPose } from '../dist/underwater.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'

test('moving chain spans stay anchored and clear of rock, with smaller movement under tension', () => {
  const fixture = diveRecordings.find(f => f.id === 'verge-deep-room')
  const run = createDiveRun(fixture.seed, fixture.commands, {}, fixture.version)
  const state = run.advance(1000 / 30 * fixture.endTick)
  assert.ok(state.route.length > 2)
  const slack = underwaterPose(state, false)
  const tight = underwaterPose({ ...state, phase: 'reeling' }, false)
  for (const { chain } of [slack, tight]) {
    assert.deepEqual(chain[0], state.route[0])
    assert.deepEqual(chain.at(-1), state.hook)
    assert.ok(state.route.every(pin => chain.includes(pin)))
    for (let i = 1; i < chain.length; i++) assert.ok(clearSegment(chain[i - 1], chain[i], 1))
  }
  const arcLength = points => points.slice(1).reduce((total, p, i) => total + Math.hypot(p.x - points[i].x, p.y - points[i].y), 0)
  assert.ok(arcLength(slack.chain) > arcLength(tight.chain))
  assert.deepEqual(underwaterPose(state, true), { chain: state.route, angle: 0 })
  run.dispose()
})
