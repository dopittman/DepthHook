import { clearSegment } from './cavern.js'
import type { DiveSnapshot } from './dive.js'
import type { Point } from './domain.js'
import { waterCurrent } from './hook-physics.js'

/** Bow each free span independently. The winch, corner pins and hook stay on the recorded route. */
export function underwaterPose(state: DiveSnapshot, reduced: boolean) {
  const points = state.route
  const slackHook = state.phase === 'steering' ? Math.min(1, state.length / 40) : 0
  const rocking = slackHook * 0.065 * Math.sin(state.tick / 21 + state.hook.y / 80)
  const angle = reduced ? 0 : rocking + Math.atan2(state.velocity.x, 230 + Math.abs(state.velocity.y)) * 0.7
  if (reduced || points.length < 2 || state.phase === 'hauled') return { chain: points, angle }
  const chain: Point[] = [points[0]]
  const tautness = state.phase === 'reeling' ? 0.18 : 1 - (state.capture?.tension ?? 0) / 120
  let paidOut = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const span = Math.hypot(dx, dy)
    const count = Math.ceil(span / 20)
    const start = chain.length
    for (let j = 1; j < count; j++) {
      const t = j / count
      const p = { x: a.x + dx * t, y: a.y + dy * t }
      const flow = waterCurrent(p, state.tick, state.layoutSeed)
      const crossFlow = (flow.y * dx - flow.x * dy) / span
      const ripple = Math.sin((paidOut + span * t) / 46 - state.tick / 18)
      const bow = Math.min(span / 12, 8) * Math.sin(Math.PI * t) * tautness *
        (0.25 * ripple + 0.75 * Math.tanh(crossFlow / 15))
      const sample = { x: p.x - dy / span * bow, y: p.y + dx / span * bow }
      if (!clearSegment(chain[chain.length - 1], sample, 1, state.passage?.open, state.layoutSeed, state.chaseItems?.grateOpen)) {
        chain.length = start
        break
      }
      chain.push(sample)
    }
    if (!clearSegment(chain[chain.length - 1], b, 1, state.passage?.open, state.layoutSeed, state.chaseItems?.grateOpen)) chain.length = start
    chain.push(b)
    paidOut += span
  }
  return { chain, angle }
}
