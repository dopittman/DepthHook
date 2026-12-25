import type { Profile } from './contract.js'
import { count, record, requireField } from './profile-definitions.js'
import type { Reward } from './rewards.js'
import { whiteEel } from './chase-items.js'

export const oddaRubble = { x: 408, y: 552, radius: 32 } as const
export const recipients = { nessa: 'Nessa', ree: 'Ree' } as const
export type Recipient = keyof typeof recipients
interface Gift { transactionId: string, to: Recipient, afterHauls: number, beforeCrafts: number }
export interface TownLedger {
  rescuedOn?: string
  preference?: Recipient
  gifts: Gift[]
}

const fieldNotes = {
  wisp: 'The first fork shelters the Wisp from the deeper current. Its glow marks the turn home.',
  gutfin: 'A Gutfin flares its fins before it thrashes. Release the reel through the flare.',
  shardback: 'The lower lip of a Shardback plate has no rivet. Hook it from below and pull down.',
  'ember-wisp': 'Dim the lantern in the western pocket. The Ember Wisp flees a fast approach.',
  'white-eel': 'The first white flash marks the pool. On a later excursion, look through the grate opened by the Jaw.',
  'chain-eater': 'The Chain-Eater follows the nearest visible link. Dim light slows the pursuit.',
} as const
export function specimenId(reward: Reward) {
  const source = reward.item.provenance
  if (source.targetId === whiteEel.id) return whiteEel.id
  return source.targetId === 'ember-wisp' ? 'ember-wisp' : source.species
}
export function researchNote(reward: Reward) { return fieldNotes[specimenId(reward)] }

export function forgeOpen(profile: Profile) {
  return Boolean(profile.town?.rescuedOn)
}

export function rescueOdda(profile: Profile, attemptId: string): Profile {
  const { survey } = profile
  if (forgeOpen(profile) || survey?.status !== 'active' || !survey.equipmentLocked || survey.attemptId !== attemptId) return profile
  return { ...profile, town: { gifts: [], ...profile.town, rescuedOn: attemptId } }
}

export function townScrap(profile: Profile, craftIndex = Infinity) {
  let scrap = 0
  for (const gift of profile.town?.gifts ?? []) {
    if (gift.to === 'nessa' && gift.beforeCrafts <= craftIndex) scrap++
  }
  return scrap
}

function surveyRewards(profile: Profile) {
  return profile.rewards.filter(reward => reward.transactionId.startsWith('survey-'))
}

export function unassignedCatches(profile: Profile) {
  const assigned = new Set(profile.town?.gifts.map(g => g.transactionId))
  return surveyRewards(profile).filter(reward => !assigned.has(reward.transactionId))
}

export function assignCatch(profile: Profile, transactionId: string, to: Recipient): Profile {
  requireField(Object.hasOwn(recipients, to), 'Unknown catch recipient')
  const gifts = profile.town?.gifts ?? []
  const previous = gifts.find(g => g.transactionId === transactionId)
  if (previous) {
    requireField(previous.to === to, 'Catch already assigned')
    return profile
  }
  requireField(surveyRewards(profile).some(r => r.transactionId === transactionId), 'Only a banked survey catch can be assigned')
  const gift = { transactionId, to, afterHauls: profile.rewards.length, beforeCrafts: profile.crafting?.operations.length ?? 0 }
  return { ...profile, town: { ...profile.town, gifts: [...gifts, gift] } }
}

export function setTownPreference(profile: Profile, to: Recipient | 'ask'): Profile {
  requireField(to === 'ask' || Object.hasOwn(recipients, to), 'Unknown standing preference')
  if (to === (profile.town?.preference ?? 'ask')) return profile
  const town = { gifts: [], ...profile.town }
  if (to === 'ask') delete town.preference
  else town.preference = to
  return { ...profile, town }
}

export function distributeBulk(profile: Profile): Profile {
  const to = profile.town?.preference, catchRecord = profile.survey?.captures.at(-1)
  if (!to || !catchRecord) return profile
  const haul = new Set([catchRecord.transactionId, catchRecord.echo?.transactionId])
  const assigned = new Set(profile.town?.gifts.map(gift => gift.transactionId))
  const seen = new Set<string>()
  let result = profile
  for (const reward of surveyRewards(profile)) {
    const specimen = specimenId(reward)
    if (haul.has(reward.transactionId) && !assigned.has(reward.transactionId) && seen.has(specimen) &&
        specimen !== 'chain-eater' && reward.item.rarity !== 'Unique') {
      result = assignCatch(result, reward.transactionId, to)
    }
    seen.add(specimen)
  }
  return result
}

export function validateTown(profile: Profile) {
  const town = profile.town
  if (town === undefined) return
  requireField(record(town) && Array.isArray(town.gifts) && town.gifts.length <= profile.rewards.length, 'Invalid town ledger')
  requireField(town.preference === undefined || Object.hasOwn(recipients, town.preference), 'Unknown standing preference')
  if (town.rescuedOn !== undefined) {
    const runs = profile.survey ? [...profile.surveyHistory, profile.survey] : profile.surveyHistory
    requireField(runs.some(run => {
      const prefix = run.id + '/attempt-'
      if (typeof town.rescuedOn !== 'string' || !town.rescuedOn.startsWith(prefix)) return false
      const attempt = Number(town.rescuedOn.slice(prefix.length))
      const last = run.failures + run.captures.length + (run.status === 'active' || run.status === 'retreated' ? 1 : 0)
      return Number.isSafeInteger(attempt) && attempt > 0 && attempt <= last && town.rescuedOn === prefix + attempt
    }), 'Unknown rescue attempt')
  }
  const receipts = new Map(profile.rewards.map((reward, i) => [reward.transactionId, i + 1]))
  const crafts = profile.crafting?.operations ?? []
  const seen = new Set<string>()
  let previousHauls = 0, previousCrafts = 0
  for (const gift of town.gifts) {
    requireField(record(gift) && typeof gift.transactionId === 'string' && gift.transactionId.startsWith('survey-') &&
      Object.hasOwn(recipients, gift.to) && !seen.has(gift.transactionId), 'Invalid town gift')
    const bank = receipts.get(gift.transactionId)
    requireField(bank && count(gift.afterHauls) && bank <= gift.afterHauls && previousHauls <= gift.afterHauls &&
      gift.afterHauls <= profile.rewards.length, 'Unbanked town gift')
    requireField(count(gift.beforeCrafts) && previousCrafts <= gift.beforeCrafts && gift.beforeCrafts <= crafts.length &&
      (crafts[gift.beforeCrafts - 1]?.afterHauls ?? 0) <= gift.afterHauls &&
      gift.afterHauls <= (crafts[gift.beforeCrafts]?.afterHauls ?? Infinity), 'Invalid market sale timing')
    previousHauls = gift.afterHauls
    previousCrafts = gift.beforeCrafts
    seen.add(gift.transactionId)
  }
}

export function squareReturns(profile: Profile) {
  const runs = profile.survey ? [...profile.surveyHistory, profile.survey] : profile.surveyHistory
  const total = runs.reduce((sum, run) => sum + run.captures.length + run.failures, 0)
  const last = runs.slice().reverse().find(run => run.captures.length || run.failures)
  if (!last) return { total, text: 'Nessa has the winch ready for the first descent.' }
  const capture = last.captures.at(-1)
  if (!capture || capture.attempt < last.captures.length + last.failures) {
    const replies = ['Nessa has hung a fresh coil beside the winch.', 'Ree has marked the last turn on the chart.',
      forgeOpen(profile) ? 'Odda is sounding each link for cracks.' : 'Nessa has lit the steps back to the shaft.']
    return { total, text: 'Empty hook. ' + replies[(last.failures - 1) % replies.length] }
  }
  const receiver = profile.town?.gifts.find(gift => gift.transactionId === capture.transactionId)?.to
  return { total, text: receiver ? recipients[receiver] + ' received the latest catch.' : 'The latest haul is waiting by the winch.' }
}
