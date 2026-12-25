import { forgeOpen, townScrap } from './town.js'
import { gearAffixes } from './build-gear.js'
import type { Profile } from './contract.js'
import { count, record, requireField } from './profile-definitions.js'
import { affixes as legacyAffixes, isSurveyItem, type GearItem } from './rewards.js'
import { rawInventoryItems } from './token-exchange.js'

type Item = GearItem
type CraftOperation = { afterHauls: number } & (
  { type: 'salvage', itemIds: string[] } | { type: 'reroll' | 'hone', itemId: string, affixId: string, value: number } |
  { type: 'seal' | 'unseal', itemId: string, affixId: string }
)
export interface CraftLedger {
  autoCommon?: true
  locked: string[]
  operations: CraftOperation[]
}
export const rerollCost = 2
const salvageRates = { Common: 2, Magic: 4, Unique: 8 } as const
export const salvageYield = (item: Item) => salvageRates[item.rarity]
export const isItemLocked = (profile: Profile, id: string) => profile.crafting?.locked.includes(id) ?? false

export function rollRange(item: Item, affixId: string) {
  const roll = item.affixes.find(row => row.id === affixId)
  if (!roll) return undefined
  if (isSurveyItem(item)) return gearAffixes.find(def => def.id === roll.id && def.stat === roll.stat && def.slots.includes(item.slot))
  const def = legacyAffixes[roll.id as keyof typeof legacyAffixes]
  if (def?.slot === item.slot && def.stat === roll.stat) return def
}

function project(profile: Profile, rawItems: readonly Item[]) {
  const items = new Map(rawItems.map(item => [item.id, item]))
  const seals = new Map<string, Set<string>>()
  let scrap = 0
  if (profile.crafting === undefined) return { items, seals, scrap: scrap + townScrap(profile) }
  const ledger = profile.crafting
  requireField(record(ledger) && Array.isArray(ledger.locked) && Array.isArray(ledger.operations), 'Invalid crafting ledger')
  requireField(ledger.autoCommon === undefined || (ledger.autoCommon === true && forgeOpen(profile)), 'Invalid automatic salvage setting')
  const acquired = new Map(profile.rewards.map((reward, index) => [reward.item.id, index + 1]))
  for (const exchange of profile.exchanges ?? []) acquired.set('token-exchange/' + exchange.baseId, exchange.afterHauls)
  const ledgerRuns = profile.campaign ? [...profile.campaign.history, ...(profile.campaign.active ? [profile.campaign.active] : [])] : []
  for (const run of ledgerRuns) if (run.fittingAfterHauls !== undefined) {
    for (const target of run.banked) acquired.set(run.id + '/' + target + '/fitting', run.fittingAfterHauls)
  }
  for (const r of profile.campaign?.patterns ?? []) acquired.set('pattern/'+r.baseId,r.afterHauls)
  let previousHauls = 0
  for (const [index, op] of ledger.operations.entries()) {
    requireField(record(op) && count(op.afterHauls) && op.afterHauls >= previousHauls && op.afterHauls <= profile.rewards.length,
      'Invalid crafting checkpoint')
    previousHauls = op.afterHauls
    function owned(id: string) {
      const item = items.get(id)
      requireField(item && acquired.get(id)! <= op.afterHauls, 'Craft requires an owned item')
      return item
    }
    if (op.type === 'salvage') {
      requireField(Array.isArray(op.itemIds) && op.itemIds.length > 0, 'Empty salvage selection')
      for (const id of op.itemIds) {
        scrap += salvageYield(owned(id))
        items.delete(id)
      }
    } else {
      const item = owned(op.itemId)
      const range = rollRange(item, op.affixId)
      requireField(range, 'Unknown rolled affix')
      const lockedAffixes = seals.get(item.id) ?? new Set<string>()
      seals.set(item.id, lockedAffixes)
      if (op.type === 'seal' || op.type === 'unseal') {
        const sealing = op.type === 'seal'
        requireField(lockedAffixes.has(op.affixId) !== sealing, 'Duplicate affix lock')
        if (sealing) {
          requireField(scrap + townScrap(profile, index) >= 1, 'Insufficient Scrap for affix seal')
          lockedAffixes.add(op.affixId)
          scrap--
        } else lockedAffixes.delete(op.affixId)
        continue
      }
      requireField(op.type === 'reroll' || op.type === 'hone', 'Unknown crafting operation')
      const cost = op.type === 'hone' ? 3 : rerollCost
      requireField(!lockedAffixes.has(op.affixId) && scrap + townScrap(profile, index) >= cost, 'Locked or unfunded roll')
      if (op.type === 'hone') requireField(op.value === item.affixes.find(row => row.id === op.affixId)!.value + 1, 'Invalid quality step')
      requireField(count(op.value) && op.value >= range.min && op.value <= range.max, 'Invalid crafted roll')
      // Clone only the changed roll and keep the immutable drop receipt intact.
      const next = structuredClone(item)
      next.affixes.find(affix => affix.id === op.affixId)!.value = op.value
      items.set(item.id, next)
      scrap -= cost
    }
  }
  requireField(new Set(ledger.locked).size === ledger.locked.length && ledger.locked.every(id => items.has(id)), 'Invalid locked item')
  return { items, seals, scrap: scrap + townScrap(profile) }
}

export function validateCrafting(profile: Profile, rawItems: readonly Item[]) {
  project(profile, rawItems)
}
export function craftedInventory(profile: Profile, rawItems: readonly Item[]) {
  return profile.crafting ? [...project(profile, rawItems).items.values()] : [...rawItems]
}
export function craftingScrap(profile: Profile, rawItems = rawInventoryItems(profile)) {
  return project(profile, rawItems).scrap
}
function atWorkshop(profile: Profile) {
  requireField(!profile.campaign?.active && forgeOpen(profile), 'Rescue Odda to open the forge')
  requireField(profile.survey?.status !== 'active' && profile.contract?.status !== 'active', 'Return to town to craft')
}
function mutableItem(profile: Profile, items: Map<string, Item>, id: string) {
  const item = items.get(id)
  requireField(item, 'Unknown crafting item')
  requireField(!isItemLocked(profile, id) && profile.equipped[item.slot] !== id, 'Unequip and unlock this item before crafting')
  return item
}
function append(profile: Profile, op: CraftOperation): Profile {
  return { ...profile, crafting: { ...profile.crafting, locked: profile.crafting?.locked ?? [], operations: [...profile.crafting?.operations ?? [], op] } }
}

export function setItemLock(profile: Profile, id: string, lock: boolean): Profile {
  atWorkshop(profile)
  requireField(project(profile, rawInventoryItems(profile)).items.has(id), 'Unknown crafting item')
  if (isItemLocked(profile, id) === lock) return profile
  const locked = profile.crafting?.locked ?? []
  return { ...profile, crafting: { ...profile.crafting, locked: lock ? [...locked, id] : locked.filter(itemId => itemId !== id),
    operations: profile.crafting?.operations ?? [] } }
}
export function salvageItems(profile: Profile, ids: readonly string[]): Profile {
  atWorkshop(profile)
  requireField(Array.isArray(ids) && ids.length > 0 && new Set(ids).size === ids.length, 'Invalid salvage selection')
  const { items } = project(profile, rawInventoryItems(profile))
  for (const id of ids) mutableItem(profile, items, id)
  return append(profile, { type: 'salvage', itemIds: [...ids], afterHauls: profile.rewards.length })
}
export function rerollAffix(profile: Profile, id: string, affixId: string): Profile {
  atWorkshop(profile)
  const { items, scrap } = project(profile, rawInventoryItems(profile))
  const item = mutableItem(profile, items, id)
  const range = rollRange(item, affixId)
  requireField(range, 'Select an eligible rolled affix')
  requireField(!affixSealed(profile,id,affixId), 'Unlock this affix to reroll it')
  requireField(scrap >= rerollCost, 'Insufficient Scrap')
  // Restoring the same workshop checkpoint reproduces the attempted craft.
  let seed = item.provenance.seed
  for (const c of JSON.stringify([id, affixId, profile.crafting?.operations.length ?? 0])) {
    seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  }
  const value = range.min + ((seed >>> 0) % (range.max - range.min + 1))
  return append(profile, { type: 'reroll', itemId: id, affixId, value, afterHauls: profile.rewards.length })
}

export function affixSealed(profile: Profile, id: string, affixId: string) {
  return project(profile, rawInventoryItems(profile)).seals.get(id)?.has(affixId) ?? false
}
export function setAffixSeal(profile: Profile, id: string, affixId: string, seal: boolean): Profile {
  atWorkshop(profile)
  const { items, seals, scrap } = project(profile, rawInventoryItems(profile))
  const item = mutableItem(profile, items, id)
  requireField(rollRange(item, affixId), 'Select a rolled affix')
  if ((seals.get(id)?.has(affixId) ?? false) === seal) return profile
  requireField(!seal || scrap >= 1, 'Sealing costs 1 Scrap')
  return append(profile, { type: seal ? 'seal' : 'unseal', itemId: id, affixId, afterHauls: profile.rewards.length })
}
export function honeAffix(profile: Profile, id: string, affixId: string): Profile {
  atWorkshop(profile)
  const { items, seals, scrap } = project(profile, rawInventoryItems(profile))
  const item = mutableItem(profile, items, id)
  const value = item.affixes.find(row => row.id === affixId)?.value
  const range = rollRange(item, affixId)
  requireField(range && value !== undefined && value < range.max && !seals.get(id)?.has(affixId), 'Choose an unlocked roll below maximum quality')
  requireField(scrap >= 3, 'Honing costs 3 Scrap')
  return append(profile, { type: 'hone', itemId: id, affixId, value: value + 1, afterHauls: profile.rewards.length })
}

export function configureAutoSalvage(profile:Profile, enabled:boolean):Profile {
  atWorkshop(profile)
  const crafting = { locked:[], operations:[], ...profile.crafting }
  if (enabled) crafting.autoCommon=true
  else delete crafting.autoCommon
  return { ...profile, crafting }
}
export function salvageNewCommons(profile:Profile, newIds:readonly string[]):Profile {
  if (!profile.crafting?.autoCommon) return profile
  const fresh = new Set(newIds)
  const stock = project(profile,rawInventoryItems(profile)).items
  const keptBases = new Set([...stock.values()].filter(item=>!fresh.has(item.id)).map(item=>item.baseId))
  const itemIds:string[] = []
  for (const id of newIds) {
    const item = stock.get(id)
    if (!item) continue
    if (item.rarity === 'Common' && keptBases.has(item.baseId) &&
      profile.equipped[item.slot] !== id && !isItemLocked(profile,id)) itemIds.push(id)
    else keptBases.add(item.baseId)
  }
  return itemIds.length ? append(profile,{type:'salvage',itemIds,afterHauls:profile.rewards.length}) : profile
}
