import type { EncounterTuning } from './domain.js'

export const hunts = {
  wisp: { label: 'Drift Wisp', hint: 'An easy pull in the upper shaft.' },
  gutfin: { label: 'Gutfin', hint: 'Release when its fins flare before a thrash.' },
  shardback: { label: 'Shardback', hint: 'Its shell can turn a light hook. Fit the piercing hook.' },
  'chain-eater': { label: 'Chain-Eater', hint: 'Slack the line before its bite. A wounded Chain-Eater bites more often.' },
}
export type HuntId = keyof typeof hunts
export type Slot = 'hook' | 'chain' | 'winch'
export type PracticeRig = Record<Slot, string>
export const practiceParts = {
  hook: [
    { id: 'iron-hook', label: 'Iron hook', effect: '12 hook power, 1 penetration' },
    { id: 'piercing-hook', label: 'Piercing hook', effect: '10 hook power, 3 penetration' },
  ],
  chain: [
    { id: 'link-chain', label: 'Link chain', effect: 'Standard wear, 24 relief/s' },
    { id: 'tempered-chain', label: 'Tempered chain', effect: 'Half overload wear, 20 relief/s' },
  ],
  winch: [
    { id: 'hand-winch', label: 'Hand winch', effect: '4 pull speed, 14 load/s' },
    { id: 'geared-winch', label: 'Geared winch', effect: '6 pull speed, 19 load/s' },
  ],
}
export const starterRig: PracticeRig = { hook: 'iron-hook', chain: 'link-chain', winch: 'hand-winch' }

export function practiceEncounter(species: HuntId, rig: PracticeRig): EncounterTuning {
  for (const slot of ['hook', 'chain', 'winch'] as const) {
    if (!practiceParts[slot].some(part => part.id === rig[slot])) throw new Error('Unknown ' + slot)
  }
  const tuning: EncounterTuning = { species }
  if (rig.hook === 'piercing-hook') Object.assign(tuning, { penetration: 3, hookPower: 10 })
  if (rig.chain === 'tempered-chain') Object.assign(tuning, { wearCoefficient: 0.25, reliefRate: 20 })
  if (rig.winch === 'geared-winch') Object.assign(tuning, { reelSpeed: 6, tensionLoad: 19 })
  return tuning
}
