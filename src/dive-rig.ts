import { baseDiveRig, type DiveTuning } from './dive.js'
import { practiceParts, type PracticeRig, type Slot } from './practice.js'
import { contractModifiers, type ContractModifier } from './profile-definitions.js'
import { bossRelief, type Reward } from './rewards.js'

export const divePartEffects: Record<string, string> = {
  'iron-hook': '1 penetration · 16 hook power',
  'piercing-hook': '3 penetration · 13 hook power',
  'link-chain': 'Standard wear · 46 strain relief/s',
  'tempered-chain': 'Half overload wear · 38 strain relief/s',
  'hand-winch': '98 haul speed · 13 reel load/s',
  'geared-winch': '124 haul speed · 18 reel load/s',
}

export function diveRigTuning(rig: PracticeRig): DiveTuning {
  for (const slot of Object.keys(practiceParts) as Slot[]) {
    if (!practiceParts[slot].some(part => part.id === rig[slot])) throw new Error('Unknown dive ' + slot)
  }
  const tuning: DiveTuning = {}
  if (rig.hook === 'piercing-hook') Object.assign(tuning, { penetration: 3, hookPower: 13 })
  if (rig.chain === 'tempered-chain') Object.assign(tuning, { wearCoefficient: 0.325, reliefRate: 38 })
  if (rig.winch === 'geared-winch') Object.assign(tuning, { reelSpeed: 124, tensionLoad: 18 })
  return tuning
}

export function surveyRigTuning(rig: PracticeRig, items: readonly Reward['item'][], modifier: ContractModifier) {
  const tuning = { ...baseDiveRig, ...diveRigTuning(rig), reach: 800 }
  tuning.tensionLoad += contractModifiers[modifier].load
  for (const item of items) {
    for (const roll of item.affixes) {
      // One legacy reel-speed point corresponds to 13 world units per second in the cavern.
      tuning[roll.stat] += roll.value * (roll.stat === 'reelSpeed' ? 13 : 1)
    }
    if (item.baseId === 'bite-brake') tuning.bossReliefBonus += bossRelief
  }
  tuning.safeTension = Math.min(100, tuning.safeTension)
  return tuning
}
