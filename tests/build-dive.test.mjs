import assert from 'node:assert/strict'
import test from 'node:test'
import { buildPresets } from '../dist/build-gear.js'
import { clearSegment, guidePath, verge, weakPassage } from '../dist/cavern.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { surveyRigTuning } from '../dist/dive-rig.js'
import { fullLantern } from '../dist/lantern.js'
import { starterRig } from '../dist/practice.js'

const tickMs = 1000 / 30
const seed = 42
const dim = { capturedIds: [], integrity: 100, lantern: { ...fullLantern(), dimmed: true } }
const steer = (tick, x, y) => ({ tick, type: 'steer', x, y })
const press = (tick, type) => ({ tick, type })
const fixture = id => diveRecordings.find(recording => recording.id === id + '-v2')
const preset = id => surveyRigTuning(starterRig, [], 'standard', buildPresets.find(p => p.id === id).loadout)

function replayBoth(commands, tuning, checkpoint, endTick, inspect = () => {}) {
  const a = createDiveRun(seed, commands, tuning, 2, checkpoint)
  const b = createDiveRun(seed, commands, tuning, 2, checkpoint)
  try {
    for (let tick = 1; tick <= endTick; tick++) {
      const before = a.snapshot(), after = a.advance(tickMs)
      assert.deepEqual(b.advance(tickMs / 2), before)
      assert.deepEqual(b.advance(tickMs / 2), after)
      for (let index = 1; index < after.route.length; index++) {
        assert.ok(clearSegment(after.route[index - 1], after.route[index], 5, after.passage?.open))
      }
      inspect(after, before)
    }
    assert.deepEqual(b.events(), a.events())
    return { state: a.snapshot(), events: a.events() }
  } finally {
    a.dispose()
    b.dispose()
  }
}

// Record ordinary axis, reel and utility inputs from the same decision rules.
// A held direction steers to each bend; the winch releases for danger and strain.
function recordEncounter(tuning, waypoints) {
  const run = createDiveRun(seed, [], tuning, 2, dim)
  try {
    let waypoint = 0, s = run.snapshot()
    for (let step = 0; step < 5000; step++) {
      const tick = s.tick + 1
      if (s.phase === 'steering') {
        const [x, y] = waypoints[waypoint]
        const dx = x - s.hook.x, dy = y - s.hook.y, distance = Math.hypot(dx, dy)
        if (distance < 14 && waypoint < waypoints.length - 1) waypoint++
        run.enqueue(steer(tick, dx / Math.max(distance, 1), dy / Math.max(distance, 1)))
      } else if (s.phase === 'reeling' || s.phase === 'latched') {
        const useUtility = s.utility.eligible && (tuning.build !== 1 || s.capture.tension >= 45)
        if (useUtility) run.enqueue(press(tick, 'utility'))
        const reeling = s.phase === 'reeling'
        const hold = (!s.threat || (tuning.build === 2 && useUtility)) &&
          s.capture.tension < (reeling ? 68 : 27)
        if (hold !== reeling) run.enqueue(press(tick, hold ? 'reel-start' : 'reel-stop'))
      } else break
      s = run.advance(tickMs)
    }
    assert.equal(s.phase, 'hauled')
    return { endTick: s.tick, commands: run.commands(), events: run.events() }
  } finally {
    run.dispose()
  }
}

const west = [[408, 265], [168, 263], [168, 452]]
const east = [[408, 265], [552, 262], [552, 452]]

test('all three loaner presets bank the western Gutfin with different utility commands and outcomes at 30/60 fps', () => {
  for (const [id, event] of [['titan', 'chain-stabilized'], ['storm', 'surge-interrupted'], ['thousand', 'echo-latched']]) {
    const tuning = preset(id)
    const recording = recordEncounter(tuning, west)
    const activated = recording.events.find(e => e.type === event)
    assert.ok(activated)
    const { state, events } = replayBoth(recording.commands, tuning, dim, recording.endTick, (s, previous) => {
      if (s.tick !== activated.tick) return
      if (id === 'titan') {
        assert.ok(previous.capture.tension - s.capture.tension > 20)
        assert.equal(s.utility.cooldownTicks, 300)
      } else if (id === 'storm') {
        assert.equal(previous.threat.stage, 'warning')
        assert.equal(s.threat, null)
        assert.equal(s.utility.cooldownTicks, 240)
      } else {
        const wisp = previous.targets.find(t => t.id === s.utility.echoTargetId)
        assert.ok(wisp && wisp.id !== s.contact.targetId)
        assert.ok(clearSegment(previous.hook, wisp))
        assert.equal(s.utility.cooldownTicks, 360)
      }
    })
    assert.deepEqual(recording.events, events)
    assert.equal(state.contact.targetId, 'gutfin')
    assert.equal(state.integrity, 100)
    assert.equal(state.length, 0)
    assert.equal(state.capture.resistance, 0)
    assert.equal(events.filter(e => e.type === 'echo-hauled').length, id === 'thousand' ? 1 : 0)
    if (id === 'thousand') {
      assert.equal(state.utility.echoTargetId, 'ember-wisp')
      assert.deepEqual(events.slice(-2).map(e => [e.type, e.targetId, e.tick]), [
        ['echo-hauled', 'ember-wisp', state.tick], ['hauled', 'gutfin', state.tick],
      ])
    }
  }
})

test('physical breakthrough opens the central shortcut only within paid reach, including on subsequent rigs', () => {
  const down = [steer(1, 0, 1)]
  for (const id of ['starter', 'storm', 'thousand']) {
    const { state, events } = replayBoth(down, preset(id), dim, 120)
    assert.ok(state.hook.y <= weakPassage.y - 5)
    assert.ok(!events.some(e => e.type === 'passage-opened'))
  }
  const short = replayBoth(down, { ...preset('titan'), reach: 209 }, dim, 120)
  assert.equal(short.state.passage.open, false)
  const titan = replayBoth(down, preset('titan'), dim, 120)
  assert.equal(titan.state.passage.open, true)
  assert.ok(titan.state.hook.y > weakPassage.y + weakPassage.height)
  assert.deepEqual(titan.events, [{ type: 'passage-opened', tick: 50 }])
  const destination = { x: verge.origin.x, y: 550 }
  assert.deepEqual(guidePath(verge.origin, destination, true), [destination])
  assert.ok(guidePath(verge.origin, destination).length > 1)
  const reopened = replayBoth(down, {}, { ...dim, passageOpen: true }, 120)
  assert.ok(reopened.state.hook.y > destination.y)
  assert.ok(!reopened.events.some(e => e.type === 'passage-opened'))
})

test('Titan hauls the Chain-Eater back through the opened center shaft', () => {
  const tuning = preset('titan')
  const recording = recordEncounter(tuning, [[408, 270], [408, 570], [408, 790], [408, 882]])
  let usedShortcut = false
  const { state, events } = replayBoth(recording.commands, tuning, dim, recording.endTick, s => {
    if (s.phase === 'reeling' && s.hook.y > weakPassage.y && s.hook.y < weakPassage.y + weakPassage.height &&
        s.hook.x > weakPassage.x && s.hook.x < weakPassage.x + weakPassage.width) usedShortcut = true
  })
  assert.ok(usedShortcut)
  assert.equal(state.contact.targetId, 'chain-eater')
  assert.equal(events.at(-1).type, 'hauled')
})

test('the Storm loaner rides the opposing current to the armored eastern encounter', () => {
  const tuning = preset('storm')
  const recording = recordEncounter(tuning, east)
  let easternDescent = false
  const { state, events } = replayBoth(recording.commands, tuning, dim, recording.endTick, s => {
    if (s.hook.x > 530 && s.hook.y > 380 && s.phase === 'steering') easternDescent = true
  })
  assert.ok(easternDescent)
  assert.equal(state.contact.targetId, 'shardback')
  assert.equal(events.filter(e => e.type === 'current-ridden').length, 1)
})

test('an echo requires a living, unbanked neighbor, survives brightening once latched, and pays nothing after a release', () => {
  const commands = fixture('verge-left-fork').commands
  const tuning = { build: 3 }
  const inputs = [...commands, press(98, 'utility'), press(98, 'utility')]
  for (const checkpoint of [{ ...dim, lantern: fullLantern() }, { ...dim, capturedIds: ['ember-wisp'] }]) {
    const empty = replayBoth(inputs, tuning, checkpoint, 98)
    assert.equal(empty.state.utility.echoTargetId, undefined)
    assert.equal(empty.state.utility.cooldownTicks, 0)
  }
  const brightened = replayBoth([...commands, press(98, 'lantern-toggle'), press(98, 'utility')], tuning, dim, 98)
  assert.equal(brightened.state.utility.echoTargetId, undefined)
  const marked = replayBoth([...inputs, press(99, 'lantern-toggle')], tuning, dim, 110)
  assert.equal(marked.state.utility.echoTargetId, 'ember-wisp')
  assert.equal(marked.state.lantern.dimmed, false)
  assert.equal(marked.events.filter(e => e.type === 'echo-latched').length, 1)
  const lost = replayBoth([...inputs, press(99, 'abort')], tuning, dim, 99)
  assert.equal(lost.state.utility.echoTargetId, undefined)
  assert.ok(!lost.events.some(e => e.type === 'echo-hauled'))
  const broken = replayBoth([...inputs, press(98, 'reel-start')], { ...tuning, safeTension: 0, tensionLoad: 4000, wearCoefficient: 4000 }, dim, 98)
  assert.equal(broken.state.phase, 'broken')
  assert.equal(broken.state.utility.echoTargetId, undefined)
})

test('unique equipment rules activate only on their stated conditions', () => {
  const right = fixture('verge-armored-deflection'), west = fixture('verge-left-fork')
  const cracked = { ...dim, integrity: 68 }
  const haul = [...right.commands, press(right.endTick + 1, 'reel-start')]
  const normal = replayBoth(haul, { penetration: 2 }, cracked, right.endTick + 1).state
  const armored = replayBoth(haul, { penetration: 2, rules: 1 | 4 }, cracked, right.endTick + 1)
  assert.ok(armored.state.capture.resistance < normal.capture.resistance)
  assert.equal(armored.state.integrity, 83)
  assert.equal(armored.events.filter(e => e.type === 'armor-restored').length, 1)
  const over = { safeTension: 0, wearCoefficient: 0 }
  const pull = [...west.commands, press(west.endTick + 1, 'reel-start')]
  const plain = replayBoth(pull, over, dim, west.endTick + 15).state
  const unyielding = replayBoth(pull, { ...over, rules: 2 }, dim, west.endTick + 15).state
  assert.ok(unyielding.capture.resistance < plain.capture.resistance)

  const snap = replayBoth(pull, { ...over, rules: 8, tensionLoad: 3000, wearCoefficient: 4000 }, dim, west.endTick + 2)
  assert.equal(snap.events.filter(e => e.type === 'last-light').length, 1)
  assert.equal(snap.state.phase, 'broken')
  const release = [...pull, press(west.endTick + 92, 'reel-stop')]
  const slack = replayBoth(release, over, dim, west.endTick + 92).state
  const bell = replayBoth(release, { ...over, rules: 16 }, dim, west.endTick + 92).state
  assert.equal(bell.threat.stage, 'active')
  assert.ok(Math.abs(slack.capture.tension - bell.capture.tension - 1) < 1e-8)
})
