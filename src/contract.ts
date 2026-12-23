import { practiceParts, type HuntId, type PracticeRig } from './practice.js'

export const stages: readonly HuntId[] = ['wisp', 'chain-eater', 'gutfin']
const definition = 'verge-three-targets'
const maxSeed = 0xffffffff

interface Capture {
  species: HuntId
  targetId: string
  attempt: number
  transactionId: string
}

export interface Contract {
  id: string
  definition: string
  status: 'active' | 'retreated' | 'completed'
  stage: number
  failures: number
  attemptId: string
  seed: number
  initialSeed: number
  rig: PracticeRig
  captures: Capture[]
}

export interface Profile {
  schemaVersion: 1
  contentVersion: 1
  revision: number
  settings: { toggle: boolean, sound: boolean }
  banked: string[]
  history: Contract[]
  contract: Contract | null
}

export function freshProfile(): Profile {
  return {
    schemaVersion: 1, contentVersion: 1, revision: 0,
    settings: { toggle: false, sound: false },
    banked: [], history: [], contract: null,
  }
}

function requireField(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function validateRig(value: unknown): asserts value is PracticeRig {
  requireField(record(value), 'Missing rig')
  for (const slot of ['hook', 'chain', 'winch'] as const) {
    requireField(practiceParts[slot].some(part => part.id === value[slot]), 'Unknown ' + slot + ' definition')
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

export function validateProfile(value: unknown): asserts value is Profile {
  requireField(record(value) && value.schemaVersion === 1 && value.contentVersion === 1, 'Unsupported profile or content version')
  requireField(count(value.revision), 'Invalid profile revision')
  requireField(record(value.settings) && typeof value.settings.toggle === 'boolean' && typeof value.settings.sound === 'boolean', 'Invalid settings')
  requireField(Array.isArray(value.history) && Array.isArray(value.banked), 'Missing profile ledger')
  const runs = value.contract === null ? [] : [...value.history, value.contract]
  requireField(value.contract !== null || value.history.length === 0, 'Missing current contract')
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
  requireField(value.banked.length === bankIndex, 'Unexpected specimen transaction')
}

export function startContract(profile: Profile, seed: number, rig: PracticeRig): Profile {
  if (profile.contract?.status === 'active') return profile
  validateRig(rig)
  requireField(count(seed) && seed <= maxSeed, 'Invalid contract seed')
  const history = profile.contract ? [...profile.history, profile.contract] : profile.history
  const usedSeeds = new Set(history.map(run => run.initialSeed))
  while (usedSeeds.has(seed)) seed = (seed + 1) >>> 0
  const id = 'verge-' + (history.length + 1)
  return {
    ...profile, history,
    contract: {
      id, definition, status: 'active', stage: 0, failures: 0, initialSeed: seed,
      ...attemptFields(id, seed, 1), rig: { ...rig }, captures: [],
    },
  }
}

export function finishAttempt(profile: Profile, attemptId: string, outcome: 'hauled' | 'failed', targetId?: string): Profile {
  const run = profile.contract
  if (run?.status !== 'active' || run.attemptId !== attemptId) return profile
  const attempt = run.stage + run.failures + 1
  const next = attemptFields(run.id, run.initialSeed, attempt + 1)
  if (outcome === 'failed') {
    return { ...profile, contract: { ...run, failures: run.failures + 1, ...next } }
  }
  requireField(outcome === 'hauled', 'Invalid attempt outcome')
  const species = stages[run.stage]
  const target = targetId ?? species
  requireField(validTarget(target, species), 'Target does not match the objective')
  const capture = { species, targetId: target, attempt, transactionId: transactionId(run.id, run.stage) }
  const stage = run.stage + 1
  const contract: Contract = { ...run, stage, captures: [...run.captures, capture] }
  if (stage === stages.length) contract.status = 'completed'
  else Object.assign(contract, next)
  return { ...profile, contract, banked: [...profile.banked, capture.transactionId] }
}

export function retreat(profile: Profile): Profile {
  if (profile.contract?.status !== 'active') return profile
  return { ...profile, contract: { ...profile.contract, status: 'retreated' } }
}
