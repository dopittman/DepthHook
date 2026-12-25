import assert from 'node:assert/strict'
import test from 'node:test'
import { beginSurvey, decodeProfile, endSurvey, freshProfile, settleSurvey } from '../dist/contract.js'
import { assignCatch, distributeBulk, forgeOpen, oddaRubble, rescueOdda, researchNote, setTownPreference,
  squareReturns, townScrap, unassignedCatches } from '../dist/town.js'
import { craftingScrap, rerollAffix, salvageItems } from '../dist/crafting.js'
import { createDiveRun } from '../dist/dive.js'
import { cavernRows, guidePath, verge, vergeMooring } from '../dist/cavern.js'
import { extendRoute } from '../dist/dive-route.js'

function quick(profile) {
  const active = beginSurvey(profile, 42, undefined, 'standard', 'town', 'quick')
  return settleSurvey(active, active.survey.attemptId, 'hauled', 'wisp', 100)
}

test('a notable gift stays with one resident, a standing order takes repeat hauls, and equipment stays owned', () => {
  const preferred = setTownPreference(freshProfile(), 'nessa')
  const first = quick(preferred)
  const receipt = first.rewards[0].transactionId
  assert.deepEqual(unassignedCatches(first), first.rewards)
  assert.equal(townScrap(first), 0)
  const studied = assignCatch(first, receipt, 'ree')
  assert.equal(assignCatch(studied, receipt, 'ree'), studied)
  assert.throws(() => assignCatch(studied, receipt, 'nessa'), /already assigned/)
  assert.throws(() => assignCatch(first, 'fake', 'ree'), /banked/)
  assert.match(researchNote(first.rewards[0]), /Wisp/)
  const repeat = quick(studied)
  assert.deepEqual(unassignedCatches(repeat), [])
  assert.equal(repeat.town.gifts[1].to, 'nessa')
  assert.equal(townScrap(repeat), 1)
  assert.equal(distributeBulk(repeat), repeat)
  assert.deepEqual(repeat.rewards[0], first.rewards[0])
  assert.deepEqual(decodeProfile(JSON.parse(JSON.stringify(repeat))), repeat)
  const ask = quick(setTownPreference(repeat, 'ask'))
  assert.equal(unassignedCatches(ask).length, 1)
  const broken = structuredClone(repeat)
  broken.town.gifts.push(broken.town.gifts[0])
  assert.throws(() => decodeProfile(broken))
  assert.throws(() => decodeProfile({ ...repeat, town: { ...repeat.town, preference: 'unknown' } }))
})

test('rescued chainwright opens the forge and market sales fund only later crafting operations', () => {
  const first = beginSurvey(freshProfile(), 42, undefined, 'standard', 'town', 'quick')
  assert.equal(rescueOdda(first, 'unknown'), first)
  const rescued = rescueOdda(first, first.survey.attemptId)
  assert.ok(forgeOpen(rescued))
  assert.equal(rescueOdda(rescued, first.survey.attemptId), rescued)
  const receipt = settleSurvey(rescued, rescued.survey.attemptId, 'hauled', 'wisp', 100)
  const sold = assignCatch(receipt, receipt.rewards[0].transactionId, 'nessa')
  assert.equal(craftingScrap(sold), 1)
  const repeat = quick(setTownPreference(sold, 'nessa'))
  const gear = repeat.rewards[0].item
  const crafted = rerollAffix(repeat, gear.id, gear.affixes[0].id)
  assert.equal(craftingScrap(crafted), 0)
  assert.deepEqual(crafted.rewards, repeat.rewards)
  assert.deepEqual(decodeProfile(structuredClone(crafted)), crafted)
  const future = structuredClone(crafted)
  future.town.gifts[1].beforeCrafts = 1
  assert.throws(() => decodeProfile(future), /unfunded/)
  const invalid = structuredClone(crafted)
  invalid.town.rescuedOn = 'survey-1/attempt-10'
  assert.throws(() => decodeProfile(invalid))
  const locked = quick(freshProfile())
  assert.throws(() => salvageItems(locked, [locked.rewards[0].item.id]), /forge/)
})

test('empty returns change the square and never create catch gifts', () => {
  const first = beginSurvey(freshProfile(), 4)
  const failed = settleSurvey(first, first.survey.attemptId, 'failed')
  const again = settleSurvey(failed, failed.survey.attemptId, 'failed')
  assert.deepEqual(unassignedCatches(again), [])
  assert.equal(squareReturns(failed).total, 1)
  assert.equal(squareReturns(again).total, 2)
  assert.notEqual(squareReturns(again).text, squareReturns(failed).text)
  const paid = quick(endSurvey(again))
  assert.equal(squareReturns(paid).total, 3)
  assert.match(squareReturns(paid).text, /waiting/)
})

test('all seeded caverns give a starter Bell chain access to the fixed rescue site before opening the shortcut', () => {
  const maps = new Set()
  for (let seed = 0; seed < 2048; seed++) {
    const key = cavernRows(seed).join('')
    if (maps.has(key)) continue
    maps.add(key)
    let route = { points: [{ x: vergeMooring.x, y: vergeMooring.y }], length: 0 }
    for (const waypoint of guidePath(route.points[0], oddaRubble, false, seed)) {
      const next = extendRoute(route, waypoint, 800, false, seed)
      assert.ok(!next.atReach)
      route = next.route
    }
    assert.equal(route.points.at(-1).x, oddaRubble.x)
    assert.equal(route.points.at(-1).y, oddaRubble.y)
  }
  assert.equal(maps.size, 256)
})

test('Odda must ride the hook from rubble back to an anchor; rescue inputs replay at 30 and 60 fps', () => {
  const checkpoint = { capturedIds: [], integrity: 100, encounters: true, layoutSeed: 42, oddaRescued: false }
  const tuning = { reach: 800, build: 1 }
  const a = createDiveRun(42, [{ tick: 1, type: 'rescue' }], tuning, 2, checkpoint)
  let recording, end, events
  try {
    let s = a.snapshot()
    while (!s.rescue.arrived && s.tick < 350) {
      assert.equal(s.phase, 'steering')
      const tick = s.tick + 1, lift = s.rescue.nearby && !s.rescue.carrying
      if (lift) a.enqueue({ tick, type: 'rescue' })
      const aim = lift || s.rescue.carrying ? verge.origin : oddaRubble
      const dx = aim.x - s.hook.x, dy = aim.y - s.hook.y, length = Math.max(1, Math.hypot(dx, dy))
      a.enqueue({ tick, type: 'steer', x: dx / length, y: dy / length })
      s = a.advance(1000 / 30)
    }
    assert.ok(s.rescue.arrived)
    recording = a.commands()
    end = s
    events = a.events()
    assert.deepEqual(events.map(e => e.type), ['passage-opened','rescue-started','odda-rescued'])
    assert.ok(events[2].tick > events[1].tick + 60)
  } finally { a.dispose() }
  const b = createDiveRun(42, recording, tuning, 2, checkpoint)
  try {
    for (let frame = 0; frame < 2 * end.tick; frame++) b.advance(1000 / 60)
    assert.deepEqual(b.events(), events)
    assert.deepEqual(b.snapshot(), end)
  } finally { b.dispose() }
})
