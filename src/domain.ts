export type Point = { x: number, y: number }
export type CastCommand = { tick: number, type: 'cast', aim: Point }
export type GameCommand = CastCommand | { tick: number, type: 'reel-start' | 'reel-stop' }
export type SimulationEvent =
  | { type: 'latched' | 'reel-started' | 'reel-stopped', tick: number, targetId: string }
  | { type: 'missed', tick: number }
export type Target = Point & { id: string, radius: number }
export type Snapshot = {
  tick: number
  phase: 'ready' | 'casting' | 'latched' | 'reeling' | 'missed'
  hook: Point
  targets: Target[]
  capture: { distance: number, resistance: number, tension: number } | null
  contact: { targetId: string, tick: number } | null
}

export const ticksPerSecond = 30
// Starter Wisp tuning from GDD §4.4. The shallow Wisp begins 25 units below the winch.
const worldPerUnit = 270 / 25
const reelSpeed = 4
const hookPower = 12
const tensionLoad = 14
const reliefRate = 24

const origin = { x: 180, y: 30 }
const speed = 22 // world units per 30 Hz tick
const range = 500

function targetsAt(seed: number, tick: number): Target[] {
  function wisp(id: string, y: number, offset: number): Target {
    const phase = ((seed >>> 0) + tick + offset) % 120
    const drift = (Math.abs(phase - 60) - 30) / 3
    return { id, x: origin.x + drift, y, radius: 16 }
  }
  return [wisp('wisp-deep', 390, 60), wisp('wisp-shallow', 300, 0)]
}

// Sweep the hook in each moving circle's reference frame over one tick.
export function firstContact(start: Point, end: Point, before: readonly Target[], after: readonly Target[]) {
  let hit: { id: string, fraction: number } | null = null
  for (const target of after) {
    const previous = before.find(candidate => candidate.id === target.id)
    if (!previous) continue
    const x = start.x - previous.x
    const y = start.y - previous.y
    const dx = end.x - target.x - x
    const dy = end.y - target.y - y
    const a = dx * dx + dy * dy
    const b = x * dx + y * dy
    const c = x * x + y * y - target.radius * target.radius
    const discriminant = b * b - a * c
    if (c > 0 && (a === 0 || discriminant < 0)) continue
    const fraction = c <= 0 ? 0 : (-b - Math.sqrt(discriminant)) / a
    if (fraction < 0 || fraction > 1) continue
    if (!hit || fraction < hit.fraction || (fraction === hit.fraction && target.id < hit.id)) {
      hit = { id: target.id, fraction }
    }
  }
  return hit
}

export function createSimulation(seed: number, emit: (event: SimulationEvent) => void = () => {}) {
  let state: Snapshot = { tick: 0, phase: 'ready', hook: { ...origin }, targets: targetsAt(seed, 0), contact: null, capture: null }
  let direction = { x: 0, y: 0 }
  let remaining = range
  // Store capture quantities in thirtieths so the fixed-step rates reach exact bounds.
  let distance = 0
  let resistance = 0
  let tension = 0
  let hookOffsetY = 0
  function updateCapture() {
    state.capture = { distance: distance / ticksPerSecond, resistance: resistance / ticksPerSecond, tension: tension / ticksPerSecond }
  }
  function snapshot(): Snapshot {
    return {
      ...state,
      hook: { ...state.hook },
      targets: state.targets.map(t => ({ ...t })),
      contact: state.contact && { ...state.contact },
      capture: state.capture && { ...state.capture },
    }
  }
  function step(commands: readonly GameCommand[], advanceIdle = false): Snapshot {
    if (state.phase === 'missed') return snapshot()
    const tick = state.tick + 1
    if (state.contact) {
      if (state.phase === 'latched' && tension === 0 && !advanceIdle &&
          !commands.some(command => command.tick === tick && command.type === 'reel-start')) return snapshot()
      state.tick = tick
      const { targetId } = state.contact
      for (const command of commands) {
        if (command.tick !== tick) continue
        if (command.type === 'reel-start' && state.phase === 'latched') {
          state.phase = 'reeling'
          emit({ type: 'reel-started', tick, targetId })
        } else if (command.type === 'reel-stop' && state.phase === 'reeling') {
          state.phase = 'latched'
          emit({ type: 'reel-stopped', tick, targetId })
        }
      }
      if (state.phase === 'reeling') {
        distance = Math.max(0, distance - reelSpeed)
        const target = state.targets.find(candidate => candidate.id === targetId)!
        target.y = origin.y + distance * worldPerUnit / ticksPerSecond
        state.hook.y = target.y + hookOffsetY
        resistance = Math.max(0, resistance - hookPower)
        tension = Math.min(100 * ticksPerSecond, tension + tensionLoad)
      } else {
        tension = Math.max(0, tension - reliefRate)
      }
      updateCapture()
      return snapshot()
    }
    const before = state.targets
    state = { ...state, tick, targets: targetsAt(seed, tick) }
    if (state.phase === 'ready') {
      for (const command of commands) {
        if (command.tick !== tick || command.type !== 'cast') continue
        const dx = command.aim.x - origin.x
        const dy = command.aim.y - origin.y
        const length = Math.hypot(dx, dy)
        if (!Number.isFinite(length) || length === 0) continue
        direction = { x: dx / length, y: dy / length }
        state.phase = 'casting'
        break
      }
    }
    if (state.phase === 'casting') {
      const start = state.hook
      const travel = Math.min(speed, remaining)
      const end = { x: start.x + travel * direction.x, y: start.y + travel * direction.y }
      const hit = firstContact(start, end, before, state.targets)
      remaining -= travel
      if (hit) {
        state.hook = { x: start.x + (end.x - start.x) * hit.fraction, y: start.y + (end.y - start.y) * hit.fraction }
        state.contact = { targetId: hit.id, tick }
        state.phase = 'latched'
        const target = state.targets.find(candidate => candidate.id === hit.id)!
        hookOffsetY = state.hook.y - target.y
        distance = Math.round((target.y - origin.y) * ticksPerSecond / worldPerUnit)
        resistance = 100 * ticksPerSecond
        updateCapture()
        emit({ type: 'latched', ...state.contact })
      } else {
        state.hook = end
        if (remaining === 0 || end.x < 0 || end.x > 360 || end.y < 0 || end.y > 560) {
          state.phase = 'missed'
          emit({ type: 'missed', tick })
        }
      }
    }
    return snapshot()
  }
  return { snapshot, step }
}
