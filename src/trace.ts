import type { EncounterTuning, GameCommand } from './domain.js'
import { createRun, ticksPerSecond } from './run.js'

/** Reconstruct the current attempt on demand, including ticks skipped by a slow render frame. */
export function captureTrace(seed: number, commands: readonly GameCommand[], encounter: EncounterTuning, endTick: number) {
  const replay = createRun(seed, commands, encounter)
  const ticks = []
  while (replay.isActive() && replay.snapshot().tick < endTick) {
    const { phase, tick, capture, contact, threat } = replay.advance(1000 / ticksPerSecond)
    ticks.push({ tick, phase, contact, threat, capture })
  }
  return { version: 1, ticksPerSecond, seed, encounter, commands, events: replay.events(), ticks }
}

export function downloadTrace(seed: number, commands: readonly GameCommand[], encounter: EncounterTuning, endTick: number) {
  const trace = captureTrace(seed, commands, encounter, endTick)
  const url = URL.createObjectURL(new Blob([JSON.stringify(trace)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `gravehook-${encounter.species ?? 'wisp'}-${seed}-tick-${endTick}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
