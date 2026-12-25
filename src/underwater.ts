import { clearSegment } from './cavern.js'
import type { DiveSnapshot } from './dive.js'
import type { Point } from './domain.js'
import { waterCurrent } from './hook-physics.js'
import { createSubmergedChain, hookFits, type SubmergedChainFrame, type SubmergedChainPose } from './submerged-chain.js'

/** Advance material motion once per simulation tick, then sample it for display. */
export function createChainPresentation() {
  const solver = createSubmergedChain()
  let previous: SubmergedChainPose | undefined, current: SubmergedChainPose
  let tick = -1, reduced = false
  let clear: SubmergedChainFrame['clear']
  function advance(input: SubmergedChainFrame) {
    const reducedMotion = Boolean(input.reducedMotion)
    if (input.tick === tick && reduced === reducedMotion && current) return current
    previous = tick + 1 === input.tick && reduced === reducedMotion ? current : undefined
    if (input.tick <= tick || reduced !== reducedMotion) solver.reset()
    tick = input.tick
    reduced = reducedMotion
    clear = input.clear
    current = solver.update(input)
    return current
  }
  function frame(hook: Point, alpha: number): SubmergedChainPose {
    if (!previous || reduced || alpha >= 1 || current.chain.length < 2) return current
    // A mooring change installs a new anchor immediately. Never blend the old
    // winch into a new one during the crossing.
    const old = previous.chain, first = current.chain[0]
    if (old[0]?.x !== first.x || old[0].y !== first.y) return current
    const chain = old.length === current.chain.length ? current.chain.map((p,i) => ({
      x: old[i].x + (p.x-old[i].x)*alpha, y: old[i].y + (p.y-old[i].y)*alpha
    })) : current.chain.slice()
    chain[chain.length-1] = hook
    const inWater = clear
    if (inWater && chain.some((p,i) => i && !inWater(chain[i-1],p))) return current
    const delta = current.angle - previous.angle
    const angle = previous.angle + Math.atan2(Math.sin(delta),Math.cos(delta))*alpha
    if (inWater && !hookFits(hook,angle,inWater)) return current
    return {chain,angle}
  }
  return {advance,frame}
}

export function createDiveChain() {
  const presentation = createChainPresentation()
  function advance(state: DiveSnapshot, reducedMotion: boolean) {
    return presentation.advance({ tick: state.tick, route: state.route, reducedMotion,
      pulling: state.phase === 'reeling', tension: state.capture?.tension,
      clear: (a,b) => clearSegment(a,b,2.6,state.passage?.open,state.layoutSeed,state.chaseItems?.grateOpen),
      current: (p,t) => waterCurrent(p,t,state.layoutSeed) })
  }
  return { advance, frame: presentation.frame }
}
