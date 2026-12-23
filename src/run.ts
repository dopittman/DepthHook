import { createSimulation, type CastCommand } from './domain.js'

export type RunEvent =
  | { type: 'latched', tick: number, targetId: string }
  | { type: 'missed', tick: number }

export const ticksPerSecond = 30

/** Consume wall time in fixed-size steps. The simulation owns all contact decisions. */
export function createRun(seed: number, commands: readonly CastCommand[]) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('Replay seed must be an unsigned 32-bit integer')
  }
  const byTick = new Map<number, CastCommand[]>()
  for (const command of commands) {
    const { tick, type, aim } = command
    if (type !== 'cast' || !Number.isSafeInteger(tick) || tick < 1 ||
        !Number.isFinite(aim.x) || aim.x < 0 || aim.x > 360 ||
        !Number.isFinite(aim.y) || aim.y < 0 || aim.y > 560) {
      throw new RangeError('Invalid tick-stamped world cast')
    }
    const batch = byTick.get(tick) ?? []
    batch.push({ tick, type, aim: { ...aim } })
    byTick.set(tick, batch)
  }

  const simulation = createSimulation(seed)
  const events: RunEvent[] = []
  let accumulated = 0
  function advance(elapsedMs: number) {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
      throw new RangeError('Frame duration must be finite and nonnegative')
    }
    accumulated += elapsedMs * ticksPerSecond
    let state = simulation.snapshot()
    while (accumulated >= 1000 && (state.phase === 'ready' || state.phase === 'casting')) {
      state = simulation.step(byTick.get(state.tick + 1) ?? [])
      if (state.contact) events.push({ type: 'latched', ...state.contact })
      else if (state.phase === 'missed') events.push({ type: 'missed', tick: state.tick })
      accumulated -= 1000
    }
    return state
  }
  return { snapshot: simulation.snapshot, advance, events: () => events.map(event => ({ ...event })) }
}
