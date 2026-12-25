import { frontierAffixes, frontierBases, frontierUniques } from './frontier-gear.js'
import { record, requireField } from './profile-definitions.js'

export const buildSlots = ['hook', 'chain', 'winch', 'core', 'relic'] as const
export type BuildSlot = typeof buildSlots[number]
export type BuildLoadout = Record<BuildSlot, string>

export const surveyStatLabels = {
  hookPower: 'hook power', penetration: 'penetration', reach: 'line reach', reelSpeed: 'haul speed',
  safeTension: 'safe tension', tensionLoad: 'reel load/s', reliefRate: 'relief/s', wearCoefficient: 'overload wear',
  steerSpeed: 'steering speed', utilityCooldownReduction: 'utility recovery (ticks saved)',
  bossReliefBonus: 'relief/s against the Chain-Eater', escapeSpeed: 'slack drift/s',
}
export type SurveyStat = keyof typeof surveyStatLabels

export interface Part {
  id: string
  name: string
  slot: BuildSlot
  description: string
  effects: Partial<Record<SurveyStat, number>>
  weight?: number
  build?: number
  rule?: number
}

// Each nonstandard slot supplies one implicit. Rolled affixes are applied after all five parts.
export const surveyBases: readonly Part[] = [
  { id: 'titan-harpoon', name: 'Titan Harpoon', slot: 'hook', description: 'Punches armor and drives heavier pulls. Slower to steer.', weight: 3, effects: { penetration: 2, hookPower: 5, steerSpeed: -8 } },
  { id: 'ghost-crook', name: 'Ghost Crook', slot: 'hook', description: 'Light prongs steer quickly and pierce shell, with less pull pressure.', weight: 3, effects: { penetration: 1, hookPower: -3, steerSpeed: 14 } },
  { id: 'wedge-fang', name: 'Wedge Fang', slot: 'hook', description: 'An armor-piercing wedge. Its wide head turns slowly.', weight: 4, effects: { penetration: 2, steerSpeed: -6 } },
  { id: 'reinforced-coil', name: 'Reinforced Coil', slot: 'chain', description: 'Long, wear-resistant links. Slower to relieve strain.', weight: 3, effects: { reach: 115, wearCoefficient: -0.18, reliefRate: -4 } },
  { id: 'copperwire', name: 'Copperwire Chain', slot: 'chain', description: 'Long light wire vents strain quickly and wears faster under overload.', weight: 3, effects: { reach: 60, reliefRate: 5, wearCoefficient: 0.08 } },
  { id: 'quickspool', name: 'Quickspool winch', slot: 'winch', description: 'Free-spooling drum steers quickly. The catch drifts when the brake is released.', weight: 4, effects: { steerSpeed: 6, escapeSpeed: 2 } },
  { id: 'braced-winch', name: 'Braced Winch', slot: 'winch', description: 'A slower, safer haul and extra line on the drum.', weight: 3, effects: { reach: 35, tensionLoad: -2, reelSpeed: -6 } },
  { id: 'rend-core', name: 'Rend Core', slot: 'core', description: 'Break the weak wall at the fork. Stabilize Chain vents 24 tension and halves reel load for 2 seconds. Heavy catches take more damage below 60 tension.', weight: 2, build: 1, effects: {} },
  { id: 'storm-core', name: 'Storm Core', slot: 'core', description: 'Surf the current on the eastern descent. Shock Pulse interrupts a lunge or a threat to the empty line. Overload wears the chain faster.', weight: 2, build: 2, effects: {} },
  { id: 'hollow-core', name: 'Hollow Core', slot: 'core', description: 'Spectral Hook catches a nearby Wisp alongside the primary. Dim the lantern by the western Gutfin to reveal an Ember Wisp. Heavy catches take less damage.', weight: 2, build: 3, effects: {} },
  { id: 'saintbone', name: 'Saintbone Relic', slot: 'relic', description: 'Raises safe tension at the cost of steering speed.', weight: 3, effects: { safeTension: 4, steerSpeed: -4 } },
  { id: 'ghost-eye', name: 'Ghost Eye', slot: 'relic', description: 'A longer scouting line trades away safe tension.', weight: 3, effects: { reach: 65, safeTension: -3 } },
]
export const surveyUniques: readonly Part[] = [
  { id: 'weight-of-sins', name: 'Weight of Sins', slot: 'hook', rule: 1, effects: { steerSpeed: -10, penetration: 1 }, description: 'Deals 35% more resistance damage against mass 2 catches. Its weight slows steering.' },
  { id: 'unyielding-winch', name: 'Winch of the Unyielding', slot: 'winch', rule: 2, effects: { reach: 30, safeTension: -7 }, description: 'Above safe tension, deal 40% more resistance damage. Lower safe tension and a longer drum.' },
  { id: 'maw-coil', name: 'Maw Coil', slot: 'chain', rule: 4, effects: { reach: 80 }, description: 'An armored latch repairs 15 integrity once per catch. Extra links extend reach.' },
  { id: 'last-light', name: 'Anchor of the Last Light', slot: 'relic', rule: 8, effects: { steerSpeed: -5 }, description: 'Survive one lethal wear or bite hit per deployment at 1 integrity and vent all tension. The anchor slows steering.' },
  { id: 'fathom-bell', name: 'Fathom Bell', slot: 'relic', rule: 16, effects: { reach: 40 }, description: 'Release during a lunge or bite for +30 tension relief/s. The sounding line extends reach.' },
]
export const regionalParts: readonly Part[] = [
  { id: 'maw-spring', name: 'Maw Spring', slot: 'winch', rule: 16,
    description: 'A spring wound from the Mawspawn mantle. Haul faster and shed extra strain when releasing through a surge.',
    effects: { reelSpeed: 18, tensionLoad: 2 } },
]
const parts = new Map([...surveyBases, ...surveyUniques, ...regionalParts, ...frontierBases, ...frontierUniques].map(part => [part.id, part]))
export function surveyPart(id: string): Part {
  const part = parts.get(id)
  if (!part) throw new Error('Unknown survey part ' + id)
  return part
}
export function buildPartName(id: string) { return id === 'standard' ? 'Standard' : surveyPart(id).name }
export function describeBuildPart(id: string) {
  if (id === 'standard') return 'Standard rig fittings'
  const part = surveyPart(id)
  const stats = Object.entries(part.effects).map(([key, delta]) =>
    (delta > 0 ? '+' : '') + delta + ' ' + surveyStatLabels[key as SurveyStat])
  return [part.description, ...stats].join(' · ')
}

export function starterBuildLoadout(): BuildLoadout {
  return { hook: 'standard', chain: 'standard', winch: 'standard', core: 'standard', relic: 'standard' }
}
export function buildChoices(slot: BuildSlot, earned: readonly string[] = []) {
  return [{ id: 'standard', name: 'Standard', description: describeBuildPart('standard') },
    ...[...surveyBases, ...regionalParts.filter(p => earned.includes(p.id))].filter(part => part.slot === slot).map(part => ({
      id: part.id, name: part.name, description: describeBuildPart(part.id),
    }))]
}
export function validateBuildLoadout(value: unknown): asserts value is BuildLoadout {
  requireField(record(value) && Object.keys(value).length === buildSlots.length, 'Invalid build loadout')
  for (const slot of buildSlots) {
    requireField(value[slot] === 'standard' || [...surveyBases, ...regionalParts].some(p => p.slot === slot && p.id === value[slot]), 'Invalid build ' + slot)
  }
}

export const buildPresets: readonly { id: string, name: string, description: string, loadout: BuildLoadout }[] = [
  { id: 'starter', name: 'Survey rig', description: 'Standard rig fittings.', loadout: starterBuildLoadout() },
  { id: 'titan', name: 'Titan Hauler', description: 'Open a rock shortcut. Brace the line for a heavy haul.', loadout: {
    hook: 'titan-harpoon', chain: 'reinforced-coil', winch: 'braced-winch', core: 'rend-core', relic: 'saintbone' } },
  { id: 'storm', name: 'Storm Fisher', description: 'Ride the current. Time a shock to interrupt a lunge.', loadout: {
    hook: 'wedge-fang', chain: 'copperwire', winch: 'quickspool', core: 'storm-core', relic: 'saintbone' } },
  { id: 'thousand', name: 'Thousand Hooks', description: 'Dim the lantern and approach the western Gutfin for an Ember Wisp in the side pocket. Reel the echo in alongside the Gutfin.', loadout: {
    hook: 'ghost-crook', chain: 'copperwire', winch: 'quickspool', core: 'hollow-core', relic: 'ghost-eye' } },
]

export interface AffixDefinition {
  id: string
  slots: readonly BuildSlot[]
  stat: SurveyStat
  min: number
  max: number
  scale: number
}
// Saved integer rolls are scaled into the world's units only when building or describing a rig.
export const surveyAffixes: readonly AffixDefinition[] = [
  { id: 'swift', slots: ['winch'], stat: 'reelSpeed', min: 1, max: 3, scale: 13 },
  { id: 'extended', slots: ['chain'], stat: 'reach', min: 10, max: 40, scale: 1 },
  { id: 'vented', slots: ['chain', 'core'], stat: 'reliefRate', min: 2, max: 6, scale: 1 },
  { id: 'braced', slots: ['chain', 'relic'], stat: 'safeTension', min: 2, max: 5, scale: 1 },
  { id: 'hardened', slots: ['hook'], stat: 'penetration', min: 1, max: 2, scale: 1 },
  { id: 'barbed', slots: ['hook'], stat: 'hookPower', min: 1, max: 4, scale: 1 },
  { id: 'streamlined', slots: ['hook', 'core', 'relic'], stat: 'steerSpeed', min: 3, max: 9, scale: 1 },
  { id: 'regulated', slots: ['winch'], stat: 'tensionLoad', min: 1, max: 3, scale: -1 },
  { id: 'annealed', slots: ['chain'], stat: 'wearCoefficient', min: 2, max: 6, scale: -0.01 },
  { id: 'resonant', slots: ['core'], stat: 'utilityCooldownReduction', min: 2, max: 8, scale: 1 },
  { id: 'toothed', slots: ['relic'], stat: 'bossReliefBonus', min: 3, max: 10, scale: 1 },
  { id: 'backstopped', slots: ['winch'], stat: 'escapeSpeed', min: 1, max: 2, scale: -1 },
]

export const gearAffixes = [...surveyAffixes, ...frontierAffixes]
