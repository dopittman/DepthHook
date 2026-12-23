export type Point = { x: number, y: number }
export type CastCommand = { tick: number, type: 'cast', aim: Point }
export type GameCommand = CastCommand | { tick: number, type: 'reel-start' | 'reel-stop' | 'abort' }
export type SimulationEvent =
  | { type: 'latched' | 'reel-started' | 'reel-stopped' | 'stressed' | 'hauled' | 'broken' | 'escaped' | 'deflected', tick: number, targetId: string }
  | { type: 'aborted', tick: number, targetId?: string }
  | { type: 'missed', tick: number }
export type Target = Point & { id: string, radius: number, mass: number, armor: number }
export type Species = 'wisp' | 'gutfin' | 'shardback' | 'chain-eater'
export type Threat = { label: string, stage: 'warning' | 'active', bossPhase: 1 | 2 }
export type Snapshot = {
  threat: Threat | null
  tick: number
  phase: 'ready' | 'casting' | 'latched' | 'reeling' | 'missed' | 'deflected' | 'escaped' | 'aborted' | 'broken' | 'hauled'
  hook: Point
  targets: Target[]
  capture: { distance: number, resistance: number, tension: number, integrity: number } | null
  contact: { targetId: string, tick: number } | null
}

export const ticksPerSecond = 30
// Starter Wisp tuning from GDD §4.4. The shallow Wisp begins 25 units below the winch.
const worldPerUnit = 270 / 25
export const starterTuning = {
  reach: 500, penetration: 1, armor: 1, mass: 1, resistance: 100,
  reelSpeed: 4, hookPower: 12, tensionLoad: 14, reliefRate: 24,
  safeTension: 75, wearCoefficient: 0.5, escapeSpeed: 0,
} as const
type NumericTuning = Partial<Record<keyof typeof starterTuning, number>>
export type EncounterTuning = NumericTuning & { species?: Species }

const speciesTuning: Record<Species, NumericTuning> = {
  wisp: {},
  gutfin: { mass: 1.5, resistance: 90 },
  shardback: { mass: 1.5, armor: 2, resistance: 85 },
  'chain-eater': { mass: 1.25, resistance: 110 },
}

// Timings are in 30 Hz simulation ticks. Both boss phases retain the full warning window.
const attacks = {
  gutfin: { rest: 64, woundedRest: 64, warning: 32, duration: 15, warningLabel: 'Fins flaring · Release', activeLabel: 'Thrashing' },
  'chain-eater': { rest: 60, woundedRest: 24, warning: 36, duration: 12, warningLabel: 'Bite incoming · Release', activeLabel: 'Biting the chain' },
}

const origin = { x: 180, y: 30 }
const speed = 22 // world units per 30 Hz tick

function targetsAt(seed: number, tick: number, species: Species, mass: number, armor: number): Target[] {
  function prey(id: string, y: number, offset: number): Target {
    const phase = ((seed >>> 0) + tick + offset) % 120
    const drift = (Math.abs(phase - 60) - 30) / 3
    return { id, x: origin.x + drift, y, radius: 16, mass, armor }
  }
  return [prey(species + '-deep', 390, 60), prey(species + '-shallow', 300, 0)]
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

export function isTerminal(phase: Snapshot['phase']) {
  return phase !== 'ready' && phase !== 'casting' && phase !== 'latched' && phase !== 'reeling'
}

export function createSimulation(seed: number, emit: (event: SimulationEvent) => void = () => {}, encounter: EncounterTuning = {}) {
  if (!encounter || typeof encounter !== 'object' || Array.isArray(encounter)) throw new RangeError('Invalid encounter tuning')
  const { species = 'wisp', ...overrides } = encounter
  if (!Object.hasOwn(speciesTuning, species)) throw new RangeError('Unknown encounter species')
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(starterTuning, key) || !Number.isFinite(value) || value < 0 ||
        ((key === 'mass' || key === 'reach' || key === 'reliefRate') && value === 0) ||
        (key === 'safeTension' && value > 100)) {
      throw new RangeError(`Invalid encounter tuning: ${key}`)
    }
  }
  const tuning = { ...starterTuning, ...speciesTuning[species], ...overrides }
  const attack = species === 'gutfin' || species === 'chain-eater' ? attacks[species] : null
  const autonomous = species !== 'wisp' || tuning.escapeSpeed > 0
  let attackStart = 0
  let bossPhase: 1 | 2 = 1
  const pullFactor = Math.max(0.4, Math.min(2.5, 1 / tuning.mass))
  function ready(tick: number): Snapshot {
    return {
      tick, phase: 'ready', hook: { ...origin }, targets: targetsAt(seed, tick, species, tuning.mass, tuning.armor),
      contact: null, capture: null, threat: null,
    }
  }
  let state = ready(0)
  let direction = { x: 0, y: 0 }
  let remaining = tuning.reach
  // Store starter capture quantities in thirtieths so whole-number rates reach exact bounds.
  let distance = 0
  let resistance = 0
  let tension = 0
  let integrity = 100
  let hookOffsetY = 0
  function updateCapture() {
    state.capture = {
      distance: distance / ticksPerSecond, resistance: resistance / ticksPerSecond,
      tension: tension / ticksPerSecond, integrity,
    }
  }
  function snapshot(): Snapshot {
    return {
      ...state,
      hook: { ...state.hook },
      targets: state.targets.map(t => ({ ...t })),
      contact: state.contact && { ...state.contact },
      capture: state.capture && { ...state.capture },
      threat: state.threat && { ...state.threat },
    }
  }
  function finish(phase: 'hauled' | 'broken' | 'escaped' | 'deflected', targetId: string) {
    state.phase = phase
    state.threat = null
    emit({ type: phase, tick: state.tick, targetId })
  }
  function abort() {
    state.phase = 'aborted'
    state.threat = null
    emit(state.contact ? { type: 'aborted', tick: state.tick, targetId: state.contact.targetId }
      : { type: 'aborted', tick: state.tick })
  }
  function updateThreat() {
    if (!attack) return
    if (species === 'chain-eater' && bossPhase === 1 && resistance <= tuning.resistance * ticksPerSecond / 2) {
      bossPhase = 2
      if (state.tick < attackStart - attack.warning) {
        attackStart = Math.max(state.tick + attack.warning, attackStart - (attack.rest - attack.woundedRest))
      }
    }
    if (state.tick >= attackStart + attack.duration) {
      const rest = bossPhase === 2 ? attack.woundedRest : attack.rest
      attackStart = state.tick + rest + attack.warning
    }
    if (state.tick >= attackStart) {
      state.threat = { label: attack.activeLabel, stage: 'active', bossPhase }
    } else if (state.tick >= attackStart - attack.warning) {
      state.threat = { label: attack.warningLabel, stage: 'warning', bossPhase }
    } else {
      state.threat = null
    }
  }
  function stepCapture(commands: readonly GameCommand[], targetId: string) {
    for (const command of commands) {
      if (command.tick !== state.tick) continue
      if (command.type === 'abort') {
        abort()
        return
      }
      if (command.type === 'reel-start' && state.phase === 'latched') {
        state.phase = 'reeling'
        emit({ type: 'reel-started', tick: state.tick, targetId })
      } else if (command.type === 'reel-stop' && state.phase === 'reeling') {
        state.phase = 'latched'
        emit({ type: 'reel-stopped', tick: state.tick, targetId })
      }
    }
    const reeling = state.phase === 'reeling'
    if (reeling) {
      distance = Math.max(0, distance - tuning.reelSpeed * pullFactor)
      resistance = Math.max(0, resistance - tuning.hookPower * pullFactor)
    }
    updateThreat()
    const attacking = state.threat?.stage === 'active'
    const previousTension = tension
    if (reeling) {
      // A held line transmits a Gutfin's thrash or takes wear from a Chain-Eater's bite.
      const load = tuning.tensionLoad * tuning.mass * (attacking && species === 'gutfin' ? 6 : 1)
      tension = Math.min(100 * ticksPerSecond, tension + load)
      if (attacking && species === 'chain-eater') integrity = Math.max(0, integrity - 2.5)
    } else {
      distance += tuning.escapeSpeed
      tension = Math.max(0, tension - tuning.reliefRate)
    }
    const target = state.targets.find(candidate => candidate.id === targetId)!
    target.y = origin.y + distance * worldPerUnit / ticksPerSecond
    state.hook.y = target.y + hookOffsetY
    const overload = Math.max(0, tension / ticksPerSecond - tuning.safeTension)
    integrity = Math.max(0, integrity - overload * tuning.wearCoefficient / ticksPerSecond)
    updateCapture()
    if (previousTension < 90 * ticksPerSecond && tension >= 90 * ticksPerSecond) {
      emit({ type: 'stressed', tick: state.tick, targetId })
    }
    // Input/abort, movement and resistance, strain/wear, then arbitration.
    // Depleted integrity on the finishing tick breaks the chain before a haul can be committed.
    if (integrity === 0) finish('broken', targetId)
    else if (state.phase === 'latched' && tuning.escapeSpeed > 0 &&
             Math.hypot(state.hook.x - origin.x, state.hook.y - origin.y) > tuning.reach) finish('escaped', targetId)
    else if (distance === 0 && resistance === 0) finish('hauled', targetId)
  }
  function step(commands: readonly GameCommand[], advanceIdle = false): Snapshot {
    const tick = state.tick + 1
    if (isTerminal(state.phase)) {
      if (commands.some(command => command.tick === tick && command.type === 'cast' &&
          Number.isFinite(Math.hypot(command.aim.x - origin.x, command.aim.y - origin.y)) &&
          (command.aim.x !== origin.x || command.aim.y !== origin.y))) {
        state = ready(state.tick)
        remaining = tuning.reach
      } else {
        if (advanceIdle) state.tick = tick
        return snapshot()
      }
    }
    if (state.contact) {
      if (state.phase === 'latched' && tension === 0 && !autonomous && !advanceIdle &&
          !commands.some(command => command.tick === tick && (command.type === 'reel-start' || command.type === 'abort'))) {
        return snapshot()
      }
      state.tick = tick
      stepCapture(commands, state.contact.targetId)
      return snapshot()
    }
    const before = state.targets
    state = { ...state, tick, targets: targetsAt(seed, tick, species, tuning.mass, tuning.armor) }
    for (const command of commands) {
      if (command.tick !== tick) continue
      if (command.type === 'abort' && state.phase === 'casting') {
        abort()
        return snapshot()
      }
      if (state.phase !== 'ready' || command.type !== 'cast') continue
      const dx = command.aim.x - origin.x
      const dy = command.aim.y - origin.y
      const length = Math.hypot(dx, dy)
      if (!Number.isFinite(length) || length === 0) continue
      direction = { x: dx / length, y: dy / length }
      state.phase = 'casting'
    }
    if (state.phase === 'casting') {
      const start = state.hook
      const travel = Math.min(speed, remaining)
      const end = { x: start.x + travel * direction.x, y: start.y + travel * direction.y }
      const hit = firstContact(start, end, before, state.targets)
      remaining -= travel
      if (hit) {
        state.hook = { x: start.x + (end.x - start.x) * hit.fraction, y: start.y + (end.y - start.y) * hit.fraction }
        const target = state.targets.find(candidate => candidate.id === hit.id)!
        if (tuning.penetration < target.armor) {
          finish('deflected', hit.id)
        } else {
          state.contact = { targetId: hit.id, tick }
          state.phase = 'latched'
          bossPhase = 1
          if (attack) attackStart = tick + attack.rest + attack.warning
          hookOffsetY = state.hook.y - target.y
          distance = Math.round((target.y - origin.y) * ticksPerSecond / worldPerUnit)
          resistance = tuning.resistance * ticksPerSecond
          tension = 0
          integrity = 100
          updateCapture()
          emit({ type: 'latched', ...state.contact })
        }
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
  return { snapshot, step, autonomous }
}
