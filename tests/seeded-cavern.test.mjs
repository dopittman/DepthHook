import assert from 'node:assert/strict'
import test from 'node:test'
import { cavernRows, canOccupy, clearance, clearSegment, emberWisp, guidePath, moveHook, verge, vergeMooring } from '../dist/cavern.js'
import { beginSurvey, decodeProfile, discoverMooring, dockSurvey, endSurvey, freshProfile } from '../dist/contract.js'
import { createDiveRun } from '../dist/dive.js'
import { distance, extendRoute } from '../dist/dive-route.js'

const center = (x, y) => ({ x: (x + .5) * verge.tileSize, y: (y + .5) * verge.tileSize })
const point = ({ x, y }) => ({ x, y })
const bell = point(vergeMooring)
const boss = point(verge.creatures.find(target => target.id === 'chain-eater'))

function follow(from, to, passageOpen, seed) {
  const path = guidePath(from, to, passageOpen, seed)
  assert.deepEqual(path.at(-1), to)
  let route = { points: [from], length: 0 }
  for (const waypoint of path) {
    let start = route.points.at(-1)
    while (distance(start, waypoint) > 1e-7) {
      const step = Math.min(1, 6 / distance(start, waypoint))
      const delta = { x: (waypoint.x - start.x) * step, y: (waypoint.y - start.y) * step }
      const end = moveHook(start, delta, 5, passageOpen, seed)
      const extension = extendRoute(route, end, 800, passageOpen, seed)
      assert.ok(!extension.atReach, 'Starter chain reached its limit on seed ' + seed)
      route = extension.route
      assert.ok(distance(waypoint, route.points.at(-1)) < distance(waypoint, start))
      start = route.points.at(-1)
    }
  }
  for (let i = 1; i < route.points.length; i++) {
    assert.ok(clearSegment(route.points[i-1], route.points[i], 5, passageOpen, seed))
  }
  return route
}

test('all 256 authored combinations connect the fixed landmarks within starter chain reach', t => {
  assert.deepEqual(cavernRows(), verge.rows)
  assert.deepEqual(cavernRows(42), verge.rows)
  const maps = new Set(), bossRoutes = new Set()
  let random = 0xffffffff, longest = 0
  for (let trial = 0; trial < 4096; trial++) {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const seed = trial === 0 ? 42 : random
    const rows = cavernRows(seed)
    const map = rows.join('\n')
    if (maps.has(map)) continue
    maps.add(map)

    // Independently flood-fill the rendered open cells to detect stranded rooms.
    const queue = [[8, 1]], seen = new Set(['8,1'])
    for (const [x, y] of queue) {
      for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        const col = x + dx, row = y + dy, key = col + ',' + row
        if (rows[row]?.[col] !== '.' || seen.has(key)) continue
        seen.add(key)
        queue.push([col, row])
      }
    }
    assert.equal(seen.size, [...map].filter(tile => tile === '.').length)
    for (const [y, row] of rows.entries()) {
      for (const [x, tile] of [...row].entries()) {
        assert.equal(canOccupy(center(x, y), 5, false, seed), tile === '.')
      }
    }
    for (const target of [...verge.creatures, emberWisp]) {
      assert.ok(clearance(target, false, seed) >= target.radius)
    }
    const top = center(8, 5), bottom = center(8, 11)
    assert.ok(!clearSegment(top, bottom, 5, false, seed))
    assert.ok(clearSegment(top, bottom, 5, true, seed))
    follow(verge.origin, bell, false, seed)
    const route = follow(bell, boss, false, seed)
    longest = Math.max(longest, route.length)
    bossRoutes.add(JSON.stringify(route.points))
  }
  assert.equal(maps.size, 256)
  assert.ok(bossRoutes.size >= 8)
  t.diagnostic(maps.size + ' layouts; longest measured Bell-to-boss chain ' + (longest / 10).toFixed(1) + ' m')
})

test('saved seed and open seam reproduce a Bell departure at 30 and 60 fps, including after a reshuffle', () => {
  const first = beginSurvey(freshProfile(), 9876)
  const attempt = first.survey.attemptId
  const docked = dockSurvey(discoverMooring(first, attempt), attempt)
  const saved = { ...docked, openPassage: true }
  const reload = profile => decodeProfile(JSON.parse(JSON.stringify(profile)))
  const next = beginSurvey(endSurvey(reload(saved)), 9877, undefined, 'standard', vergeMooring.id)
  assert.notDeepEqual(cavernRows(next.survey.seed), cavernRows(saved.survey.seed))

  const commands = [{ tick: 1, type: 'steer', x: -1, y: 0 }, { tick: 21, type: 'steer', x: 0, y: 1 }]
  for (const profile of [saved, next]) {
    const runs = [profile, reload(profile)].map(p => {
      const { seed, origin, integrity, lantern } = p.survey
      assert.deepEqual(origin, bell)
      assert.ok(p.openMoorings.includes(vergeMooring.id) && p.openPassage)
      return createDiveRun(seed, commands, { reach: 800 }, 2, {
        capturedIds: [], integrity, lantern, layoutSeed: seed, passageOpen: p.openPassage,
        mooring: { open: true, start: vergeMooring.id },
      })
    })
    try {
      let state
      for (let i = 0; i < 65; i++) {
        state = runs[0].advance(1000 / 30)
        runs[1].advance(1000 / 60)
        assert.deepEqual(runs[1].advance(1000 / 60), state)
      }
      assert.equal(state.layoutSeed, profile.survey.seed)
      assert.ok(state.passage.open)
      assert.ok(canOccupy(state.hook, 5, true, state.layoutSeed))
      assert.ok(!canOccupy(state.hook, 5, false, state.layoutSeed), 'hook traversed the saved shortcut')
      assert.deepEqual(runs[0].events(), runs[1].events())
    } finally {
      for (const run of runs) run.dispose()
    }
  }
})
