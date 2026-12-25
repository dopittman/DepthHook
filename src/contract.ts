import { validateOfferings, type DeepOffering } from './deep-offerings.js'
import { validateInputSettings, type InputSettings } from './input-settings.js'
import { validateFieldKit, type FieldKitLedger } from './field-kit.js'
import { suspendMooringJob, validateEndgame, type EndgameLedger } from './mooring-jobs.js'
import { validateChartLedger } from './abyssal-chart.js'
import { validateRecipes, type RigRecipe } from './rig-recipes.js'
import { validateCampaign, campaignStatus, type CampaignLedger } from './expedition-profile.js'
import { validateChase, type ChaseLedger } from './chase-items.js'
import { validateTown, type TownLedger } from './town.js'
import { validateCrafting, type CraftLedger } from './crafting.js'
import { validatePassives } from './passives.js'
import { inventoryItems, rawInventoryItems, validateExchanges, type Exchange } from './token-exchange.js'
import { rollReward, validateReward, applyItems, type Reward, type RewardInput } from './rewards.js'
import { practiceEncounter, type HuntId, type PracticeRig } from './practice.js'
import { validateBuildLoadout, type BuildLoadout, type BuildSlot } from './build-gear.js'
import { starterTuning } from './domain.js'
import { count, maxSeed, record, requireField, validateRig, stages, contractModifiers, type ContractModifier } from './profile-definitions.js'
import { validateSurveyLedger, type Survey } from './survey.js'

export { stages, contractModifiers, type ContractModifier } from './profile-definitions.js'
export { beginSurvey, discoverMooring, dockSurvey, serviceSurvey, severSurvey, endSurvey, lockSurveyEquipment, settleSurvey, type Survey } from './survey.js'

const definition = 'verge-three-targets'

interface Capture {
  species: HuntId
  targetId: string
  attempt: number
  transactionId: string
}

export interface Contract {
  id: string
  definition: string
  modifier?: ContractModifier
  status: 'active' | 'retreated' | 'completed'
  stage: number
  failures: number
  attemptId: string
  seed: number
  initialSeed: number
  rig: PracticeRig
  equipmentLocked: boolean
  captures: Capture[]
}

interface ProfileData {
  contentVersion: 1
  revision: number
  workshopRig?: PracticeRig
  settings: { toggle: boolean, sound: boolean } & InputSettings
  rewards: Reward[]
  equipped: Partial<Record<BuildSlot, string>>
  banked: string[]
  history: Contract[]
  contract: Contract | null
}

interface LegacyProfile extends ProfileData {
  schemaVersion: 2
}

export interface Profile extends ProfileData {
  schemaVersion: 3
  buildLoadout?: BuildLoadout
  rigRecipes?: RigRecipe[]
  offerings?: DeepOffering[]
  fieldKit?: FieldKitLedger
  endgame?: EndgameLedger
  campaign?: CampaignLedger
  chase?: ChaseLedger
  town?: TownLedger
  tutorial?: 'dismissed'
  crafting?: CraftLedger
  passives?: string[]
  exchanges?: Exchange[]
  priedShell?: true
  openPassage?: boolean
  openMoorings?: 'fork-landing'[]
  survey: Survey | null
  surveyHistory: Survey[]
}

export function freshProfile(): Profile {
  return {
    schemaVersion: 3, survey: null, surveyHistory: [], contentVersion: 1, revision: 0,
    settings: { toggle: false, sound: false },
    rewards: [], equipped: {}, banked: [], history: [], contract: null,
  }
}

function attemptFields(id: string, initialSeed: number, attempt: number) {
  return { attemptId: id + '/attempt-' + attempt, seed: (initialSeed + attempt - 1) >>> 0 }
}

function transactionId(id: string, stage: number) {
  return id + '/specimen-' + (stage + 1)
}

function validTarget(target: unknown, species: HuntId) {
  return target === species || target === species + '-deep' || target === species + '-shallow'
}

function validateContract(value: unknown, index: number): asserts value is Contract {
  requireField(record(value) && value.definition === definition, 'Unknown contract definition')
  const id = 'verge-' + (index + 1)
  requireField(value.id === id, 'Invalid contract ID')
  requireField(value.modifier === undefined || (typeof value.modifier === 'string' && Object.hasOwn(contractModifiers, value.modifier)), 'Unknown contract modifier')
  validateRig(value.rig)
  requireField(count(value.initialSeed) && value.initialSeed <= maxSeed, 'Invalid contract seed')
  requireField(count(value.stage) && value.stage <= stages.length && count(value.failures), 'Invalid objective progress')
  const complete = value.stage === stages.length
  requireField(complete ? value.status === 'completed' : value.status === 'active' || value.status === 'retreated', 'Invalid contract status')
  const attempt = value.stage + value.failures + (complete ? 0 : 1)
  requireField(Number.isSafeInteger(attempt), 'Invalid attempt number')
  const expected = attemptFields(id, value.initialSeed, attempt)
  requireField(value.attemptId === expected.attemptId && value.seed === expected.seed, 'Invalid attempt checkpoint')
  requireField(Array.isArray(value.captures) && value.captures.length === value.stage, 'Invalid capture count')
  let previous = 0
  for (const [stage, capture] of value.captures.entries()) {
    const species = stages[stage]
    requireField(record(capture) && capture.species === species && validTarget(capture.targetId, species), 'Unknown captured target')
    requireField(count(capture.attempt) && capture.attempt > previous && capture.attempt <= attempt, 'Invalid capture attempt')
    requireField(capture.transactionId === transactionId(id, stage), 'Invalid capture transaction')
    previous = capture.attempt
  }
  requireField(complete ? previous === attempt : previous < attempt, 'Invalid last capture checkpoint')
}

function validateCheckpoint(value: unknown): void {
  requireField(record(value) && value.contentVersion === 1, 'Unsupported profile or content version')
  requireField(count(value.revision), 'Invalid profile revision')
  requireField(record(value.settings) && typeof value.settings.toggle === 'boolean' && typeof value.settings.sound === 'boolean', 'Invalid settings')
  validateInputSettings(value.settings)
  if (value.workshopRig !== undefined) validateRig(value.workshopRig)
  requireField(Array.isArray(value.history) && Array.isArray(value.banked), 'Missing profile ledger')
  const runs = value.contract === null ? value.history : [...value.history, value.contract]
  requireField(value.schemaVersion === 3 || value.contract !== null || value.history.length === 0, 'Missing current contract')
  const seeds = new Set<number>()
  let bankIndex = 0
  for (const [index, run] of runs.entries()) {
    validateContract(run, index)
    requireField(index === value.history.length || run.status !== 'active', 'Unclosed previous contract')
    requireField(!seeds.has(run.initialSeed), 'Repeated contract seed')
    seeds.add(run.initialSeed)
    for (const capture of run.captures) {
      requireField(value.banked[bankIndex++] === capture.transactionId, 'Specimen ledger does not match captures')
    }
  }
  if (value.schemaVersion !== 3) requireField(value.banked.length === bankIndex, 'Unexpected specimen transaction')
}

function rewardSource(run: Contract, capture: Capture, first: boolean): RewardInput {
  const attempt = attemptFields(run.id, run.initialSeed, capture.attempt)
  const xpBonus = contractModifiers[run.modifier ?? 'standard'].xp
  return { ...(xpBonus ? { xpBonus } : {}), transactionId: capture.transactionId, attemptId: attempt.attemptId, seed: attempt.seed,
    species: capture.species, targetId: capture.targetId, first }
}

function validateInventory(value: Record<string, unknown>) {
  requireField(Array.isArray(value.rewards) && value.rewards.length === (value.banked as string[]).length && record(value.equipped), 'Invalid reward inventory')
  const profile = value as unknown as ProfileData
  let index = 0
  for (const run of [...profile.history, ...(profile.contract ? [profile.contract] : [])]) {
    requireField(typeof run.equipmentLocked === 'boolean', 'Invalid equipment checkpoint')
    for (const capture of run.captures) {
      validateReward(profile.rewards[index], rewardSource(run, capture, index === 0))
      index++
    }
  }
  const inventory = value.schemaVersion === 3 ? inventoryItems(value as unknown as Profile) : profile.rewards.map(r => r.item)
  for (const [slot, id] of Object.entries(value.equipped)) {
    requireField(inventory.some(item => item.id === id && item.slot === slot), 'Invalid equipped item')
  }
  return index
}

export function validateProfile(value: unknown): asserts value is Profile {
  requireField(record(value) && value.schemaVersion === 3, 'Unsupported profile version')
  validateCheckpoint(value)
  requireField(value.tutorial === undefined || value.tutorial === 'dismissed', 'Unknown tutorial setting')
  validateExchanges(value as unknown as Profile)
  if (value.crafting !== undefined) validateCrafting(value as unknown as Profile, rawInventoryItems(value as unknown as Profile))
  const legacyReceipts = validateInventory(value)
  if (value.buildLoadout !== undefined) validateBuildLoadout(value.buildLoadout)
  requireField(value.openPassage === undefined || typeof value.openPassage === 'boolean', 'Invalid passage checkpoint')
  requireField(value.priedShell === undefined || value.priedShell === true, 'Invalid shell checkpoint')
  validateSurveyLedger(value as unknown as Profile, legacyReceipts)
  validatePassives(value as unknown as Profile)
  validateTown(value as unknown as Profile)
  validateChase(value as unknown as Profile)
  const profile = value as unknown as Profile
  validateCampaign(profile)
  validateChartLedger(profile)
  validateEndgame(profile)
  validateFieldKit(profile)
  validateOfferings(profile)
  validateRecipes(profile)
  if ([profile.buildLoadout, ...(profile.rigRecipes ?? []).map(row => row.parts), profile.survey?.loadout, ...profile.surveyHistory.map(s => s.loadout)].some(rig => rig?.winch === 'maw-spring')) {
    requireField(campaignStatus(profile).hasSignature, 'Unearned Maw Spring')
  }
}

// P2.1 saved enough capture provenance to backfill each banked haul exactly once.
export function decodeProfile(value: unknown): Profile {
  if (record(value) && value.schemaVersion === 1) {
    validateCheckpoint(value)
    const legacy = value as unknown as LegacyProfile
    const rewards: Reward[] = []
    const upgrade = (run: Contract): Contract => {
      for (const capture of run.captures) rewards.push(rollReward(rewardSource(run, capture, !rewards.length)))
      return { ...run, equipmentLocked: run.status === 'active' && run.stage === 0 }
    }
    const migrated: LegacyProfile = { ...legacy, schemaVersion: 2, history: legacy.history.map(upgrade),
      contract: legacy.contract && upgrade(legacy.contract), rewards, equipped: {} }
    return decodeProfile(migrated)
  }
  if (record(value) && value.schemaVersion === 2) {
    validateCheckpoint(value)
    validateInventory(value)
    const legacy = value as unknown as LegacyProfile
    const current = legacy.contract
    const closed = current?.status === 'active' ? { ...current, status: 'retreated' as const } : current
    const migrated: Profile = {
      ...legacy, schemaVersion: 3, history: closed ? [...legacy.history, closed] : legacy.history,
      contract: null, surveyHistory: [], survey: null,
      ...(legacy.workshopRig || !closed ? {} : { workshopRig: { ...closed.rig } }),
    }
    validateProfile(migrated)
    return migrated
  }
  validateProfile(value)
  return value
}

export function lockEquipment(profile: Profile): Profile {
  const run = profile.contract
  return run?.status === 'active' && !run.equipmentLocked
    ? { ...profile, contract: { ...run, equipmentLocked: true } } : profile
}

function allowEquipment(profile: Profile) {
  requireField(!profile.campaign?.active, 'Finish the expedition before changing gear')
  requireField(profile.survey?.status !== 'active' || !profile.survey.equipmentLocked, 'This attempt already has a frozen rig')
  requireField(profile.contract?.status !== 'active' || !profile.contract.equipmentLocked, 'This attempt already has a frozen rig')
}

export function equipItem(profile: Profile, id: string): Profile {
  allowEquipment(profile)
  const item = inventoryItems(profile).find(item => item.id === id)
  requireField(item, 'Unknown inventory item')
  return { ...profile, equipped: { ...profile.equipped, [item.slot]: id } }
}

export function unequipSlot(profile: Profile, slot: BuildSlot): Profile {
  allowEquipment(profile)
  const equipped = { ...profile.equipped }
  delete equipped[slot]
  return { ...profile, equipped }
}

export function contractBaseTuning(species: HuntId, rig: PracticeRig, modifier: ContractModifier = 'standard') {
  const tuning = practiceEncounter(species, rig)
  const load = contractModifiers[modifier].load
  if (load) tuning.tensionLoad = (tuning.tensionLoad ?? starterTuning.tensionLoad) + load
  return tuning
}

export function contractTuning(profile: Profile) {
  const c = profile.contract
  requireField(c?.status === 'active', 'No active contract')
  return applyItems(contractBaseTuning(stages[c.stage], c.rig, c.modifier),
    inventoryItems(profile).filter(item => profile.equipped[item.slot] === item.id))
}

export function startContract(profile: Profile, seed: number, rig: PracticeRig, modifier: ContractModifier = 'standard'): Profile {
  if (profile.contract?.status === 'active' || profile.survey || profile.campaign?.active) return profile
  requireField(Object.hasOwn(contractModifiers, modifier), 'Unknown contract modifier')
  validateRig(rig)
  requireField(count(seed) && seed <= maxSeed, 'Invalid contract seed')
  const history = profile.contract ? [...profile.history, profile.contract] : profile.history
  const usedSeeds = new Set(history.map(run => run.initialSeed))
  while (usedSeeds.has(seed)) seed = (seed + 1) >>> 0
  const id = 'verge-' + (history.length + 1)
  return {
    ...suspendMooringJob(profile), history,
    contract: {
      id, definition, modifier, status: 'active', stage: 0, failures: 0, initialSeed: seed,
      ...attemptFields(id, seed, 1), rig: { ...rig }, equipmentLocked: true, captures: [],
    },
  }
}

export function finishAttempt(profile: Profile, attemptId: string, outcome: 'hauled' | 'failed', targetId?: string): Profile {
  const run = profile.contract
  if (run?.status !== 'active' || run.attemptId !== attemptId) return profile
  const attempt = run.stage + run.failures + 1
  const next = attemptFields(run.id, run.initialSeed, attempt + 1)
  if (outcome === 'failed') {
    return { ...profile, contract: { ...run, failures: run.failures + 1, equipmentLocked: false, ...next } }
  }
  requireField(outcome === 'hauled', 'Invalid attempt outcome')
  const species = stages[run.stage]
  const target = targetId ?? species
  requireField(validTarget(target, species), 'Target does not match the objective')
  const capture = { species, targetId: target, attempt, transactionId: transactionId(run.id, run.stage) }
  const stage = run.stage + 1
  const contract: Contract = { ...run, stage, equipmentLocked: false, captures: [...run.captures, capture] }
  if (stage === stages.length) contract.status = 'completed'
  else Object.assign(contract, next)
  const reward = rollReward(rewardSource(run, capture, profile.banked.length === 0))
  return { ...profile, contract, rewards: [...profile.rewards, reward], banked: [...profile.banked, capture.transactionId] }
}

export function retreat(profile: Profile): Profile {
  if (profile.contract?.status !== 'active') return profile
  return { ...profile, contract: { ...profile.contract, status: 'retreated' } }
}
