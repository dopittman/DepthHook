import { buildSlots, starterBuildLoadout, surveyAffixes, surveyPart, validateBuildLoadout, type BuildLoadout, type SurveyStat } from './build-gear.js'
import { baseDiveRig, type DiveTuning } from './dive-params.js'
import { practiceParts, starterRig, type PracticeRig, type Slot } from './practice.js'
import { contractModifiers, type ContractModifier } from './profile-definitions.js'
import { bossRelief, isSurveyItem, type Reward } from './rewards.js'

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

export function surveyRigTuning(rig: PracticeRig, items: readonly Reward['item'][], modifier: ContractModifier,
    loadout: BuildLoadout = starterBuildLoadout()) {
  validateBuildLoadout(loadout)
  const practice = { ...rig }
  // Owned items replace the loaner in that slot. A historical item retains the
  // practice fitting it originally modified. New survey bases supply their own implicit.
  const selected = { ...loadout }
  const occupied = new Set<string>()
  for (const item of items) {
    if (occupied.has(item.slot)) throw new Error('Two equipped items in ' + item.slot)
    occupied.add(item.slot)
    selected[item.slot] = isSurveyItem(item) ? item.baseId : 'standard'
  }
  for (const slot of ['hook', 'chain', 'winch'] as const) {
    if (selected[slot] !== 'standard') practice[slot] = starterRig[slot]
  }
  const tuning = { ...baseDiveRig, ...diveRigTuning(practice), reach: 800 }
  for (const slot of buildSlots) {
    if (selected[slot] === 'standard') continue
    const part = surveyPart(selected[slot])
    if (part.slot !== slot) throw new Error('Incompatible survey ' + slot)
    for (const [key, delta] of Object.entries(part.effects)) tuning[key as SurveyStat] += delta
    if (part.build) tuning.build = part.build
    if (part.rule) tuning.rules |= part.rule
  }
  tuning.tensionLoad += contractModifiers[modifier].load
  for (const item of items) {
    if (isSurveyItem(item)) {
      for (const roll of item.affixes) {
        const def = surveyAffixes.find(affix => affix.id === roll.id)!
        tuning[roll.stat] += roll.value * def.scale
      }
    } else {
      for (const roll of item.affixes) {
        // Legacy reel-speed points convert to world units per second.
        tuning[roll.stat] += roll.value * (roll.stat === 'reelSpeed' ? 13 : 1)
      }
      if (item.baseId === 'bite-brake') tuning.bossReliefBonus += bossRelief
    }
  }
  tuning.safeTension = Math.min(100, tuning.safeTension)
  tuning.escapeSpeed = Math.max(0, tuning.escapeSpeed)
  return tuning
}
