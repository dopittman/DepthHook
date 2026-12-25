import assert from 'node:assert/strict'
import test from 'node:test'
import { beginSurvey, freshProfile, lockSurveyEquipment, settleSurvey } from '../dist/contract.js'
import { assistDecision, assistEligibility } from '../dist/haul-assist.js'
import { baseDiveRig, createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { replayDive } from '../scripts/dive-replay.mjs'

function clearedQuick(repeats) {
  let p = freshProfile()
  for (let i = 0; i < repeats; i++) {
    p = beginSurvey(p, 100 + i, undefined, 'standard', 'town', 'quick')
    p = settleSurvey(p, p.survey.attemptId, 'hauled', 'wisp', 100)
  }
  return p
}
const quick = p => beginSurvey(p, 42, undefined, 'standard', 'town', 'quick')
const west = diveRecordings.find(r => r.id === 'verge-left-fork-v2')
const short = diveRecordings.find(r => r.id === 'verge-grazing-touch-v2')

test('assistance requires a manual latch, a cleared standard order, five primary hauls and a known target', () => {
  const run = createDiveRun(42, short.commands, {}, short.version)
  const familiar = quick(clearedQuick(5))
  const start = run.snapshot()
  assert.match(assistEligibility(start, familiar), /Latch/)
  assert.equal(assistDecision(start, 78).command, undefined)
  const latch = run.advance(short.endTick * 1000 / 30)
  run.dispose()
  assert.equal(assistEligibility(latch, familiar), undefined)
  assert.match(assistEligibility(latch, undefined), /standard/)
  assert.match(assistEligibility(latch, quick(clearedQuick(4))), /4\/5/)
  assert.match(assistEligibility(latch, beginSurvey(clearedQuick(5), 42)), /Complete/)
  assert.match(assistEligibility(latch, beginSurvey(clearedQuick(5), 42, undefined, 'heavy-current', 'town', 'quick')), /standard/)
  for (const [id, species] of [['ember-wisp', 'wisp'], ['chain-eater', 'chain-eater']]) {
    const unfamiliar = { ...latch, targets: [{ ...latch.targets[0], id, species }], contact: { ...latch.contact, targetId: id } }
    assert.match(assistEligibility(unfamiliar, familiar), /manually first/)
  }
})

test('a mastered Gutfin releases for warning and high tension; compare manual and assisted time and wear on identical input', () => {
  let p = freshProfile()
  for (let i = 0; i < 5; i++) {
    p = beginSurvey(p, 100 + i)
    for (const id of ['wisp', 'gutfin', 'chain-eater']) {
      p = settleSurvey(lockSurveyEquipment(p), p.survey.attemptId, 'hauled', id, 100)
    }
  }
  p = beginSurvey(p, 42)
  function returnHome(assisted) {
    const run = createDiveRun(42, west.commands, {}, west.version)
    const latch = run.advance(west.endTick * (1000 / 30))
    assert.equal(assistEligibility(latch, p), undefined)
    const reasons = new Set()
    let state = latch
    while (state.tick < 3000 && ['latched', 'reeling'].includes(state.phase)) {
      const pulling = state.phase === 'reeling'
      let cmd
      if (assisted) {
        const decision = assistDecision(state, baseDiveRig.safeTension)
        cmd = decision.command
        if (cmd === 'reel-stop') reasons.add(decision.reason)
      } else {
        const hold = state.threat?.stage !== 'active' && state.capture.tension < (pulling ? 94 : 35)
        if (hold !== pulling) cmd = hold ? 'reel-start' : 'reel-stop'
      }
      if (cmd) run.enqueue({ tick: state.tick + 1, type: cmd })
      state = run.advance(1000 / 30)
    }
    assert.equal(state.phase, 'hauled')
    for (const fps of [30, 60]) {
      const replay = replayDive({ version: 2, seed: 42, commands: run.commands(), endTick: state.tick,
        expectedEvents: run.events() }, fps)
      assert.deepEqual(replay, state)
    }
    run.dispose()
    return { ticks: state.tick - latch.tick, wear: 100 - state.integrity, reasons: [...reasons] }
  }
  const manual = returnHome(false), assist = returnHome(true)
  assert.ok(assist.reasons.some(reason => reason.startsWith('Released for fins flaring')))
  assert.equal(assist.wear, 0)
  assert.ok(manual.wear > assist.wear && manual.ticks < assist.ticks)
  console.log('Gutfin return · manual ' + manual.ticks + ' ticks / ' + manual.wear.toFixed(2) +
    ' wear · assisted ' + assist.ticks + ' ticks / ' + assist.wear.toFixed(2) + ' wear')
})
