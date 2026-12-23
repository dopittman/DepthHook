import type { DiveCommand, DiveEvent, DiveTuning } from './dive.js'

export type DiveRecording = {
  id: string, version: 1, seed: number, tuning?: DiveTuning,
  commands: DiveCommand[], endTick: number, expectedEvents: DiveEvent[],
}

const steer = (tick: number, x: number, y: number): DiveCommand => ({ tick, type: 'steer', x, y })
const event = (tick: number, type: DiveEvent['type'], targetId: string): DiveEvent => ({ type, tick, targetId })
const down = steer(1, 0, 1)
const graze = [down, steer(25, -1, 0)]
const grazeEvents = [event(42, 'grazed', 'wisp'), event(42, 'latched', 'wisp')]
const rightFork = [down, steer(29, 1, 0), steer(51, 0, 1)]
const reel = (tick: number): DiveCommand => ({ tick, type: 'reel-start' })

export const diveRecordings: DiveRecording[] = [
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
