// Each path forks at the third and sixth lessons and rejoins at a keystone.
import type { SurveyStat } from './build-gear.js'

export const advancedBranches = ['Chain Savant', 'Treasure Seeker', 'Rig Operator'] as const
const paths = [
  { branch:'Chain Savant', names:['Link keeper','Cold rivets','Throat guide','Steel memory','Walking anchor','Tested links','Snag reader','Slip knot','Plate bridle','Standing chain'],
    effects:['reach','safeTension','penetration','reliefRate','steerSpeed','reach','wearCoefficient','reliefRate','hookPower','safeTension'] },
  { branch:'Treasure Seeker', names:['Dredger','Pocket scout','Long sounding','Fine prongs','Salvage eye','Line survey','Soft landing','Deep beacon','Silt reader','Far shore'],
    effects:['steerSpeed','reach','reach','penetration','reliefRate','steerSpeed','wearCoefficient','utilityCooldownReduction','safeTension','reach'] },
  { branch:'Rig Operator', names:['Brake hand','Oil ports','Split drum','Live governor','Shift lead','Double capstan','Feed control','Emergency vent','Throttle stop','Night shift'],
    effects:['reliefRate','reelSpeed','hookPower','tensionLoad','safeTension','reelSpeed','escapeSpeed','utilityCooldownReduction','reliefRate','reelSpeed'] },
  { branch:'Deep Hauler', parent:'dead-lift', names:['Iron heel','Tow block','Load cell','Bedrock oath'], effects:['hookPower','safeTension','reliefRate','hookPower'] },
  { branch:'Storm Caller', parent:'storm-runner', names:['Static line','Copper braid','Return stroke','Tempest shunt'], effects:['steerSpeed','utilityCooldownReduction','reelSpeed','utilityCooldownReduction'] },
  { branch:'Spectral Harvester', parent:'deep-sounding', names:['Quiet water','Ghost tether','Drifting lamp','Second shadow'], effects:['reliefRate','reach','escapeSpeed','reach'] },
] as const

const amounts: Record<SurveyStat,number> = { reach:35, steerSpeed:7, safeTension:2, penetration:1, reliefRate:3,
  wearCoefficient:-.035, hookPower:2, reelSpeed:6, utilityCooldownReduction:6, tensionLoad:-.4, escapeSpeed:-1, bossReliefBonus:4 }
export const advancedPassives = paths.flatMap(path => path.names.map((name, i) => {
  const slug = (n:string) => n.toLowerCase().replaceAll(' ','-')
  const root = 'parent' in path ? path.parent : 'surface-winch'
  const parentIndices = i === 0 ? [] : i === 3 && path.names.length === 10 ? [1] :
    i === 4 && path.names.length === 10 ? [2,3] : i === 7 ? [5] : i === 8 ? [6,7] : [i-1]
  const key = path.effects[i]
  const keystone = i === path.names.length-1
  return { id:slug(name), name, branch:path.branch, requires: i === 0 ? [root] : parentIndices.map(n=>slug(path.names[n])),
    effects:{[key]:amounts[key]*(keystone?3:1), ...(keystone && { tensionLoad:1 })}, keystone }
}))
