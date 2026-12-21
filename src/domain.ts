export type Point = { x: number, y: number }
export type CastCommand = { tick: number, type: 'cast', aim: Point }
export type Target = Point & { id: string, radius: number }
export type Snapshot = {
  tick: number
  phase: 'ready' | 'casting' | 'latched' | 'missed'
  hook: Point
  targets: Target[]
  contact: { targetId: string, tick: number } | null
}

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

export function createSimulation(seed: number) {
  let state: Snapshot = { tick: 0, phase: 'ready', hook: { ...origin }, targets: targetsAt(seed, 0), contact: null }
  let direction = { x: 0, y: 0 }
  let remaining = range
  function snapshot(): Snapshot {
    return { ...state, hook: { ...state.hook }, targets: state.targets.map(t => ({ ...t })), contact: state.contact && { ...state.contact } }
  }
  function step(commands: readonly CastCommand[]): Snapshot {
    if (state.phase === 'missed' || state.phase === 'latched') return snapshot()
    const tick = state.tick + 1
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
      const distance = Math.min(speed, remaining)
      const end = { x: start.x + distance * direction.x, y: start.y + distance * direction.y }
      const hit = firstContact(start, end, before, state.targets)
      remaining -= distance
      if (hit) {
        state.hook = { x: start.x + (end.x - start.x) * hit.fraction, y: start.y + (end.y - start.y) * hit.fraction }
        state.contact = { targetId: hit.id, tick }
        state.phase = 'latched'
      } else {
        state.hook = end
        if (remaining === 0 || end.x < 0 || end.x > 360 || end.y < 0 || end.y > 560) state.phase = 'missed'
      }
    }
    return snapshot()
  }
  return { snapshot, step }
}
