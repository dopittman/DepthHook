import { practiceParts, type HuntId, type PracticeRig } from './practice.js'

export const contractModifiers = {
  standard: { label: 'Standard', description: 'Normal reel load and haul XP.', load: 0, xp: 0 },
  'heavy-current': { label: 'Heavy current', description: '+3 reel load/s and +5 XP per banked haul.', load: 3, xp: 5 },
} as const
export type ContractModifier = keyof typeof contractModifiers

export const stages: readonly HuntId[] = ['wisp', 'chain-eater', 'gutfin']
export const maxSeed = 0xffffffff

export function requireField(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function validateRig(value: unknown): asserts value is PracticeRig {
  requireField(record(value), 'Missing rig')
  for (const slot of ['hook', 'chain', 'winch'] as const) {
    requireField(practiceParts[slot].some(part => part.id === value[slot]), 'Unknown ' + slot + ' definition')
  }
}
