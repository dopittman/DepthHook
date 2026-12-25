import { fitCandle, hasCandle } from './chase-items.js'
import { validateFieldKit, type FieldKitLedger } from './field-kit.js'
import type { Profile } from './contract.js'
import { starterBuildLoadout, validateBuildLoadout, buildSlots, type BuildLoadout, type BuildSlot } from './build-gear.js'
import { record, requireField, validateRig } from './profile-definitions.js'
import { starterRig, type PracticeRig } from './practice.js'
import { inventoryItems, rawInventoryItems } from './token-exchange.js'

export interface RigRecipe {
  name: string
  base: PracticeRig
  parts: BuildLoadout
  locker?: { kit?: FieldKitLedger, candle:boolean }
  items: Partial<Record<BuildSlot, string>>
}
function workshop(profile: Profile) {
  requireField(!profile.campaign?.active && profile.survey?.status !== 'active' && profile.contract?.status !== 'active', 'Return to town to change rigs')
}
export function rememberRig(profile: Profile, name: string): Profile {
  workshop(profile)
  name = name.trim()
  requireField(name.length > 0 && name.length <= 32, 'Use a rig name of 1–32 characters')
  const recipes = [...profile.rigRecipes ?? []]
  const index = recipes.findIndex(row => row.name === name)
  const recipe = { name, base: { ...profile.workshopRig ?? starterRig }, parts: { ...profile.buildLoadout ?? starterBuildLoadout() }, items: { ...profile.equipped },
    locker: { ...(profile.fieldKit && {kit:{...profile.fieldKit}}), candle:Boolean(profile.chase?.candleFitted) } }
  if (index < 0) recipes.push(recipe)
  else recipes[index] = recipe
  return { ...profile, rigRecipes: recipes }
}
export function recallRig(profile: Profile, name: string): Profile {
  workshop(profile)
  const recipe = profile.rigRecipes?.find(row => row.name === name)
  requireField(recipe, 'Unknown saved rig')
  const equipped: Profile['equipped'] = {}
  for (const item of inventoryItems(profile)) if (recipe.items[item.slot] === item.id) equipped[item.slot] = item.id
  let next = profile
  if (recipe.locker) {
    next={...fitCandle(profile,recipe.locker.candle)}
    if (recipe.locker.kit) next.fieldKit={...recipe.locker.kit}
    else delete next.fieldKit
  }
  return { ...next, workshopRig: { ...recipe.base }, buildLoadout: { ...recipe.parts }, equipped }
}
export function validateRecipes(profile: Profile) {
  if (profile.rigRecipes === undefined) return
  requireField(Array.isArray(profile.rigRecipes), 'Invalid saved rigs')
  const names = new Set<string>()
  const raw = new Map(rawInventoryItems(profile).map(item => [item.id, item.slot]))
  for (const row of profile.rigRecipes) {
    requireField(record(row) && typeof row.name === 'string' && row.name.length > 0 && row.name.length <= 32 && row.name === row.name.trim() && !names.has(row.name), 'Invalid rig name')
    names.add(row.name)
    validateRig(row.base)
    validateBuildLoadout(row.parts)
    if (row.locker !== undefined) {
      requireField(record(row.locker) && typeof row.locker.candle === 'boolean' && (!row.locker.candle || hasCandle(profile)), 'Invalid saved lantern')
      if (row.locker.kit) validateFieldKit({...profile,fieldKit:row.locker.kit})
    }
    requireField(record(row.items) && Object.entries(row.items).every(([slot,id]) => buildSlots.includes(slot as BuildSlot) && raw.get(id) === slot), 'Unknown item in saved rig')
  }
}
