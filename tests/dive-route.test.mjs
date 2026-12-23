import assert from 'node:assert/strict'
import test from 'node:test'
import { clearSegment, guidePath, moveHook, verge } from '../dist/cavern.js'
import { distance, extendRoute, maxRoutePoints, retractRoute, routeLength } from '../dist/dive-route.js'

const origin = () => ({ points: [{ ...verge.origin }], length: 0 })
function inspect(route, reach) {
  assert.deepEqual(route.points[0], verge.origin)
  assert.equal(route.length, routeLength(route.points))
  assert.ok(route.length <= reach)
  assert.ok(route.points.length <= maxRoutePoints)
  for (let i = 1; i < route.points.length; i++) assert.ok(clearSegment(route.points[i - 1], route.points[i], 5))
}

test('randomized routes around both forks never cut rock, exceed reach or retain unbounded history', t => {
  let seed = 42
  function pick(max) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor(seed / 2 ** 32 * max) }
  const rooms = verge.rows.flatMap((row, y) => [...row].flatMap((c, x) => c === '.' ?
    [{ x: (x + 0.5) * verge.tileSize, y: (y + 0.5) * verge.tileSize }] : []))
  let limits = 0, bends = 0, samples = 0
  for (let trial = 0; trial < 36; trial++) {
    let route = origin()
    const reach = 240 + pick(1500)
    for (let leg = 0; leg < 12; leg++) {
      const destination = rooms[pick(rooms.length)]
      const path = guidePath(route.points.at(-1), destination)
      for (const waypoint of path) {
        let limited = false
        for (let steps = 0; steps < 256; steps++) {
          const start = route.points.at(-1), remaining = distance(start, waypoint)
          if (remaining < 1e-7) break
          const scale = Math.min(1, 6.5 / remaining)
          const end = moveHook(start, { x: (waypoint.x - start.x) * scale, y: (waypoint.y - start.y) * scale })
          const ext = extendRoute(route, end, reach)
          route = ext.route
          inspect(route, reach)
          samples++
          bends = Math.max(bends, route.points.length)
          if (ext.atReach) { limited = true; limits++; break }
          if (distance(start, route.points.at(-1)) < 1e-7) break
        }
        if (limited) break
      }
      // Unwind a variable distance, including through multiple bends at once.
      route = retractRoute(route, pick(200))
      inspect(route, reach)
    }
    const home = retractRoute(route, reach)
    assert.deepEqual(home, origin())
  }
  t.diagnostic(samples + " swept moves; longest chain stored " + bends + " of " + maxRoutePoints + " points")
  assert.ok(samples > 10000)
  assert.ok(limits > 0)
  assert.ok(bends >= 4)
})

test('straightening against an island preserves the final bend and winding back consumes the route', () => {
  let route = origin()
  const path = guidePath(verge.origin, verge.creatures.find(t => t.id === 'chain-eater'))
  for (const p of path) route = extendRoute(route, p, 1500).route
  assert.ok(route.points.length >= 3)
  assert.ok(!clearSegment(route.points.at(-1), verge.origin))
  const blocked = extendRoute(route, verge.origin, 1500)
  assert.deepEqual(blocked.route, route)
  while (route.points.length > 1) {
    const length = route.length
    route = retractRoute(route, 0.53)
    inspect(route, 1500)
    assert.ok(route.length < length)
  }
  assert.deepEqual(route, origin())
})
