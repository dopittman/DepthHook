import type { EncounterTuning, GameCommand } from './domain.js'
import { createRun, type RunEvent } from './run.js'

export type ReplayFixture = {
  id: string
  contentVersion: number
  seed: number
  encounter?: EncounterTuning
  commands: GameCommand[]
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

export const reelFixture: ReplayFixture = {
  id: 'verge-first-reel',
  contentVersion: 1,
  seed: fixture.seed,
  commands: [
    ...fixture.commands,
    { tick: 15, type: 'reel-start' },
    { tick: 45, type: 'reel-stop' },
  ],
  expectedEvents: [
    { type: 'latched', ...expectedContact },
    { type: 'reel-started', tick: 15, targetId: expectedContact.targetId },
    { type: 'reel-stopped', tick: 45, targetId: expectedContact.targetId },
  ],
}

const wisp = expectedContact.targetId
const latch: RunEvent = { type: 'latched', tick: 12, targetId: wisp }
const pull: GameCommand = { type: 'reel-start', tick: 13 }
const pulling: RunEvent = { type: 'reel-started', tick: 13, targetId: wisp }
function recording(id: string, commands: GameCommand[], expectedEvents: RunEvent[], encounter?: EncounterTuning): ReplayFixture {
  return { id, contentVersion: 1, seed: 42, commands, expectedEvents, encounter }
}

export const fixtures: ReplayFixture[] = [
  recording('verge-surface-resistance', [...fixture.commands, pull, { type: 'reel-stop', tick: 202 }],
    [latch, pulling, { type: 'reel-stopped', tick: 202, targetId: wisp }]),
  recording('verge-break-at-finish', [...fixture.commands, pull], [latch, pulling,
    { type: 'broken', tick: 13, targetId: wisp }],
    { reelSpeed: 750, hookPower: 3000, tensionLoad: 300, safeTension: 0, wearCoefficient: 300 }),
  recording('verge-escape', fixture.commands, [latch, { type: 'escaped', tick: 35, targetId: wisp }],
    { escapeSpeed: 30 }),
  recording('verge-grazing-hit', [{ type: 'cast', tick: 1, aim: { x: 138, y: 500 } }],
    [{ type: 'latched', tick: 13, targetId: wisp }]),
  recording('verge-short-cast', fixture.commands, [{ type: 'missed', tick: 5 }], { reach: 100 }),
  recording('verge-deflection', fixture.commands, [{ type: 'deflected', tick: 12, targetId: wisp }], { armor: 2 }),
  recording('verge-abort', [...fixture.commands, { type: 'abort', tick: 13 }],
    [latch, { type: 'aborted', tick: 13, targetId: wisp }]),
  recording('verge-haul', [...fixture.commands, pull], [latch, pulling,
    { type: 'stressed', tick: 205, targetId: wisp }, { type: 'hauled', tick: 262, targetId: wisp }]),
  reelFixture,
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
      createRun(entry.seed, entry.commands, entry.encounter)
    } catch (cause) {
      throw new Error(`Invalid replay input for ${entry.id}`, { cause })
    }
    if (!Array.isArray(entry.expectedEvents) || !entry.expectedEvents.length) {
      throw new Error(`Missing expected events for ${entry.id}`)
    }
    let lastTick = 0
    for (const event of entry.expectedEvents) {
      if (!event || !Number.isSafeInteger(event.tick) || event.tick < 1 || event.tick < lastTick ||
          !['latched', 'missed', 'reel-started', 'reel-stopped', 'stressed', 'hauled', 'broken', 'escaped', 'aborted', 'deflected'].includes(event.type) ||
          (event.type === 'missed' ? 'targetId' in event :
            event.type === 'aborted' && event.targetId === undefined ? false : !hasId(event.targetId))) {
        throw new Error(`Invalid expected event for ${entry.id}`)
      }
      lastTick = event.tick
    }
  }
}
