import type { DiveCommand, DiveEvent, DivePhysicsVersion, DiveTuning } from './dive.js'

export type DiveRecording = {
  id: string, version: DivePhysicsVersion, seed: number, tuning?: DiveTuning,
  commands: DiveCommand[], endTick: number, expectedEvents: DiveEvent[],
}

const steer = (tick: number, x: number, y: number): DiveCommand => ({ tick, type: 'steer', x, y })
const event = (tick: number, type: DiveEvent['type'], targetId: string): DiveEvent => ({ type, tick, targetId })
const down = steer(1, 0, 1)
const graze = [down, steer(25, -1, 0)]
const grazeEvents = [event(42, 'grazed', 'wisp'), event(42, 'latched', 'wisp')]
const rightFork = [down, steer(29, 1, 0), steer(51, 0, 1)]
const reel = (tick: number): DiveCommand => ({ tick, type: 'reel-start' })

const legacyRecordings: DiveRecording[] = [
  {
    id: 'verge-steer-and-haul', version: 1, seed: 42, commands: [down, steer(22, -1, 0), reel(38)], endTick: 187,
    expectedEvents: [event(37, 'latched', 'wisp'), event(38, 'reel-started', 'wisp'), event(187, 'hauled', 'wisp')],
  },
  {
    id: 'verge-grazing-touch', version: 1, seed: 42, commands: graze, endTick: 42,
    expectedEvents: grazeEvents,
  },
  {
    id: 'verge-armored-deflection', version: 1, seed: 42, commands: rightFork, endTick: 79,
    expectedEvents: [event(79, 'deflected', 'shardback')],
  },
  {
    id: 'verge-slack-escape', version: 1, seed: 42, tuning: { reach: 190, escapeSpeed: 30 },
    commands: graze, endTick: 46, expectedEvents: [...grazeEvents, event(46, 'escaped', 'wisp')],
  },
  {
    id: 'verge-manual-release', version: 1, seed: 42, commands: [...graze, { tick: 44, type: 'abort' }],
    endTick: 44, expectedEvents: [...grazeEvents, event(44, 'aborted', 'wisp')],
  },
  {
    id: 'verge-left-fork', version: 1, seed: 42,
    commands: [down, steer(30, -1, 0), steer(65, 0, 1)], endTick: 93,
    expectedEvents: [event(93, 'latched', 'gutfin')],
  },
  {
    id: 'verge-deep-room', version: 1, seed: 42,
    commands: [down, steer(29, 1, 0), steer(62, 0, 1), steer(109, -1, 0), steer(140, 0, 1)], endTick: 187,
    expectedEvents: [event(187, 'latched', 'chain-eater')],
  },
]

const currentGraze = [down, steer(29, -1, 0)]
const currentGrazeEvents = [event(47, 'grazed', 'wisp'), event(47, 'latched', 'wisp')]
export const diveRecordings: DiveRecording[] = [
  {
    id: 'verge-swimming-wisp-v3', version: 3, seed: 42, commands: [down, steer(25, -1, 0), reel(43)], endTick: 192,
    expectedEvents: [event(42, 'latched', 'wisp'), event(43, 'reel-started', 'wisp'), event(192, 'hauled', 'wisp')],
  },
  {
    id: 'verge-steer-and-haul-v2', version: 2, seed: 42, commands: [down, steer(25, -1, 0), reel(43)], endTick: 192,
    expectedEvents: [event(42, 'latched', 'wisp'), event(43, 'reel-started', 'wisp'), event(192, 'hauled', 'wisp')],
  },
  {
    id: 'verge-grazing-touch-v2', version: 2, seed: 42, commands: currentGraze, endTick: 47,
    expectedEvents: currentGrazeEvents,
  },
  {
    id: 'verge-armored-deflection-v2', version: 2, seed: 42, commands: [down, steer(30, 1, 0), steer(60, 0, 1)], endTick: 97,
    expectedEvents: [event(97, 'deflected', 'shardback')],
  },
  {
    id: 'verge-slack-escape-v2', version: 2, seed: 42, tuning: { reach: 190, escapeSpeed: 30 },
    commands: currentGraze, endTick: 54, expectedEvents: [...currentGrazeEvents, event(54, 'escaped', 'wisp')],
  },
  {
    id: 'verge-manual-release-v2', version: 2, seed: 42, commands: [...currentGraze, { tick: 49, type: 'abort' }],
    endTick: 49, expectedEvents: [...currentGrazeEvents, event(49, 'aborted', 'wisp')],
  },
  {
    id: 'verge-left-fork-v2', version: 2, seed: 42, commands: [down, steer(32, -1, 0), steer(64, 0, 1)], endTick: 97,
    expectedEvents: [event(97, 'latched', 'gutfin')],
  },
  {
    id: 'verge-deep-room-v2', version: 2, seed: 42,
    commands: [down, steer(30, 1, 0), steer(70, 0, 1), steer(134, -1, 0), steer(166, 0, 1)], endTick: 216,
    expectedEvents: [event(216, 'latched', 'chain-eater')],
  },
  ...legacyRecordings,
]
