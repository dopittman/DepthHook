import { clearSegment } from './cavern.js'
import type { Point } from './domain.js'

export const hookRadius = 5
export const maxRoutePoints = 96
export type ChainRoute = { points: Point[], length: number }

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)
export function between(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
export function routeLength(points: readonly Point[]) {
  let length = 0
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1], points[i])
  return length
}

type Visible = (a: Point, b: Point) => boolean
function tightened(points: readonly Point[], end: Point, visible: Visible): ChainRoute {
  // Remove a bend only when the adjacent upstream segment can see the new
  // endpoint. This unwinds a retraced corner without shortcutting an island.
  let count = points.length
  while (count >= 2 && visible(points[count - 2], end)) count--
  const result = points.slice(0, count)
  if (distance(result[count - 1], end) > 0) result.push(end)
  return { points: result, length: routeLength(result) }
}

export function extendRoute(route: ChainRoute, destination: Point, reach: number, passageOpen = false, layoutSeed?: number, grateOpen = false) {
  return extendRouteIn(route, destination, reach, (a, b) => clearSegment(a, b, hookRadius, passageOpen, layoutSeed, grateOpen))
}

export function extendRouteIn(route: ChainRoute, destination: Point, reach: number, visible: Visible) {
  const start = route.points.at(-1)!
  if (distance(start, destination) === 0 || !visible(start, destination)) {
    return { route, atReach: false }
  }
  const candidate = tightened(route.points, destination, visible)
  if (candidate.points.length > maxRoutePoints) return { route, atReach: false }
  if (candidate.length <= reach) return { route: candidate, atReach: false }

  // Pay out only as far as the chain allows, along the actual movement sweep.
  // Recalculate the bends at every probe because a corner can unwrap mid-tick.
  let lo = 0, hi = 1, valid = route
  for (let i = 0; i < 20; i++) {
    const t = (lo + hi) / 2
    const probe = tightened(route.points, between(start, destination, t), visible)
    if (probe.length <= reach && probe.points.length <= maxRoutePoints) {
      valid = probe
      lo = t
    } else hi = t
  }
  return { route: valid, atReach: true }
}

export function retractRoute(route: ChainRoute, travel: number): ChainRoute {
  if (travel <= 0) return route
  if (travel >= route.length) return { points: route.points.slice(0, 1), length: 0 }
  const points = route.points.slice()
  while (travel > 0 && points.length > 1) {
    const end = points.at(-1)!, previous = points.at(-2)!
    const segment = distance(previous, end)
    if (travel < segment) {
      points[points.length - 1] = between(end, previous, travel / segment)
      break
    }
    travel -= segment
    points.pop()
  }
  return { points, length: routeLength(points) }
}
