import type { CastCommand } from './domain.js'
import { createRun, type RunEvent } from './run.js'

export type ReplayFixture = {
  id: string
  contentVersion: number
  seed: number
  commands: CastCommand[]
  expectedEvents: RunEvent[]
}

export const expectedContact = { targetId: 'wisp-shallow', tick: 12 }

export const fixture: ReplayFixture = {
  id: 'verge-first-cast',
  contentVersion: 1,
  seed: 42,
  commands: [{ tick: 1, type: 'cast', aim: { x: 180, y: 500 } }],
  expectedEvents: [{ type: 'latched', ...expectedContact }],
}

export const fixtures: ReplayFixture[] = [
  fixture,
  {
    id: 'verge-range-miss',
    contentVersion: 1,
    seed: 42,
    commands: [{ tick: 1, type: 'cast', aim: { x: 310, y: 510 } }],
    expectedEvents: [{ type: 'missed', tick: 23 }],
  },
]

function hasId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

/** Check authored content at build time using the same command rules as playback. */
export function validateFixtures(entries: readonly ReplayFixture[]): void {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('Expected a nonempty fixture registry')
  const ids = new Set<string>()
  for (const entry of entries) {
    if (!entry || !hasId(entry.id)) throw new Error('Missing fixture ID')
    if (ids.has(entry.id)) throw new Error(`Duplicate fixture ID: ${entry.id}`)
    ids.add(entry.id)
    if (!Number.isSafeInteger(entry.contentVersion) || entry.contentVersion < 1) {
      throw new Error(`Invalid content version for ${entry.id}`)
    }
    if (!Array.isArray(entry.commands) || entry.commands.length === 0) {
      throw new Error(`Missing cast commands for ${entry.id}`)
    }
    try {
      createRun(entry.seed, entry.commands)
    } catch (cause) {
      throw new Error(`Invalid replay input for ${entry.id}`, { cause })
    }
    if (!Array.isArray(entry.expectedEvents) || entry.expectedEvents.length !== 1) {
      throw new Error(`Expected one terminal event for ${entry.id}`)
    }
    const [event] = entry.expectedEvents
    if (!event || !Number.isSafeInteger(event.tick) || event.tick < 1 ||
        (event.type !== 'latched' && event.type !== 'missed') ||
        (event.type === 'latched' && !hasId(event.targetId)) ||
        (event.type === 'missed' && 'targetId' in event)) {
      throw new Error(`Invalid terminal event for ${entry.id}`)
    }
  }
}
