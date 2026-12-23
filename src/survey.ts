import { fullLantern, isLanternState, type LanternState } from './lantern.js'
import { emberWisp, verge, vergeMooring } from './cavern.js'
import type { Profile } from './contract.js'
import type { DiveBank } from './dive.js'
import type { Point } from './domain.js'
import { starterRig, type HuntId, type PracticeRig } from './practice.js'
import { contractModifiers, count, maxSeed, record, requireField, stages, validateRig, type ContractModifier } from './profile-definitions.js'
import { rollReward, validateReward, type RewardInput } from './rewards.js'

interface BankedCatch {
  bank?: DiveBank
  targetId: string
  species: HuntId
  transactionId: string
  attempt: number
  integrity: number
}

export interface Survey {
  id: string
  seed: number
  origin: Point
  integrity: number
  lantern?: LanternState
  serviceAttempt?: number
  targets: HuntId[]
  captures: BankedCatch[]
  failures: number
  attemptId: string
  rig: PracticeRig
  modifier: ContractModifier
  equipmentLocked: boolean
  status: 'active' | 'completed' | 'retreated' | 'severed'
}

function surveyAttempt(id: string, attempt: number) { return id + '/attempt-' + attempt }
function receipt(id: string, target: string) { return id + '/catch-' + target }

function source(survey: Survey, capture: BankedCatch, first: boolean): RewardInput {
  const xpBonus = contractModifiers[survey.modifier].xp + (capture.targetId === emberWisp.id ? 6 : 0)
  return {
    transactionId: capture.transactionId, attemptId: surveyAttempt(survey.id, capture.attempt),
    seed: survey.seed, species: capture.species, targetId: capture.targetId, first,
    ...(xpBonus ? { xpBonus } : {}),
  }
}

function validIntegrity(integrity: unknown, previous: number): integrity is number {
  return typeof integrity === 'number' && Number.isFinite(integrity) && integrity > 0 && integrity <= previous
}

function objectivesMet(captures: readonly BankedCatch[]) {
  return stages.every(species => captures.some(capture => capture.species === species))
}

function originFor(profile: Profile, bank: DiveBank): Point {
  if (bank === 'town') return { ...verge.origin }
  requireField(bank === vergeMooring.id && profile.openMoorings?.includes(vergeMooring.id), 'Reach Fork Landing before using it')
  return { x: vergeMooring.x, y: vergeMooring.y }
}

export function discoverMooring(profile: Profile, attemptId: string): Profile {
  const survey = profile.survey
  if (survey?.status !== 'active' || !survey.equipmentLocked || survey.attemptId !== attemptId ||
      profile.openMoorings?.includes(vergeMooring.id)) return profile
  return { ...profile, openMoorings: [vergeMooring.id] }
}

function savedLantern(survey: Survey, state?: LanternState) {
  if (!state) return survey.lantern
  requireField(isLanternState(state) && state.serviceUsed === (survey.serviceAttempt !== undefined) &&
    state.fuel <= (survey.lantern?.fuel ?? 100), 'Invalid lantern checkpoint')
  return { fuel: state.fuel, dimmed: state.dimmed, serviceUsed: state.serviceUsed }
}

export function dockSurvey(profile: Profile, attemptId: string, state?: LanternState): Profile {
  const survey = profile.survey
  if (survey?.status !== 'active' || !survey.equipmentLocked || survey.attemptId !== attemptId) return profile
  const origin = originFor(profile, vergeMooring.id)
  if (survey.origin.x === origin.x && survey.origin.y === origin.y) return profile
  return { ...profile, survey: { ...survey, origin, lantern: savedLantern(survey, state) } }
}

export function serviceSurvey(profile: Profile, attemptId: string, dimmed: boolean): Profile {
  const survey = profile.survey
  if (survey?.status !== 'active' || !survey.equipmentLocked || survey.attemptId !== attemptId ||
      survey.serviceAttempt !== undefined) return profile
  requireField(typeof dimmed === 'boolean', 'Invalid lantern setting')
  const origin = originFor(profile, vergeMooring.id)
  return { ...profile, survey: { ...survey, origin, integrity: 100,
    serviceAttempt: survey.captures.length + survey.failures + 1,
    lantern: { fuel: 100, dimmed, serviceUsed: true },
  } }
}

export function beginSurvey(profile: Profile, seed: number, rig = profile.workshopRig ?? starterRig, modifier: ContractModifier = 'standard', start: DiveBank = 'town'): Profile {
  if (profile.survey?.status === 'active') return profile
  requireField(profile.contract?.status !== 'active', 'Finish the active cast contract first')
  requireField(count(seed) && seed <= maxSeed, 'Invalid survey seed')
  requireField(Object.hasOwn(contractModifiers, modifier), 'Unknown survey modifier')
  validateRig(rig)
  const surveyHistory = profile.survey ? [...profile.surveyHistory, profile.survey] : profile.surveyHistory
  const usedSeeds = new Set(surveyHistory.map(survey => survey.seed))
  while (usedSeeds.has(seed)) seed = (seed + 1) >>> 0
  const id = 'survey-' + (surveyHistory.length + 1)
  return {
    ...profile, surveyHistory,
    survey: {
      id, seed, origin: originFor(profile, start), integrity: 100, lantern: fullLantern(), targets: [...stages], captures: [],
      failures: 0, attemptId: surveyAttempt(id, 1), rig: { ...rig }, modifier, equipmentLocked: true, status: 'active',
    },
  }
}

export function lockSurveyEquipment(profile: Profile): Profile {
  const survey = profile.survey
  return survey?.status === 'active' && !survey.equipmentLocked
    ? { ...profile, survey: { ...survey, equipmentLocked: true } } : profile
}

export function settleSurvey(profile: Profile, attemptId: string, outcome: 'hauled' | 'failed', targetId?: string, integrity?: number, bank?: DiveBank, state?: LanternState): Profile {
  const survey = profile.survey
  if (survey?.status !== 'active' || survey.attemptId !== attemptId) return profile
  const attempt = survey.captures.length + survey.failures + 1
  const nextId = surveyAttempt(survey.id, attempt + 1)
  if (outcome === 'failed') {
    // The next excursion starts at the last bank, including its remaining integrity.
    return { ...profile, survey: { ...survey, failures: survey.failures + 1, equipmentLocked: false, attemptId: nextId } }
  }
  requireField(outcome === 'hauled', 'Unknown survey outcome')
  const target = [...verge.creatures, emberWisp].find(creature => creature.id === targetId)
  requireField(target, 'Unknown survey catch')
  if (survey.captures.some(capture => capture.targetId === targetId)) return profile
  requireField(validIntegrity(integrity, survey.integrity), 'Invalid banked chain integrity')
  const destination = bank ?? (survey.origin.x === vergeMooring.x && survey.origin.y === vergeMooring.y ? vergeMooring.id : 'town')
  const origin = originFor(profile, destination)
  const capture = {
    bank: destination, targetId: target.id, species: target.species, transactionId: receipt(survey.id, target.id), attempt, integrity,
  }
  const captures = [...survey.captures, capture]
  const completed = objectivesMet(captures)
  const reward = rollReward(source(survey, capture, profile.banked.length === 0))
  return {
    ...profile, rewards: [...profile.rewards, reward], banked: [...profile.banked, capture.transactionId],
    survey: {
      ...survey, captures, integrity, origin, lantern: savedLantern(survey, state), equipmentLocked: false, attemptId: completed ? attemptId : nextId,
      status: completed ? 'completed' : 'active',
    },
  }
}

export function severSurvey(profile: Profile, attemptId: string): Profile {
  const survey = profile.survey
  if (survey?.status !== 'active' || !survey.equipmentLocked || survey.attemptId !== attemptId) return profile
  return { ...profile, survey: { ...survey, status: 'severed', equipmentLocked: false, failures: survey.failures + 1 } }
}

export function endSurvey(profile: Profile): Profile {
  const survey = profile.survey
  return survey?.status === 'active'
    ? { ...profile, survey: { ...survey, status: 'retreated', equipmentLocked: false } } : profile
}

export function validateSurveyLedger(profile: Profile, bankIndex: number) {
  requireField(profile.openMoorings === undefined || (Array.isArray(profile.openMoorings) &&
    profile.openMoorings.length <= 1 && profile.openMoorings.every(id => id === vergeMooring.id)), 'Unknown open mooring')
  requireField(Array.isArray(profile.surveyHistory), 'Missing survey history')
  requireField(profile.survey !== null || profile.surveyHistory.length === 0, 'Missing current survey')
  requireField(profile.survey === null || profile.contract?.status !== 'active', 'Overlapping survey and cast attempt')
  const surveys = profile.survey === null ? [] : [...profile.surveyHistory, profile.survey]
  const seeds = new Set<number>()
  for (const [index, survey] of surveys.entries()) {
    requireField(record(survey) && survey.id === 'survey-' + (index + 1), 'Invalid survey ID')
    requireField(count(survey.seed) && survey.seed <= maxSeed && !seeds.has(survey.seed), 'Invalid survey seed')
    seeds.add(survey.seed)
    requireField(record(survey.origin) && ((survey.origin.x === verge.origin.x && survey.origin.y === verge.origin.y) ||
      (profile.openMoorings?.includes(vergeMooring.id) && survey.origin.x === vergeMooring.x &&
        survey.origin.y === vergeMooring.y)), 'Unknown survey origin')
    validateRig(survey.rig)
    requireField(Object.hasOwn(contractModifiers, survey.modifier) && typeof survey.equipmentLocked === 'boolean', 'Invalid survey equipment')
    requireField(Array.isArray(survey.targets) && survey.targets.length === stages.length &&
      stages.every(species => survey.targets.includes(species)), 'Unknown survey objectives')
    requireField(Array.isArray(survey.captures) && count(survey.failures), 'Missing survey progress')
    requireField(survey.lantern === undefined || isLanternState(survey.lantern), 'Invalid saved lantern')
    const serviced = survey.serviceAttempt
    requireField(serviced === undefined || (count(serviced) && serviced > 0 && profile.openMoorings?.includes(vergeMooring.id)), 'Invalid service attempt')
    requireField((survey.lantern?.serviceUsed ?? false) === (serviced !== undefined), 'Invalid mooring service record')
    const seen = new Set<string>()
    const speciesSeen = new Set<HuntId>()
    let previousAttempt = 0
    let previousIntegrity = 100
    for (const capture of survey.captures) {
      requireField(!stages.every(species => speciesSeen.has(species)), 'Catch after survey completion')
      requireField(record(capture) && !seen.has(capture.targetId) &&
        [...verge.creatures, emberWisp].some(target => target.id === capture.targetId && target.species === capture.species), 'Invalid survey catch')
      requireField(capture.bank === undefined || capture.bank === 'town' ||
        (capture.bank === vergeMooring.id && profile.openMoorings?.includes(vergeMooring.id)), 'Unknown survey bank')
      seen.add(capture.targetId)
      requireField(count(capture.attempt) && capture.attempt > previousAttempt, 'Invalid survey capture attempt')
      speciesSeen.add(capture.species)
      if (serviced !== undefined && previousAttempt < serviced && serviced <= capture.attempt) previousIntegrity = 100
      previousAttempt = capture.attempt
      requireField(validIntegrity(capture.integrity, previousIntegrity), 'Invalid banked chain integrity')
      previousIntegrity = capture.integrity
      requireField(capture.transactionId === receipt(survey.id, capture.targetId) &&
        profile.banked[bankIndex] === capture.transactionId, 'Invalid survey receipt')
      validateReward(profile.rewards[bankIndex], source(survey, capture, bankIndex === 0))
      bankIndex++
    }
    const complete = objectivesMet(survey.captures)
    const severed = survey.status === 'severed'
    requireField(!severed || survey.failures > 0, 'Missing final chain break')
    const attempt = survey.captures.length + survey.failures + (complete || severed ? 0 : 1)
    requireField(count(attempt) && survey.attemptId === surveyAttempt(survey.id, attempt) &&
      (complete ? previousAttempt === attempt : previousAttempt < attempt), 'Invalid survey attempt')
    requireField(serviced === undefined || serviced <= attempt, 'Mooring service belongs to a future attempt')
    if (serviced !== undefined && serviced > previousAttempt) previousIntegrity = 100
    requireField(survey.integrity === previousIntegrity, 'Invalid survey integrity checkpoint')
    requireField(complete ? survey.status === 'completed' : survey.status === 'active' || survey.status === 'retreated' || severed, 'Invalid survey status')
    requireField(survey.status === 'active' ? index === profile.surveyHistory.length : !survey.equipmentLocked, 'Invalid survey checkpoint')
  }
  requireField(bankIndex === profile.banked.length, 'Unexpected specimen transaction')
}
