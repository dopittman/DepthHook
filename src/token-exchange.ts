import { frontierDrop, frontierUniques, patternItem } from './frontier-gear.js'
import { craftedInventory } from './crafting.js'
import { surveyPart, surveyUniques } from './build-gear.js'
import type { Profile } from './contract.js'
import { count, record, requireField } from './profile-definitions.js'
import type { GearItem } from './rewards.js'

export const uniquePrice = 15
export interface Exchange { baseId: string, afterHauls: number }

export function tokenBalance(profile: Profile) {
  return profile.rewards.reduce((sum, r) => sum + r.bossTokens, 0) - (profile.exchanges?.length ?? 0) * uniquePrice
}

export function redeemUnique(profile: Profile, baseId: string): Profile {
  requireField(surveyUniques.some(part => part.id === baseId), 'Unknown exchange item')
  if (profile.exchanges?.some(entry => entry.baseId === baseId)) return profile
  requireField(profile.survey?.status !== 'active', 'Return to town to exchange tokens')
  requireField(tokenBalance(profile) >= uniquePrice, 'Insufficient Chain-Eater tokens')
  return { ...profile, exchanges: [...profile.exchanges ?? [], { baseId, afterHauls: profile.rewards.length }] }
}

export function validateExchanges(profile: Profile) {
  if (profile.exchanges === undefined) return
  requireField(Array.isArray(profile.exchanges) && profile.exchanges.length <= surveyUniques.length, 'Invalid token exchange')
  const seen = new Set<string>()
  let first = 0, credit = 0
  for (const entry of profile.exchanges) {
    requireField(record(entry) && count(entry.afterHauls) && entry.afterHauls >= first && entry.afterHauls <= profile.rewards.length &&
      surveyUniques.some(part => part.id === entry.baseId) && !seen.has(entry.baseId), 'Invalid exchange receipt')
    while (first < entry.afterHauls) credit += profile.rewards[first++].bossTokens
    requireField(credit >= uniquePrice, 'Unfunded token exchange')
    credit -= uniquePrice
    seen.add(entry.baseId)
  }
}

export function rawInventoryItems(profile: Profile, beforeHaul = profile.rewards.length): GearItem[] {
  const drops: GearItem[] = profile.rewards.slice(0, beforeHaul).map(r => r.item)
  for (const entry of profile.exchanges ?? []) {
    if (entry.afterHauls > beforeHaul) continue
    const part = surveyPart(entry.baseId)
    const id = 'token-exchange/' + part.id
    drops.push({ id, baseId: part.id, name: part.name, rarity: 'Unique', slot: part.slot, affixes: [],
      provenance: { version: 2, species: 'chain-eater', targetId: 'token-exchange', attemptId: id,
        transactionId: id, seed: 0, first: false } })
  }
  const campaign = profile.campaign
  if (campaign) for (const run of [...campaign.history, ...(campaign.active ? [campaign.active] : [])]) {
    if (run.fittingAfterHauls !== undefined && run.fittingAfterHauls <= beforeHaul) {
      for (const target of run.banked) drops.push(frontierDrop(run,target))
    }
  }
  for (const receipt of campaign?.patterns ?? []) {
    const part = frontierUniques.find(p=>p.id===receipt.baseId)
    if (part && receipt.afterHauls <= beforeHaul) drops.push(patternItem(part,receipt))
  }
  return drops
}

export function inventoryItems(profile: Profile) {
  return craftedInventory(profile, rawInventoryItems(profile))
}
