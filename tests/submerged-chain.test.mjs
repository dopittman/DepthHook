import assert from 'node:assert/strict'
import test from 'node:test'
import { tileSegmentClear } from '../dist/cavern.js'
import { createSubmergedChain, hookFits } from '../dist/submerged-chain.js'

const point = (x, y) => ({ x, y })
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const excess = chain => chain.slice(1).reduce((sum, p, i) => sum + distance(p, chain[i]), 0) -
  distance(chain[0], chain.at(-1))
const meanX = chain => chain.reduce((sum, p) => sum + p.x, 0) / chain.length

test('moving the hook loads the line on descent, feeds slack on retreat, then takes it up under load', () => {
  const s = createSubmergedChain(), anchor = point(80, 30)
  let tick = 0, y = 45
  const frame = (dy, pulling = false) => {
    y += dy
    const tip = point(80, y)
    const pose = s.update({ tick: ++tick, route: [anchor, tip], pulling })
    assert.deepEqual(pose.chain[0], anchor)
    assert.deepEqual(pose.chain.at(-1), tip)
    return pose
  }
  let descent, returned, hauled
  for (let i = 0; i < 40; i++) descent = frame(3)
  for (let i = 0; i < 50; i++) frame(0)
  for (let i = 0; i < 22; i++) returned = frame(-2)
  for (let i = 0; i < 20; i++) hauled = frame(-1, true)
  assert.ok(excess(returned.chain) > 4)
  assert.ok(excess(descent.chain) < excess(returned.chain) / 4)
  assert.ok(excess(hauled.chain) < 1)
  assert.ok(Math.max(...returned.chain.map(p => Math.abs(p.x - anchor.x))) > 4)
})

test('spatial currents bend free joints and idle joints settle into a small continuing motion', () => {
  const route = [point(30, 10), point(30, 155)]
  const west = createSubmergedChain(), east = createSubmergedChain(), still = createSubmergedChain()
  let w, e, a, b
  for (let tick = 0; tick <= 145; tick++) {
    w = west.update({ tick, route, current: p => point(p.y > 30 ? -36 : 0, 0) })
    e = east.update({ tick, route, current: p => point(p.y > 30 ? 36 : 0, 0) })
    b = still.update({ tick, route })
    if (tick === 105) a = b
  }
  assert.ok(meanX(e.chain) - meanX(w.chain) > 7)
  assert.ok(Math.abs(meanX(a.chain) - meanX(b.chain)) > .1)
  assert.ok(b.chain.every(p => Math.abs(p.x - 30) < 6))
  assert.notEqual(a.angle, b.angle)
  const reduced = still.update({ tick: 145, route, reducedMotion: true })
  assert.deepEqual(reduced, { chain: route, angle: 0 })
  assert.deepEqual(still.update({ tick: 146, route, reducedMotion: true }), reduced)
})

test('an unblocked turn clears; a required bend rests on rock and resists water pressure', () => {
  const map = ['.......', '.......', '.......', '...##..', '...##..', '.......', '.......']
  const clear = (a, b) => tileSegmentClear(map, 32, a, b, 2.6)
  const route = [point(70, 145), point(69, 68), point(145, 70)]
  const free = createSubmergedChain(), corner = createSubmergedChain()
  const open = free.update({ tick: 0, route, reducedMotion: true }).chain
  assert.deepEqual(open, [route[0], route.at(-1)])
  const pins = corner.update({ tick: 0, route, clear, reducedMotion: true }).chain
  assert.equal(pins.length, 3)
  assert.ok(distance(pins[1], route[1]) > 15, 'turn slips from hook waypoint toward supporting rock')
  assert.ok(!clear(pins[0], pins[2]))
  for (let tick = 1; tick < 90; tick++) {
    const pose = corner.update({ tick, route, clear, current: () => point(70, 70) })
    assert.deepEqual(pose.chain[0], route[0])
    assert.deepEqual(pose.chain.at(-1), route.at(-1))
    assert.ok(pose.chain.every((p, i) => !i || clear(pose.chain[i - 1], p)))
  }
})

test('quick turns retain material inertia, render sampling leaves the fixed-tick state unchanged, and a new anchor resets it', () => {
  const thirty = createSubmergedChain(), sixty = createSubmergedChain()
  let turn, settled
  for (let tick = 0; tick < 120; tick++) {
    const route = [point(0, 0), point(tick < 40 ? 0 : Math.min(52, (tick - 40) * 4), 135)]
    const input = { tick, route }
    const a = thirty.update(input)
    assert.deepEqual(sixty.update(input), a)
    assert.deepEqual(sixty.update(input), a)
    if (tick === 48) turn = a
    if (tick === 119) settled = a
  }
  const mid = turn.chain[Math.floor(turn.chain.length / 2)]
  assert.ok(mid.x < turn.chain.at(-1).x * mid.y / 135 - 2)
  assert.ok(Math.abs(settled.angle) < Math.abs(turn.angle))
  const moved = { tick: 120, route: [point(470, 115), point(470, 135)] }
  assert.deepEqual(thirty.update(moved), createSubmergedChain().update(moved))
})

test('the brass hook tips onto the floor, pivots in a corner and settles when lifted clear', () => {
  const s = createSubmergedChain(), reduced = createSubmergedChain()
  const clear = (a, b) => [a, b].every(p => p.x >= 2.6 && p.y >= 2.6 && p.x <= 97.4 && p.y <= 97.4)
  const metal = [point(0, -2.4), point(5, 8.9), point(5.7, 13), point(0, 20), point(-5.7, 13)]
  let angle = 0, onFloor
  for (let tick = 0; tick < 245; tick++) {
    const eye = point(50 - Math.max(0, Math.min(45, tick - 40)) + Math.max(0, Math.min(45, tick - 100)),
      Math.min(95, 55 + tick) - Math.max(0, Math.min(40, tick - 100)))
    const input = { tick, route: [point(50, 30), eye], clear }
    const pose = s.update(input)
    const staticPose = reduced.update({ ...input, reducedMotion: true })
    for (const p of [pose, staticPose]) {
      assert.ok(hookFits(eye, p.angle, clear), 'metal clears the room even at five-unit eye clearance')
      for (const local of metal) {
        const x = eye.x + local.x * Math.cos(p.angle) - local.y * Math.sin(p.angle)
        const y = eye.y + local.x * Math.sin(p.angle) + local.y * Math.cos(p.angle)
        assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100)
      }
    }
    assert.ok(Math.abs(pose.angle - angle) < .5, 'floor contact remains on the same angular branch')
    if (tick === 40) onFloor = Math.abs(pose.angle)
    angle = pose.angle
  }
  assert.ok(onFloor > 1.4)
  assert.ok(Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < .15)
})
