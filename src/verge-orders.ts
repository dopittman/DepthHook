import type { Profile } from './contract.js'
import { stages } from './profile-definitions.js'
import type { HuntId } from './practice.js'

export const vergeOrders = {
  survey: { name: 'Verge survey', targets: stages },
  quick: { name: 'Quick haul', targets: ['wisp'] },
  salvage: { name: 'Armor salvage', targets: ['shardback'] },
  elite: { name: 'Ember hunt', targets: ['wisp'] },
  boss: { name: 'Chain-Eater hunt', targets: ['chain-eater'] },
} as const satisfies Record<string, { name: string, targets: readonly HuntId[] }>
export type Order = keyof typeof vergeOrders
export function orderUnlocked(profile: Profile, order: Order) {
  if (order === 'elite') return profile.rewards.some(r => r.item.provenance.species === 'wisp')
  if (order === 'boss') return profile.rewards.some(r => r.item.provenance.species === 'chain-eater')
  return true
}
export function satisfiesObjective(order: Order | undefined, species: HuntId, caught: { species: HuntId, targetId: string }) {
  return caught.species === species && (order !== 'elite' || caught.targetId === 'ember-wisp')
}
