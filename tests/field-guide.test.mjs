import assert from 'node:assert/strict'
import test from 'node:test'
import { beginSurvey, decodeProfile, dockSurvey, discoverMooring, endSurvey, equipItem, freshProfile, settleSurvey } from '../dist/contract.js'
import { fieldEntries, journalCounts, nessaDiveCue, nessaLesson, nextUnlock, openingDives } from '../dist/field-guide.js'
import { allocatePassives } from '../dist/passives.js'
import { buildPresets } from '../dist/build-gear.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'

function haul(profile, id, order = 'quick') {
  const active = beginSurvey(profile, 42, undefined, 'standard', 'town', order)
  return settleSurvey(active, active.survey.attemptId, 'hauled', id, 100)
}

test('Nessa follows the recorded gear, hauls, armor, passive and boss rather than elapsed time', () => {
  const fresh = freshProfile()
  assert.equal(nessaLesson(fresh), 0)
  const first = haul(fresh, 'wisp')
  assert.equal(nessaLesson(first), 3)
  const fitted = equipItem(first, first.rewards[0].item.id)
  assert.equal(nessaLesson(fitted), 4)
  const second = haul(fitted, 'wisp')
  assert.equal(nessaLesson(second), 5)
  const armored = haul(second, 'shardback', 'salvage')
  assert.equal(nessaLesson(armored), 6)
  const chosen = allocatePassives(armored, ['ballast'])
  assert.equal(nessaLesson(chosen), 7)
  const boss = endSurvey(haul(chosen, 'chain-eater', 'survey'))
  assert.equal(nessaLesson(boss), 8)
  assert.equal(journalCounts(boss).get('chain-eater'), 1)
  assert.equal(decodeProfile(JSON.parse(JSON.stringify({ ...boss, tutorial: 'dismissed' }))).tutorial, 'dismissed')
  assert.throws(() => decodeProfile({ ...boss, tutorial: 'invalid' }))
})

test('closest unlock reports genuine banked XP and token balances; failed dives count as returns only', () => {
  const fresh = freshProfile()
  assert.equal(nextUnlock(fresh).name, 'Quickspool winch')
  const active = beginSurvey(fresh, 41)
  const failed = settleSurvey(active, active.survey.attemptId, 'failed')
  assert.equal(openingDives(failed).returns, 1)
  assert.deepEqual(nextUnlock(failed), nextUnlock(fresh))
  const first = haul(endSurvey(failed), 'wisp')
  assert.deepEqual([nextUnlock(first).name, nextUnlock(first).earned, nextUnlock(first).goal], ['Passive point 2', 10, 40])
  let repeat = first
  for (let n = 0; n < 15; n++) repeat = endSurvey(haul(repeat, 'chain-eater', n === 0 ? 'survey' : 'boss'))
  assert.deepEqual([nextUnlock(repeat).name, nextUnlock(repeat).earned, nextUnlock(repeat).goal], ['Boss unique exchange', 15, 15])
})

test('bestiary separates primary and spectral specimens, and the Bell log counts a paired return once', () => {
  const base = { ...freshProfile(), buildLoadout: buildPresets.find(p => p.id === 'thousand').loadout }
  const first = beginSurvey(base, 42)
  const id = first.survey.attemptId
  const docked = dockSurvey(discoverMooring(first, id), id)
  const banked = settleSurvey(docked, id, 'hauled', 'gutfin', 100, 'fork-landing', undefined, 'ember-wisp')
  const journal = journalCounts(banked)
  assert.equal(journal.get('ember-wisp'), 1)
  assert.equal(journal.get('gutfin'), 1)
  assert.ok(!journal.has('wisp'))
  const { returns, goals } = openingDives(banked)
  assert.equal(returns, 1)
  assert.equal(goals.length, 10)
  assert.ok(goals[1].done && goals[7].done)
  assert.ok(!goals[9].done)
  assert.equal(new Set(fieldEntries.map(e => e.id)).size, 6)
})

test('live Wisp lessons respond to a bend, a tension release and the final pull', () => {
  const state = { phase: 'reeling', contact: { targetId: 'wisp' }, capture: { tension: 18 },
    length: 70, route: [{ x: 0,y: 0 }, { x: 15,y: 12 }, { x: 45,y: 15 }] }
  assert.match(nessaDiveCue(state), /corner/)
  assert.match(nessaDiveCue({ ...state, capture: { tension: 46 } }), /Release the reel/)
  assert.match(nessaDiveCue({ ...state, phase: 'latched' }), /tension fall/)
  assert.match(nessaDiveCue({ ...state, length: 0, route: state.route.slice(0, 1) }), /winch/)
  assert.equal(nessaDiveCue({ ...state, phase:'steering', encounter: { targetId: 'shardback' } }), undefined)
})

test('the opening Wisp route teaches its corner and release on the way to a real haul at both frame rates', () => {
  const first = diveRecordings.find(recording => recording.id === 'verge-steer-and-haul-v2')
  for (const fps of [30, 60]) {
    const run = createDiveRun(first.seed, first.commands, { reach: 800 },first.version)
    try {
      const cues = new Set()
      let released = false, final
      for (let frame = 0; frame < fps * 20; frame++) {
        final = run.advance(1000 / fps)
        const cue = nessaDiveCue(final)
        if (cue) cues.add(cue)
        if (!released && cue?.includes('Release the reel now')) {
          released = true
          run.enqueue({ tick: final.tick + 1, type: 'reel-stop' })
          run.enqueue({ tick: final.tick + 20, type: 'reel-start' })
        }
        if (final.phase === 'hauled') break
      }
      assert.equal(final.phase, 'hauled')
      assert.ok([...cues].some(cue => cue.includes('around the corner')))
      assert.ok([...cues].some(cue => cue.includes('tension fall')))
      assert.ok(run.events().some(event => event.type === 'reel-stopped'))
    } finally { run.dispose() }
  }
})
