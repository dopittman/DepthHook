import { starterTuning, type EncounterTuning } from './domain.js'
import { gearAffixes, describeBuildPart, surveyAffixes, surveyBases, surveyPart, surveyStatLabels, surveyUniques, type BuildSlot, type SurveyStat } from './build-gear.js'
import type { HuntId, Slot } from './practice.js'

export interface RewardInput {
  transactionId: string
  attemptId: string
  seed: number
  species: HuntId
  targetId: string
  xpBonus?: number
  first: boolean
}

const yields = {
  wisp: { material: 'Wisp filament', xp: 10, materialCount: 1 },
  gutfin: { material: 'Gutfin scale', xp: 18, materialCount: 2 },
  shardback: { material: 'Shardback plate', xp: 20, materialCount: 2 },
  'chain-eater': { material: 'Chain-Eater tooth', xp: 40, materialCount: 3 },
} satisfies Record<HuntId, { material: string, xp: number, materialCount: number }>

const bases = {
  'salvage-gaff': { name: 'Salvage gaff', slot: 'hook', weight: 4 },
  'verge-cable': { name: 'Verge cable', slot: 'chain', weight: 3 },
  'quickspool': { name: 'Quickspool winch', slot: 'winch', weight: 3 },
  'bite-brake': { name: 'Bite-brake chain', slot: 'chain', weight: 0 },
} as const satisfies Record<string, { name: string, slot: Slot, weight: number }>
type BaseId = keyof typeof bases
const ordinaryBases = ['salvage-gaff', 'verge-cable', 'quickspool'] as const

const statNames = {
  reelSpeed: 'reel speed', reliefRate: 'tension relief/s', safeTension: 'safe tension',
  reach: 'cast reach', penetration: 'penetration', hookPower: 'hook power',
}
type Stat = keyof typeof statNames
export const affixes = {
  swift: { slot: 'winch', stat: 'reelSpeed', min: 1, max: 3 },
  geared: { slot: 'winch', stat: 'reelSpeed', min: 2, max: 4 },
  extended: { slot: 'winch', stat: 'reach', min: 10, max: 40 },
  vented: { slot: 'chain', stat: 'reliefRate', min: 2, max: 6 },
  braced: { slot: 'chain', stat: 'safeTension', min: 2, max: 5 },
  hardened: { slot: 'hook', stat: 'penetration', min: 1, max: 2 },
  barbed: { slot: 'hook', stat: 'hookPower', min: 1, max: 4 },
} as const satisfies Record<string, { slot: Slot, stat: Stat, min: number, max: number }>
type AffixId = keyof typeof affixes
interface Roll { id: AffixId, stat: Stat, value: number }
const affixIds = Object.keys(affixes) as AffixId[]
export const bossRelief = 12

interface LegacyItem {
  id: string
  baseId: BaseId
  name: string
  slot: Slot
  rarity: 'Common' | 'Magic' | 'Unique'
  affixes: Roll[]
  provenance: RewardInput & { version: 1 }
}

interface SurveyItem {
  id: string
  baseId: string
  name: string
  slot: BuildSlot
  rarity: 'Common' | 'Magic' | 'Unique'
  affixes: { id: string, stat: SurveyStat, value: number }[]
  provenance: RewardInput & { version: 2 }
}

export interface Reward {
  transactionId: string
  xp: number
  material: string
  materialCount: number
  bossTokens: number
  item: LegacyItem | SurveyItem
}
export interface FrontierItem extends Omit<SurveyItem,'provenance'> {
  provenance: { version:3, targetId:string, seed:number, transactionId:string, attemptId:string }
}
export type GearItem = Reward['item'] | FrontierItem
export function isSurveyItem(item: GearItem): item is SurveyItem | FrontierItem {
  return item.provenance.version !== 1
}

// Version 1 has an isolated PRNG stream for each capture, independent of scene and render timing.
function lootRandom(source: RewardInput) {
  let state = source.seed >>> 0
  for (const char of JSON.stringify([source.transactionId, source.attemptId, source.species, source.targetId])) {
    state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  }
  return (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return Math.floor((state / 0x100000000) * limit)
  }
}

function rollAffixes(slot: Slot, count: number, random: (limit: number) => number): Roll[] {
  let pool = affixIds.filter(id => affixes[id].slot === slot)
  const rolls: Roll[] = []
  while (rolls.length < count) {
    const id = pool[random(pool.length)]
    const { stat, min, max } = affixes[id]
    rolls.push({ id, stat, value: min + random(max - min + 1) })
    pool = pool.filter(remaining => affixes[remaining].stat !== stat)
  }
  return rolls
}

function rollBase(random: (limit: number) => number): BaseId {
  let ticket = random(ordinaryBases.reduce((sum, id) => sum + bases[id].weight, 0))
  for (const id of ordinaryBases) {
    ticket -= bases[id].weight
    if (ticket < 0) return id
  }
  throw new Error('Empty base drop table')
}

export function rollReward(source: RewardInput): Reward {
  const bossTokens = source.species === 'chain-eater' ? 1 : 0
  const random = lootRandom(source)
  let baseId: BaseId = 'quickspool'
  let rarity: Reward['item']['rarity'] = 'Magic'
  let rolls: Roll[] = [{ id: 'swift', stat: 'reelSpeed', value: 2 }]
  if (!source.first) {
    baseId = rollBase(random)
    const rarityRoll = random(100)
    rarity = rarityRoll < 30 ? 'Common' : 'Magic'
    rolls = rollAffixes(bases[baseId].slot, rarityRoll < 30 ? 0 : rarityRoll < 80 ? 1 : 2, random)
    if (bossTokens && random(100) < 10) {
      baseId = 'bite-brake'
      rarity = 'Unique'
      rolls = []
    }
  }
  const { name, slot } = bases[baseId]
  return {
    transactionId: source.transactionId, ...yields[source.species], xp: yields[source.species].xp + (source.xpBonus ?? 0), bossTokens,
    item: { id: source.transactionId + '/item-1', baseId, name, slot, rarity, affixes: rolls, provenance: { ...source, version: 1 } },
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requireField(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error('Invalid reward ' + message)
}

// Read the recorded outcome and check its source, references, and roll bounds without using the PRNG.
export function validateReward(value: unknown, source: RewardInput): asserts value is Reward {
  validatePayout(value, source)
  const item = value.item
  requireField(record(item) && item.id === source.transactionId + '/item-1' &&
    typeof item.baseId === 'string' && Object.hasOwn(bases, item.baseId), 'item identity')
  const base = bases[item.baseId as BaseId]
  const provenance = item.provenance
  requireField(record(provenance) && provenance.version === 1 && provenance.xpBonus === source.xpBonus &&
    Object.entries(source).every(([key, entry]) => provenance[key] === entry), 'provenance')
  requireField(item.slot === base.slot && item.name === base.name && Array.isArray(item.affixes), 'base')
  const unique = item.baseId === 'bite-brake'
  requireField(unique === (item.rarity === 'Unique') && (!unique || source.species === 'chain-eater'), 'unique source')
  requireField(item.rarity === 'Magic' ? item.affixes.length >= 1 && item.affixes.length <= 2 :
    (item.rarity === 'Common' || unique) && item.affixes.length === 0, 'rarity')
  const used = new Set<Stat>()
  for (const roll of item.affixes) {
    requireField(record(roll) && typeof roll.id === 'string' && Object.hasOwn(affixes, roll.id), 'affix ID')
    const def = affixes[roll.id as AffixId]
    requireField(def.slot === base.slot && roll.stat === def.stat && !used.has(def.stat) &&
      typeof roll.value === 'number' && Number.isInteger(roll.value) && roll.value >= def.min && roll.value <= def.max, 'affix roll')
    used.add(def.stat)
  }
  if (source.first) {
    requireField(item.baseId === 'quickspool' && item.rarity === 'Magic' && item.affixes.length === 1 &&
      item.affixes[0].id === 'swift' && item.affixes[0].value === 2, 'first upgrade')
  }
}

export function describeItem(item: GearItem): string {
  if (isSurveyItem(item)) {
    const rolls = item.affixes.map(roll => {
      const def = gearAffixes.find(affix => affix.id === roll.id)!
      const format = (value: number) => (value > 0 ? '+' : '') + Number(value.toFixed(2))
      return roll.id + ' ' + format(roll.value * def.scale) + ' ' + surveyStatLabels[roll.stat] +
        ' (roll ' + roll.value + ' of ' + def.min + '–' + def.max + ')'
    })
    return [describeBuildPart(item.baseId), ...rolls].join(' · ')
  }
  if (item.baseId === 'bite-brake') return '+' + bossRelief + ' tension relief/s against the Chain-Eater'
  if (!item.affixes.length) return 'Standard ' + item.slot + ' stats'
  return item.affixes.map(roll => '+' + roll.value + ' ' + statNames[roll.stat]).join(', ')
}

export function applyItems(tuning: EncounterTuning, items: readonly GearItem[]): EncounterTuning {
  const result = { ...tuning }
  function add(stat: Stat, value: number) {
    const total = (result[stat] ?? starterTuning[stat]) + value
    result[stat] = stat === 'safeTension' ? Math.min(100, total) : total
  }
  for (const item of items) {
    // Historical cast runs consume their original item rules.
    if (isSurveyItem(item)) continue
    for (const roll of item.affixes) add(roll.stat, roll.value)
    if (item.baseId === 'bite-brake' && tuning.species === 'chain-eater') add('reliefRate', bossRelief)
  }
  return result
}

function validatePayout(value: unknown, source: RewardInput): asserts value is Record<string, unknown> {
  const expected = yields[source.species]
  requireField(record(value) && value.transactionId === source.transactionId && value.xp === expected.xp + (source.xpBonus ?? 0) &&
    value.material === expected.material && value.materialCount === expected.materialCount &&
    value.bossTokens === (source.species === 'chain-eater' ? 1 : 0), 'payout')
}

export function rollSurveyReward(source: RewardInput): Reward {
  const random = lootRandom(source)
  const bossTokens = source.species === 'chain-eater' ? 1 : 0
  let base = surveyPart('quickspool')
  let rarity: SurveyItem['rarity'] = 'Magic'
  let rolls: SurveyItem['affixes'] = [{ id: 'swift', stat: 'reelSpeed', value: 2 }]
  if (!source.first) {
    let ticket = random(surveyBases.reduce((total, part) => total + part.weight!, 0))
    base = surveyBases.find(part => (ticket -= part.weight!) < 0)!
    const rarityRoll = random(100)
    rarity = rarityRoll < 30 ? 'Common' : 'Magic'
    const count = rarityRoll < 30 ? 0 : rarityRoll < 80 ? 1 : 2
    const pool = surveyAffixes.filter(affix => affix.slots.includes(base.slot))
    rolls = []
    for (let i = 0; i < count; i++) {
      const [affix] = pool.splice(random(pool.length), 1)
      rolls.push({ id: affix.id, stat: affix.stat, value: affix.min + random(affix.max - affix.min + 1) })
    }
    if (bossTokens && random(100) < 10) {
      base = surveyUniques[random(surveyUniques.length)]
      rarity = 'Unique'
      rolls = []
    }
  }
  return { transactionId: source.transactionId, ...yields[source.species],
    xp: yields[source.species].xp + (source.xpBonus ?? 0), bossTokens,
    item: { id: source.transactionId + '/item-1', baseId: base.id, name: base.name, slot: base.slot,
      rarity, affixes: rolls, provenance: { ...source, version: 2 } } }
}

export function validateSurveyReward(value: unknown, source: RewardInput): asserts value is Reward {
  validatePayout(value, source)
  const item = value.item
  requireField(record(item) && record(item.provenance), 'survey item')
  const provenance = item.provenance
  if (provenance.version === 1) return validateReward(value, source)
  requireField(provenance.version === 2 && provenance.xpBonus === source.xpBonus &&
    Object.entries(source).every(([key, entry]) => provenance[key] === entry), 'provenance')
  const base = [...surveyBases, ...surveyUniques].find(part => part.id === item.baseId)
  requireField(base && item.slot === base.slot && item.name === base.name &&
    item.id === source.transactionId + '/item-1' && Array.isArray(item.affixes), 'base')
  requireField(Boolean(base.rule) === (item.rarity === 'Unique') && (!base.rule || source.species === 'chain-eater'), 'unique source')
  requireField(item.rarity === 'Magic' ? item.affixes.length >= 1 && item.affixes.length <= 2 :
    (item.rarity === 'Common' || base.rule) && item.affixes.length === 0, 'rarity')
  const used = new Set<SurveyStat>()
  for (const roll of item.affixes) {
    requireField(record(roll), 'affix roll')
    const affix = surveyAffixes.find(def => def.id === roll.id)
    requireField(affix && affix.slots.includes(base.slot) && roll.stat === affix.stat && !used.has(affix.stat) &&
      typeof roll.value === 'number' && Number.isInteger(roll.value) && roll.value >= affix.min && roll.value <= affix.max, 'affix roll')
    used.add(affix.stat)
  }
  if (source.first) requireField(item.baseId === 'quickspool' && item.rarity === 'Magic' &&
    item.affixes.length === 1 && item.affixes[0].id === 'swift' && item.affixes[0].value === 2, 'first upgrade')
}
