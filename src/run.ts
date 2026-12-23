import { createSimulation, isTerminal, ticksPerSecond, type EncounterTuning, type GameCommand, type SimulationEvent, type Snapshot } from './domain.js'

export { ticksPerSecond }
export type RunEvent = SimulationEvent

/** Consume wall time in fixed-size steps. The simulation owns all capture decisions. */
export function createRun(seed: number, commands: readonly GameCommand[], encounter?: EncounterTuning) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('Replay seed must be an unsigned 32-bit integer')
  }
  const byTick = new Map<number, GameCommand[]>()
  const events: RunEvent[] = []
  const simulation = createSimulation(seed, event => events.push(event), encounter)
  let tick = 0
  let accumulated = 0
  let previous = simulation.snapshot()

  function enqueue(command: GameCommand) {
    if (!command || !Number.isSafeInteger(command.tick) || command.tick <= tick) {
      throw new RangeError('Command tick must be a future positive integer')
    }
    let copy: GameCommand
    if (command.type === 'cast') {
      const { aim } = command
      if (!aim || !Number.isFinite(aim.x) || aim.x < 0 || aim.x > 360 ||
          !Number.isFinite(aim.y) || aim.y < 0 || aim.y > 560) {
        throw new RangeError('Invalid tick-stamped world cast')
      }
      copy = { tick: command.tick, type: 'cast', aim: { ...aim } }
    } else if (command.type === 'reel-start' || command.type === 'reel-stop' || command.type === 'abort') {
      copy = { tick: command.tick, type: command.type }
    } else {
      throw new RangeError('Unknown command type')
    }
    const batch = byTick.get(command.tick) ?? []
    batch.push(copy)
    byTick.set(command.tick, batch)
  }
  for (const command of commands) enqueue(command)

  function active(state: Snapshot) {
    if (isTerminal(state.phase)) {
      for (const batch of byTick.values()) {
        if (batch.some(command => command.type === 'cast')) return true
      }
      return false
    }
    return state.phase !== 'latched' || simulation.autonomous || byTick.size > 0 || (state.capture?.tension ?? 0) > 0
  }
  function advance(elapsedMs: number) {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
      throw new RangeError('Frame duration must be finite and nonnegative')
    }
    accumulated += elapsedMs * ticksPerSecond
    let state = simulation.snapshot()
    while (accumulated >= 1000 && active(state)) {
      previous = state
      const next = tick + 1
      state = simulation.step(byTick.get(next) ?? [], byTick.size > 0)
      byTick.delete(next)
      tick = state.tick
      accumulated -= 1000
    }
    if (!active(state)) accumulated = 0
    return state
  }
  return {
    snapshot: simulation.snapshot, advance, enqueue,
    renderFrame: () => ({ previous, fraction: accumulated / 1000 }),
    isActive: () => active(simulation.snapshot()),
    events: () => events.map(event => ({ ...event })),
  }
}
