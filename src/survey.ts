import { salvageNewCommons } from './crafting.js'
import { frontierUniques } from './frontier-gear.js'
import { suspendMooringJob } from './mooring-jobs.js'
import { whiteEel, canBankWhiteEel, hasCandle } from './chase-items.js'
import { distributeBulk } from './town.js'
import { inventoryItems, rawInventoryItems } from './token-exchange.js'
import { orderUnlocked, satisfiesObjective, vergeOrders, type Order } from './verge-orders.js'
import { validateBuildLoadout, type BuildLoadout } from './build-gear.js'
import { fullLantern, isLanternState, type LanternState } from './lantern.js'
import { emberWisp, verge, vergeMooring } from './cavern.js'
import type { Profile } from './contract.js'
import type { DiveBank } from './dive.js'
import type { Point } from './domain.js'
import { starterRig, type HuntId, type PracticeRig } from './practice.js'
import { contractModifiers, count, maxSeed, record, requireField, stages, validateRig, type ContractModifier } from './profile-definitions.js'
import { rollSurveyReward, validateSurveyReward, type RewardInput } from './rewards.js'

interface Specimen {
  targetId: string
  species: HuntId
  transactionId: string
}

interface BankedCatch extends Specimen {
  echo?: Specimen
  recoveryItem?: string
  echoCoreItem?: string
  bank?: DiveBank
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
  rulesVersion?: 2
  order?: Order
  targets: HuntId[]
  captures: BankedCatch[]
  failures: number
  attemptId: string
  loadout?: BuildLoadout
  rig: PracticeRig
  modifier: ContractModifier
  equipmentLocked: boolean
  status: 'active' | 'completed' | 'retreated' | 'severed'
}

function surveyAttempt(id: string, attempt: number) { return id + '/attempt-' + attempt }
function receipt(id: string, target: string) { return id + '/catch-' + target }

function source(survey: Survey, capture: Specimen, first: boolean, attempt: number): RewardInput {
  const xpBonus = contractModifiers[survey.modifier].xp + (capture.targetId === emberWisp.id ? 6 : 0)
  return {
    transactionId: capture.transactionId, attemptId: surveyAttempt(survey.id, attempt),
    seed: survey.seed, species: capture.species, targetId: capture.targetId, first,
    ...(xpBonus ? { xpBonus } : {}),
  }
}

function validIntegrity(integrity: unknown, previous: number): integrity is number {
  return typeof integrity === 'number' && Number.isFinite(integrity) && integrity > 0 && integrity <= previous
}

export function caughtSpecimens(captures: readonly BankedCatch[]): Specimen[] {
  return captures.flatMap(capture => capture.echo ? [capture, capture.echo] : [capture])
}

function bankIntegrityLimit(previous: number, species: HuntId, baseId?: string) {
  const rules = frontierUniques.find(part => part.id === baseId)?.rule ?? 0
  if ((baseId === 'maw-coil' || (rules & 4)) && species === 'shardback') return Math.min(100, previous + 15)
  if (baseId === 'last-light' || (rules & 8)) return Math.max(1, previous)
  return previous
}

function objectivesMet(survey: Survey, captures: readonly BankedCatch[]) {
  const banked = caughtSpecimens(captures)
  return survey.targets.every(species => banked.some(capture => satisfiesObjective(survey.order, species, capture)))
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

export function nextSurveySeed(profile: Profile, seed: number) {
  requireField(count(seed) && seed <= maxSeed, 'Invalid survey seed')
  const used = new Set(profile.surveyHistory.map(s => s.seed))
  if (profile.survey) used.add(profile.survey.seed)
  while (used.has(seed)) seed = (seed + 1) >>> 0
  return seed
}

export function beginSurvey(profile: Profile, seed: number, rig = profile.workshopRig ?? starterRig, modifier: ContractModifier = 'standard', start: DiveBank = 'town', order: Order = 'survey'): Profile {
  if (profile.survey?.status === 'active') return profile
  requireField(!profile.campaign?.active, 'Finish the active expedition first')
  requireField(profile.contract?.status !== 'active', 'Finish the active cast contract first')
  requireField(count(seed) && seed <= maxSeed, 'Invalid survey seed')
  requireField(Object.hasOwn(contractModifiers, modifier), 'Unknown survey modifier')
  requireField(Object.hasOwn(vergeOrders, order) && orderUnlocked(profile, order), 'Order unavailable')
  validateRig(rig)
  const surveyHistory = profile.survey ? [...profile.surveyHistory, profile.survey] : profile.surveyHistory
  seed = nextSurveySeed(profile, seed)
  const id = 'survey-' + (surveyHistory.length + 1)
  return {
    ...suspendMooringJob(profile), surveyHistory,
    survey: {
      id, seed, origin: originFor(profile, start), integrity: 100, lantern: fullLantern(), rulesVersion: 2, order, targets: [...vergeOrders[order].targets], captures: [],
      ...(profile.buildLoadout && { loadout: { ...profile.buildLoadout } }),
      failures: 0, attemptId: surveyAttempt(id, 1), rig: { ...rig }, modifier, equipmentLocked: true, status: 'active',
    },
  }
}

export function lockSurveyEquipment(profile: Profile): Profile {
  const survey = profile.survey
  return survey?.status === 'active' && !survey.equipmentLocked
    ? { ...profile, survey: { ...survey, equipmentLocked: true } } : profile
}

export function settleSurvey(profile: Profile, attemptId: string, outcome: 'hauled' | 'failed', targetId?: string, integrity?: number, bank?: DiveBank, state?: LanternState, echoTargetId?: string): Profile {
  const survey = profile.survey
  if (survey?.status !== 'active' || survey.attemptId !== attemptId) return profile
  const attempt = survey.captures.length + survey.failures + 1
  const nextId = surveyAttempt(survey.id, attempt + 1)
  if (outcome === 'failed') {
    // The next excursion starts at the last bank, including its remaining integrity.
    return { ...profile, survey: { ...survey, failures: survey.failures + 1, equipmentLocked: false, attemptId: nextId } }
  }
  requireField(outcome === 'hauled', 'Unknown survey outcome')
  const target = [...verge.creatures, emberWisp, whiteEel].find(creature => creature.id === targetId)
  requireField(target, 'Unknown survey catch')
  const alreadyBanked = caughtSpecimens(survey.captures)
  if (alreadyBanked.some(capture => capture.targetId === targetId)) return profile
  // A unique may recover wear during a pull. Preserve the item reference when
  // the receipt exceeds the previous bank, including after later gear swaps.
  const recovery = typeof integrity === 'number' && integrity > survey.integrity ? inventoryItems(profile).find(item =>
    profile.equipped[item.slot] === item.id && bankIntegrityLimit(survey.integrity, target.species, item.baseId) >= integrity) : undefined
  requireField(validIntegrity(integrity, bankIntegrityLimit(survey.integrity, target.species, recovery?.baseId)), 'Invalid banked chain integrity')
  const destination = bank ?? (survey.origin.x === vergeMooring.x && survey.origin.y === vergeMooring.y ? vergeMooring.id : 'town')
  const origin = originFor(profile, destination)
  const capture: BankedCatch = {
    ...(recovery && { recoveryItem: recovery.id }),
    bank: destination, targetId: target.id, species: target.species, transactionId: receipt(survey.id, target.id), attempt, integrity,
  }
  if (echoTargetId !== undefined) {
    const core = profile.rewards.find(r => r.item.id === profile.equipped.core)?.item
    requireField((core?.baseId ?? survey.loadout?.core) === 'hollow-core', 'A spectral core is required for an echo')
    if (core) capture.echoCoreItem = core.id
    const echo = [...verge.creatures, emberWisp, whiteEel].find(candidate => candidate.id === echoTargetId)
    requireField(echo?.species === 'wisp' && echo.id !== targetId &&
      !alreadyBanked.some(entry => entry.targetId === echo.id), 'Invalid echo catch')
    capture.echo = { targetId: echo.id, species: echo.species, transactionId: receipt(survey.id, echo.id) }
  }
  if (target.id === whiteEel.id) requireField(!hasCandle(profile) && canBankWhiteEel(profile, survey.id, attempt), 'White Eel is unavailable')
  const captures = [...survey.captures, capture]
  const completed = objectivesMet(survey, captures)
  const rewards = caughtSpecimens([capture]).map((entry, i) =>
    rollSurveyReward(source(survey, entry, i === 0 && profile.banked.length === 0, attempt)))
  return salvageNewCommons(distributeBulk({
    ...profile, rewards: [...profile.rewards, ...rewards], banked: [...profile.banked, ...rewards.map(r => r.transactionId)],
    survey: {
      ...survey, captures, integrity, origin, lantern: savedLantern(survey, state), equipmentLocked: false, attemptId: completed ? attemptId : nextId,
      status: completed ? 'completed' : 'active',
    },
  }),rewards.map(reward=>reward.item.id))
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
    if (survey.loadout !== undefined) validateBuildLoadout(survey.loadout)
    requireField(Object.hasOwn(contractModifiers, survey.modifier) && typeof survey.equipmentLocked === 'boolean', 'Invalid survey equipment')
    requireField(survey.rulesVersion === undefined ? survey.order === undefined : survey.rulesVersion === 2 && Object.hasOwn(vergeOrders, survey.order!), 'Unknown survey rules')
    if (survey.order === 'elite' || survey.order === 'boss') {
      const source = survey.order === 'elite' ? 'wisp' : 'chain-eater'
      requireField(profile.rewards.slice(0, bankIndex).some(r => r.item.provenance.species === source), 'Order unlock missing')
    }
    const objectives = survey.order ? vergeOrders[survey.order].targets : stages
    requireField(Array.isArray(survey.targets) && survey.targets.length === objectives.length &&
      objectives.every(species => survey.targets.includes(species)), 'Unknown survey objectives')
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
      requireField(!objectives.every(species => speciesSeen.has(species)), 'Catch after survey completion')
      requireField(record(capture), 'Invalid survey catch')
      requireField(capture.bank === undefined || capture.bank === 'town' ||
        (capture.bank === vergeMooring.id && profile.openMoorings?.includes(vergeMooring.id)), 'Unknown survey bank')
      requireField(count(capture.attempt) && capture.attempt > previousAttempt, 'Invalid survey capture attempt')
      if (serviced !== undefined && previousAttempt < serviced && serviced <= capture.attempt) previousIntegrity = 100
      previousAttempt = capture.attempt
      let limit = previousIntegrity
      if (capture.recoveryItem !== undefined) {
        const part = rawInventoryItems(profile, bankIndex).find(item => item.id === capture.recoveryItem)
        requireField(part, 'Invalid recovery item')
        limit = bankIntegrityLimit(limit, capture.species, part.baseId)
        requireField(limit > previousIntegrity, 'Incompatible recovery item')
      }
      requireField(validIntegrity(capture.integrity, limit), 'Invalid banked chain integrity')
      previousIntegrity = capture.integrity
      requireField(capture.echo === undefined || (record(capture.echo) && capture.echo.species === 'wisp'), 'Invalid echo specimen')
      if (capture.echo) {
        if (capture.echoCoreItem) {
          const index = profile.rewards.findIndex(r => r.item.id === capture.echoCoreItem && r.item.baseId === 'hollow-core')
          requireField(index >= 0 && index < bankIndex, 'Invalid spectral core receipt')
        } else requireField(survey.loadout?.core === 'hollow-core', 'Missing spectral core fitting')
      }
      for (const entry of caughtSpecimens([capture])) {
        requireField(!seen.has(entry.targetId) && [...verge.creatures, emberWisp, whiteEel].some(target =>
          target.id === entry.targetId && target.species === entry.species), 'Invalid survey catch')
        requireField(entry.transactionId === receipt(survey.id, entry.targetId) &&
          profile.banked[bankIndex] === entry.transactionId, 'Invalid survey receipt')
        validateSurveyReward(profile.rewards[bankIndex], source(survey, entry, bankIndex === 0, capture.attempt))
        seen.add(entry.targetId)
        if (satisfiesObjective(survey.order, entry.species, entry)) speciesSeen.add(entry.species)
        bankIndex++
      }
    }
    const complete = objectivesMet(survey, survey.captures)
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
