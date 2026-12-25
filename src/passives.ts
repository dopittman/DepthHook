import { mooringEarnings } from './mooring-jobs.js'
import { advancedBranches, advancedPassives } from './advanced-passives.js'
import type { Profile } from './contract.js'
import type { baseDiveRig } from './dive.js'
import type { SurveyStat } from './build-gear.js'
import { requireField } from './profile-definitions.js'

export const passiveBranches = ['Deep Hauler', 'Storm Caller', 'Spectral Harvester'] as const
export const passiveOrigin = { id: 'surface-winch', name: 'Surface Winch' } as const
export const allPassiveBranches = [...passiveBranches, ...advancedBranches] as const
type Branch = typeof allPassiveBranches[number]
type Effects = Partial<Record<SurveyStat, number>>
interface Passive {
  id: string
  name: string
  branch: Branch
  requires: readonly string[]
  effects: Effects
}

const [hauler, storm, spectral] = passiveBranches
export const passives: readonly Passive[] = [
  { id: 'ballast', name: 'Ballast', branch: hauler, requires: [passiveOrigin.id], effects: { hookPower: 3 } },
  { id: 'shell-pick', name: 'Shell Pick', branch: hauler, requires: ['ballast'], effects: { penetration: 1 } },
  { id: 'brake-shoe', name: 'Brake Shoe', branch: hauler, requires: ['ballast'], effects: { safeTension: 4 } },
  { id: 'counterweight', name: 'Counterweight', branch: hauler, requires: ['shell-pick'], effects: { hookPower: 4, steerSpeed: -7 } },
  { id: 'load-bearing', name: 'Load Bearing', branch: hauler, requires: ['brake-shoe'], effects: { wearCoefficient: -.1 } },
  { id: 'dead-lift', name: 'Dead Lift', branch: hauler, requires: ['counterweight', 'load-bearing'],
    effects: { hookPower: 5, reelSpeed: 15, tensionLoad: 2 } },

  { id: 'crosscurrent', name: 'Crosscurrent', branch: storm, requires: [passiveOrigin.id], effects: { steerSpeed: 14 } },
  { id: 'discharge', name: 'Discharge', branch: storm, requires: ['crosscurrent'], effects: { reliefRate: 8 } },
  { id: 'live-spool', name: 'Live Spool', branch: storm, requires: ['crosscurrent'], effects: { reelSpeed: 12 } },
  { id: 'ground-wire', name: 'Ground Wire', branch: storm, requires: ['discharge'],
    effects: { utilityCooldownReduction: 15, bossReliefBonus: 5 } },
  { id: 'swift-return', name: 'Swift Return', branch: storm, requires: ['live-spool'], effects: { reelSpeed: 15, tensionLoad: 1 } },
  { id: 'storm-runner', name: 'Storm Runner', branch: storm, requires: ['ground-wire', 'swift-return'],
    effects: { steerSpeed: 20, utilityCooldownReduction: 24, safeTension: -4 } },

  { id: 'sounding-line', name: 'Sounding Line', branch: spectral, requires: [passiveOrigin.id], effects: { reach: 60 } },
  { id: 'light-touch', name: 'Light Touch', branch: spectral, requires: ['sounding-line'], effects: { tensionLoad: -2 } },
  { id: 'pale-thread', name: 'Pale Thread', branch: spectral, requires: ['sounding-line'], effects: { reach: 45, steerSpeed: 4 } },
  { id: 'quiet-drum', name: 'Quiet Drum', branch: spectral, requires: ['light-touch'], effects: { reliefRate: 5, escapeSpeed: -2 } },
  { id: 'echo-chamber', name: 'Echo Chamber', branch: spectral, requires: ['pale-thread'],
    effects: { utilityCooldownReduction: 18, safeTension: 2 } },
  { id: 'deep-sounding', name: 'Deep Sounding', branch: spectral, requires: ['quiet-drum', 'echo-chamber'],
    effects: { reach: 100, utilityCooldownReduction: 15, reelSpeed: -8 } },
]

export const allPassives: readonly Passive[] = [...passives, ...advancedPassives]
const frontier = new Set(advancedPassives.map(n => n.id))
const byId = new Map(allPassives.map(p => [p.id, p]))
export function frontierStudy(profile: Profile) { return Boolean(profile.campaign?.active?.banked.length || profile.campaign?.history.some(r => r.banked.length)) }
export function haulerXP(profile: Profile) {
  const past = profile.campaign?.history ?? []
  const banks = profile.campaign?.active ? [...past, profile.campaign.active] : past
  return mooringEarnings(profile).xp + profile.rewards.reduce((sum,r) => sum + r.xp, 0) + banks.reduce((sum,r) => sum + r.banked.length * 40, 0)
}
export function haulerRank(profile: Profile) { return Math.min(45, 1 + Math.floor(haulerXP(profile) / 50)) }
export function passiveBudget(profile: Profile) {
  const xp = haulerXP(profile)
  if (frontierStudy(profile)) return Math.min(40, 1 + Math.floor((xp - 10) / 30))
  return xp < 10 ? 0 : Math.min(9, 1 + Math.floor((xp - 10) / 30))
}

function validateSelection(ids: readonly string[]) {
  requireField(Array.isArray(ids) && ids.length <= allPassives.length, 'Invalid passive selection')
  const selected = new Set(ids)
  requireField(selected.size === ids.length, 'Duplicate passive')
  for (const id of selected) {
    const node = byId.get(id)
    requireField(node, 'Unknown passive')
    requireField(node.requires.every(parent => parent === passiveOrigin.id || selected.has(parent)), 'Missing passive prerequisite for ' + node.name)
  }
}

export function validatePassives(profile: Profile) {
  if (profile.passives === undefined) return
  validateSelection(profile.passives)
  requireField(frontierStudy(profile) || !profile.passives.some(id=>frontier.has(id)), 'Bank a Hollow catch for advanced studies')
  requireField(profile.passives.length <= passiveBudget(profile), 'Passive point budget exceeded')
}

export function allocatePassives(profile: Profile, ids: readonly string[]): Profile {
  requireField(!profile.campaign?.active && profile.survey?.status !== 'active' && profile.contract?.status !== 'active', 'Return to town to change passives')
  validateSelection(ids)
  requireField(ids.length <= passiveBudget(profile), 'Passive point budget exceeded')
  requireField(frontierStudy(profile) || !ids.some(id=>frontier.has(id)), 'Bank a Hollow catch for advanced studies')
  const ordered = allPassives.filter(node => ids.includes(node.id)).map(node => node.id)
  const previous = profile.passives ?? []
  if (previous.length === ordered.length && ordered.every((id, i) => id === previous[i])) return profile
  return { ...profile, passives: ordered }
}

export function passiveEffects(ids: readonly string[]) {
  validateSelection(ids)
  const effects: Effects = {}
  // Stable definition order gives an imported allocation the same floating-point sums.
  for (const node of allPassives) {
    if (!ids.includes(node.id)) continue
    for (const key of Object.keys(node.effects) as SurveyStat[]) {
      effects[key] = (effects[key] ?? 0) + node.effects[key]!
    }
  }
  return effects
}

export function applyPassives(tuning: typeof baseDiveRig, ids: readonly string[] = []): typeof baseDiveRig {
  const result = { ...tuning }
  const effects = passiveEffects(ids)
  for (const key of Object.keys(effects) as SurveyStat[]) result[key] = Math.max(0, result[key] + effects[key]!)
  result.safeTension = Math.min(100, result.safeTension)
  result.steerSpeed = Math.min(390, result.steerSpeed)
  result.utilityCooldownReduction = Math.min(120, result.utilityCooldownReduction)
  return result
}
