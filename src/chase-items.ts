import type { Profile } from './contract.js'
import type { DiveSnapshot } from './dive.js'
import { count, record, requireField } from './profile-definitions.js'

export const whiteEel = { id: 'white-eel', species: 'gutfin', x: 360, y: 408, radius: 15 } as const
export const eelPool = { x: 360, y: 268 } as const
export interface ChaseLedger {
  sighting?: { surveyId: string, attempt: number }
  grateAfterHauls?: number
  candleFitted?: true
}
export interface ChaseLoadout {
  jaw: boolean
  grateOpen: boolean
  eel: 'unseen' | 'sighted' | 'returning' | 'caught'
  candle: boolean
}
export const hasJaw = (profile: Profile) => profile.rewards.some(r => r.item.provenance.species === 'chain-eater')
export const hasCandle = (profile: Profile) => profile.rewards.some(r => r.item.provenance.targetId === whiteEel.id)

function afterSighting(profile: Profile, surveyId: string, attempt: number) {
  const seen = profile.chase?.sighting
  if (!seen) return false
  if (surveyId === seen.surveyId) return attempt > seen.attempt
  const surveys = [...profile.surveyHistory, profile.survey]
  const previous = surveys.findIndex(s => s?.id === seen.surveyId)
  return previous >= 0 && surveys.findIndex(s => s?.id === surveyId) > previous
}
export function canBankWhiteEel(profile: Profile, surveyId: string, attempt: number) {
  return profile.chase?.grateAfterHauls !== undefined && afterSighting(profile, surveyId, attempt)
}
export function chaseLoadout(profile: Profile): ChaseLoadout {
  const survey = profile.survey
  const attempt = survey ? survey.captures.length + survey.failures + 1 : 0
  const eel = hasCandle(profile) ? 'caught' : !profile.chase?.sighting ? 'unseen' :
    survey && afterSighting(profile, survey.id, attempt) ? 'returning' : 'sighted'
  return { jaw: hasJaw(profile), grateOpen: profile.chase?.grateAfterHauls !== undefined,
    eel, candle: Boolean(profile.chase?.candleFitted) }
}
export function validateChase(profile: Profile) {
  const ledger = profile.chase
  if (ledger !== undefined) {
    requireField(record(ledger) && Object.keys(ledger).every(key => ['sighting', 'grateAfterHauls', 'candleFitted'].includes(key)), 'Invalid chase ledger')
    if (ledger.sighting !== undefined) {
      const seen = ledger.sighting
      requireField(record(seen) && count(seen.attempt) && seen.attempt > 0, 'Invalid White Eel sighting')
      const survey = [...profile.surveyHistory, profile.survey].find(s => s?.id === seen.surveyId)
      requireField(survey?.rulesVersion === 2 && seen.attempt <= Number(survey.attemptId.split('/attempt-')[1]), 'Invalid sighting excursion')
    }
    if (ledger.grateAfterHauls !== undefined) {
      requireField(count(ledger.grateAfterHauls) && ledger.grateAfterHauls <= profile.rewards.length &&
        profile.rewards.slice(0, ledger.grateAfterHauls).some(r => r.item.provenance.species === 'chain-eater'), 'Grate requires the earned Jaw')
    }
    requireField(ledger.candleFitted === undefined || (ledger.candleFitted === true && hasCandle(profile)), 'Unearned candle')
  }
  const rewards = profile.rewards.filter(r => r.item.provenance.targetId === whiteEel.id)
  requireField(rewards.length <= 1, 'White Eel already banked')
  if (rewards.length) {
    const source = rewards[0].item.provenance
    const [surveyId, attempt] = source.attemptId.split('/attempt-')
    requireField(canBankWhiteEel(profile, surveyId, Number(attempt)) &&
      typeof ledger?.grateAfterHauls === 'number' && profile.rewards.indexOf(rewards[0]) >= ledger.grateAfterHauls, 'White Eel requires a previous sighting and opened grate')
  }
}

export function chaseCheckpoint(profile: Profile, attemptId: string, snapshot: DiveSnapshot): Profile {
  const survey = profile.survey, state = snapshot.chaseItems
  if (!state || survey?.status !== 'active' || !survey.equipmentLocked || survey.rulesVersion !== 2 || survey.attemptId !== attemptId) return profile
  let ledger = profile.chase
  if (state.eelSighted && !ledger?.sighting) {
    ledger = { ...ledger, sighting: { surveyId: survey.id, attempt: survey.captures.length + survey.failures + 1 } }
  }
  if (state.grateOpen && ledger?.grateAfterHauls === undefined && hasJaw(profile)) {
    ledger = { ...ledger, grateAfterHauls: profile.rewards.length }
  }
  return ledger === profile.chase ? profile : { ...profile, chase: ledger }
}
export function fitCandle(profile: Profile, equipped: boolean): Profile {
  requireField(profile.survey?.status !== 'active' && profile.contract?.status !== 'active', 'Return to town to change lanterns')
  requireField(!equipped || hasCandle(profile), 'Haul the White Eel to earn its candle')
  if (Boolean(profile.chase?.candleFitted) === equipped) return profile
  const chase = { ...profile.chase }
  if (equipped) chase.candleFitted = true
  else delete chase.candleFitted
  return { ...profile, chase }
}
