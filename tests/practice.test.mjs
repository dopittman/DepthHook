import assert from 'node:assert/strict'
import test from 'node:test'
import { practiceEncounter, starterRig } from '../dist/practice.js'
import { createRun } from '../dist/run.js'

const cast = { tick: 1, type: 'cast', aim: { x: 180, y: 500 } }
const start = { tick: 13, type: 'reel-start' }
const tickMs = 1000 / 30

// Read only the cues and capture state displayed to the player. Record inputs for parity checks.
function play(species, missFirstWarning = false) {
  const encounter = practiceEncounter(species, starterRig)
  const run = createRun(42, [cast], encounter)
  const commands = [cast]
  const warnings = []
  const attacks = []
  for (let frame = 0; frame < 1500; frame++) {
    const before = run.snapshot()
    const hold = !before.threat || (missFirstWarning && attacks.length === 0)
    if ((before.phase === 'latched' && hold) || (before.phase === 'reeling' && !hold)) {
      const command = { type: hold ? 'reel-start' : 'reel-stop', tick: before.tick + 1 }
      commands.push(command)
      run.enqueue(command)
    }
    const state = run.advance(tickMs)
    if (state.threat?.stage !== before.threat?.stage && state.threat) {
      const history = state.threat.stage === 'warning' ? warnings : attacks
      history.push({ tick: state.tick, phase: state.threat.bossPhase })
    }
    if (state.phase === 'hauled' || state.phase === 'broken') {
      const replay = createRun(42, commands, encounter)
      for (let f = 0; f < state.tick * 2; f++) replay.advance(1000 / 60)
      assert.deepEqual(replay.snapshot(), state)
      assert.deepEqual(replay.events(), run.events())
      return { state, warnings, attacks }
    }
  }
  assert.fail('Practice hunt exceeded the replay budget')
}

test('Gutfin warns before its thrash and easing off spares the rig', () => {
  const tuning = practiceEncounter('gutfin', starterRig)
  const held = createRun(42, [cast, start], tuning)
  const warning = held.advance(76 * tickMs)
  assert.equal(warning.threat.stage, 'warning')
  const before = held.advance(31 * tickMs)
  const active = held.advance(tickMs)
  assert.equal(active.threat.stage, 'active')
  assert.ok(active.capture.tension - before.capture.tension > 3)
  const risky = held.advance(10000)
  const safe = play('gutfin')
  assert.equal(safe.state.phase, 'hauled')
  assert.equal(safe.state.contact.targetId, 'gutfin-shallow')
  assert.ok(safe.state.capture.integrity > risky.capture.integrity)
  assert.ok(safe.warnings.every((cue, i) => safe.attacks[i].tick - cue.tick === 32))
})

test('Shardback shell rejects iron and admits the lower-power piercing hook', () => {
  const iron = createRun(42, [cast], practiceEncounter('shardback', starterRig))
  assert.equal(iron.advance(1000).phase, 'deflected')
  assert.deepEqual(iron.events()[0], { type: 'deflected', tick: 12, targetId: 'shardback-shallow' })
  const piercing = practiceEncounter('shardback', { ...starterRig, hook: 'piercing-hook' })
  const run = createRun(42, [cast, start], piercing)
  const state = run.advance(42 * tickMs)
  assert.equal(state.phase, 'reeling')
  assert.equal(state.contact.targetId, 'shardback-shallow')
  assert.ok(Math.abs(state.capture.resistance - (85 - 10 / 1.5)) < 1e-8)
})

test('Chain-Eater breaks an uninterrupted hold, while responding to both bite tempos permits a haul', () => {
  const held = createRun(42, [cast, start], practiceEncounter('chain-eater', starterRig))
  assert.equal(held.advance(20000).phase, 'broken')
  const safe = play('chain-eater')
  const late = play('chain-eater', true)
  assert.equal(safe.state.phase, 'hauled')
  assert.equal(safe.state.capture.integrity, 100)
  assert.equal(late.state.phase, 'hauled')
  assert.ok(late.state.capture.integrity < 100 && late.state.capture.integrity > 0)
  const intervals = phase => safe.attacks.slice(1)
    .flatMap((attack, i) => attack.phase === phase && safe.attacks[i].phase === phase
      ? [attack.tick - safe.attacks[i].tick] : [])
  assert.ok(intervals(1).includes(108))
  assert.ok(intervals(2).includes(72))
  assert.ok(safe.warnings.every((cue, i) => safe.attacks[i].tick - cue.tick === 36))
})

test('swapping a single practice part changes the advertised tradeoff on the same seed', () => {
  function observe(rig, tick) {
    const run = createRun(42, [cast, start], practiceEncounter('wisp', rig))
    return run.advance(tick * tickMs).capture
  }
  const geared = observe({ ...starterRig, winch: 'geared-winch' }, 43)
  const starter = observe(starterRig, 43)
  assert.ok(geared.distance < starter.distance)
  assert.ok(geared.tension > starter.tension)
  assert.ok(observe({ ...starterRig, hook: 'piercing-hook' }, 43).resistance > starter.resistance)
  const tempered = { ...starterRig, chain: 'tempered-chain' }
  assert.ok(observe(tempered, 200).integrity > observe(starterRig, 200).integrity)
  function released(rig) {
    const run = createRun(42, [cast, start, { type: 'reel-stop', tick: 200 }], practiceEncounter('wisp', rig))
    return run.advance(210 * tickMs).capture
  }
  assert.ok(released(tempered).tension > released(starterRig).tension)
})
