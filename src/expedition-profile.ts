import { frontierUniques, patternPrice, patternSources, type PatternReceipt } from './frontier-gear.js'
import { regionalKitCheckpoint, type RegionalKitLoadout } from './field-kit.js'
import type { ChartModifier } from './chart-rules.js'
import { suspendMooringJob } from './mooring-jobs.js'
import type { Profile } from './contract.js'
import { allOrders, regionForOrder, expeditionComplete, type BargainChoice, type ExpeditionBank, type ExpeditionOrder, type ExpeditionTarget } from './campaign-content.js'
import { applyPassives } from './passives.js'
import { surveyRigTuning } from './dive-rig.js'
import { baseDiveRig, type DiveTuning } from './dive-params.js'
import { starterRig } from './practice.js'
import { count, maxSeed, record, requireField } from './profile-definitions.js'
import { inventoryItems } from './token-exchange.js'

export interface CampaignRun {
  id: string
  order: ExpeditionOrder
  seed: number
  start: ExpeditionBank
  bank: ExpeditionBank
  kit?: RegionalKitLoadout
  fieldNote?: true
  fittingAfterHauls?: number
  mooringFound?: true
  chart?: ChartModifier[]
  bargain?: BargainChoice
  banked: ExpeditionTarget[]
  integrity: number
  tuning: DiveTuning
}
export interface CampaignLedger {
  active?: CampaignRun
  history: (CampaignRun & { outcome: 'completed' | 'retreated' | 'broken' })[]
  patterns?: PatternReceipt[]
  redemption?: number
}
export const signaturePrice = 12
const material: Record<ExpeditionTarget, string> = { reliquary: 'Reliquary silver', 'bell-jellies': 'Charged bell', mawspawn: 'Mantle plate', 'cursed-reliquary':'Cursed silver', 'salt-witness':'Salt pearl', 'ossuary-saint':'Saint seal', 'hollow-leviathan':'Leviathan trophy' }
const yieldCount: Record<ExpeditionTarget, number> = { reliquary: 3, 'bell-jellies': 2, mawspawn: 4, 'cursed-reliquary':3, 'salt-witness':2, 'ossuary-saint':4, 'hollow-leviathan':6 }
function runs(ledger?: CampaignLedger) { return ledger ? [...ledger.history, ...(ledger.active ? [ledger.active] : [])] : [] }

export function campaignStatus(profile: Profile) {
  const voyages = runs(profile.campaign)
  const materials: Record<string, number> = {}
  let earned = 0, drop = false
  for (const run of voyages) for (const target of run.banked) {
    const name = material[target]
    materials[name] = (materials[name] ?? 0) + yieldCount[target]
    if (target === 'mawspawn') {
      earned++
      if ((Math.imul(run.seed ^ 0x811c9dc5, 16777619) >>> 0) % 10 === 0) drop = true
    }
  }
  const witnessFavor = voyages.filter(run => run.bargain === 'free').length
  const trades = voyages.filter(run => run.bargain === 'trade').length
  if (trades) materials['Witness salt'] = trades * 3
  const openBanks = [...new Set(voyages.filter(r => r.mooringFound).map(r => regionForOrder(r.order,r.seed).mooring.id))]
  const veilUnlocked = voyages.some(r => r.banked.includes('ossuary-saint'))
  const pinnacleCleared = voyages.some(r => r.banked.includes('hollow-leviathan'))
  return { witnessFavor, ossuaryUnlocked: earned > 0, veilUnlocked, pinnacleCleared, openBanks, crew:openBanks.includes('rib-landing'), hold:openBanks.includes('choir-landing'),
    unlocked: profile.rewards.some(r => r.bossTokens === 1), mooringOpen: openBanks.includes('rib-landing'),
    bossCleared: earned > 0, hasSignature: drop || profile.campaign?.redemption !== undefined,
    tokens: earned - (profile.campaign?.redemption !== undefined ? signaturePrice : 0), price: signaturePrice, materials }
}

export function startExpedition(profile: Profile, order: ExpeditionOrder, seed: number, start: ExpeditionBank = 'entry'): Profile {
  if (profile.campaign?.active) return profile
  const status = campaignStatus(profile)
  requireField(status.unlocked && profile.survey?.status !== 'active' && profile.contract?.status !== 'active', 'Return to town after banking the Chain-Eater')
  requireField(Object.hasOwn(allOrders, order) && count(seed) && seed <= maxSeed, 'Unknown Hollow order or seed')
  const region = regionForOrder(order)
  requireField(region.id === 'hollow' || (region.id === 'ossuary' ? status.ossuaryUnlocked : status.veilUnlocked), 'Clear the previous depth first')
  requireField(start === 'entry' || (start === region.mooring.id && status.openBanks.includes(start)), 'Discover Rib Landing before riding there')
  const ledger = profile.campaign ?? { history: [] }
  const used = new Set(ledger.history.map(r => r.seed))
  while (used.has(seed)) seed = (seed + 1) >>> 0
  const gear = inventoryItems(profile).filter(i => profile.equipped[i.slot] === i.id)
  const tuning = applyPassives(surveyRigTuning(profile.workshopRig ?? starterRig, gear, 'standard', profile.buildLoadout), profile.passives)
  const active: CampaignRun = { id: region.id + '-' + (ledger.history.length + 1), order, seed, start, bank: start, ...regionalKitCheckpoint(profile,order,seed), fittingAfterHauls: profile.rewards.length, banked: [], integrity: 100, tuning }
  return { ...suspendMooringJob(profile), campaign: { ...ledger, active } }
}

function passageOpen(profile:Profile, order:ExpeditionOrder) {
  const region = regionForOrder(order)
  const boss = region.id === 'hollow' ? 'mawspawn' : region.id === 'ossuary' ? 'ossuary-saint' : undefined
  return Boolean(boss && profile.campaign?.history.some(run=>run.banked.includes(boss)))
}
export function expeditionOptions(profile: Profile) {
  const run = profile.campaign?.active
  requireField(run, 'No active expedition')
  return { seed: run.seed, order: run.order, start: run.bank, banked: [...run.banked], integrity: run.integrity,
    tuning: { ...run.tuning }, exitOpen:passageOpen(profile,run.order), bargain: run.bargain, kit: run.kit, fieldNote: run.fieldNote, chart: run.chart, mooringOpen: campaignStatus(profile).openBanks.includes(regionForOrder(run.order).mooring.id) }
}

function close(profile: Profile, run: CampaignRun, outcome: 'completed' | 'retreated' | 'broken'): Profile {
  const ledger = { ...profile.campaign!, history: [...profile.campaign!.history, { ...run, outcome }] }
  delete ledger.active
  return { ...profile, campaign: ledger }
}

export function endExpedition(profile: Profile): Profile {
  return profile.campaign?.active ? close(profile, profile.campaign.active, 'retreated') : profile
}

export function settleExpeditionEvent(profile: Profile, id: string, event: { type: string, targetId?: string, integrity?: number, bank?: ExpeditionBank, choice?: BargainChoice }): Profile {
  const ledger = profile.campaign, run = ledger?.active
  if (!ledger || !run || run.id !== id) return profile
  const region = regionForOrder(run.order)
  let next = run
  if (event.type === 'mooring-reached' && !run.mooringFound) next = { ...run, mooringFound: true }
  if (event.type === 'field-note' && run.kit?.quarry && run.kit.quarry.stage !== 'hunt' && !run.fieldNote) next = { ...run, fieldNote: true }
  if (event.type === 'docked') {
    requireField(campaignStatus(profile).openBanks.includes(region.mooring.id), 'Landing is undiscovered')
    if (run.bank !== region.mooring.id) next = { ...run, bank: region.mooring.id }
  }
  if (event.type === 'banked') {
    const target = event.targetId as ExpeditionTarget
    if (run.banked.includes(target) || (target === 'salt-witness' && run.bargain)) return profile
    const targets: readonly ExpeditionTarget[] = allOrders[run.order].targets
    requireField(targets.includes(target), 'Target outside expedition order')
    const integrity = event.integrity ?? run.integrity
    requireField(Number.isFinite(integrity) && integrity > 0 && integrity <= Math.min(100,run.integrity + (target === 'ossuary-saint' && ((run.tuning.rules ?? 0) & 4) ? 15 : 0)), 'Invalid expedition wear')
    const bank = event.bank ?? run.bank
    requireField(bank === 'entry' || (bank === region.mooring.id && campaignStatus(profile).openBanks.includes(bank)), 'Unknown expedition bank')
    next = { ...run, banked: [...run.banked, target], integrity, bank, ...(target === 'salt-witness' && { bargain: 'haul' as const }) }
  }
  if (event.type === 'bargain-resolved') {
    requireField((allOrders[run.order].targets as readonly string[]).includes('salt-witness') && (event.choice === 'trade' || event.choice === 'free'), 'Invalid bargain')
    if (run.bargain) return profile
    next = { ...run, bargain: event.choice }
  }
  if (expeditionComplete(run.order,next.banked,next.bargain)) {
    return close(profile, next, 'completed')
  }
  if (event.type === 'broken' || event.type === 'aborted') return close(profile, run, event.type === 'broken' ? 'broken' : 'retreated')
  return next === run ? profile : { ...profile, campaign: { ...ledger, active: next } }
}

export function redeemSignature(profile: Profile): Profile {
  const status = campaignStatus(profile)
  if (status.hasSignature) return profile
  requireField(!profile.campaign?.active && status.tokens >= signaturePrice, 'Earn 12 Mawspawn tokens to redeem the spring')
  return { ...profile, campaign: { ...profile.campaign!, redemption: status.tokens } }
}

export function validateCampaign(profile: Profile) {
  const ledger = profile.campaign
  if (ledger === undefined) return
  requireField(record(ledger) && Array.isArray(ledger.history) && profile.rewards.some(r => r.bossTokens === 1), 'Invalid expedition ledger')
  const landings = new Set<ExpeditionBank>(), cleared = new Set<ExpeditionTarget>()
  let tokens = 0
  const seeds = new Set<number>()
  for (const [index, run] of runs(ledger).entries()) {
    requireField(record(run) && Object.hasOwn(allOrders, run.order) && run.id === regionForOrder(run.order).id + '-' + (index + 1), 'Invalid expedition')
    requireField(count(run.seed) && run.seed <= maxSeed && !seeds.has(run.seed), 'Invalid expedition seed')
    requireField(run.fittingAfterHauls === undefined || (count(run.fittingAfterHauls) && run.fittingAfterHauls <= profile.rewards.length), 'Invalid fitting checkpoint')
    seeds.add(run.seed)
    const region = regionForOrder(run.order)
    requireField(region.id === 'hollow' || cleared.has(region.id === 'ossuary' ? 'mawspawn' : 'ossuary-saint'), 'Skipped campaign depth')
    requireField(run.start === 'entry' || (run.start === region.mooring.id && landings.has(run.start)), 'Invalid Bell departure')
    requireField(run.mooringFound === undefined || run.mooringFound === true, 'Invalid landing discovery')
    if (run.mooringFound) landings.add(region.mooring.id)
    requireField(run.bank === 'entry' || (run.bank === region.mooring.id && landings.has(run.bank)), 'Invalid bank')
    const targets: readonly ExpeditionTarget[] = allOrders[run.order].targets
    requireField(Array.isArray(run.banked) && new Set(run.banked).size === run.banked.length && run.banked.every(id => targets.includes(id)), 'Invalid cargo ledger')
    requireField(Number.isFinite(run.integrity) && run.integrity > 0 && run.integrity <= 100, 'Invalid chain integrity')
    requireField(record(run.tuning) && Object.keys(run.tuning).length === Object.keys(baseDiveRig).length &&
      Object.entries(run.tuning).every(([k,v]) => Object.hasOwn(baseDiveRig, k) && Number.isFinite(v) && v >= 0 && v < 10000), 'Invalid frozen expedition rig')
    requireField(!run.banked.includes('salt-witness') || run.bargain === 'haul', 'Missing Witness outcome')
    if (run.bargain !== undefined) requireField(targets.includes('salt-witness') && ['free','trade','haul'].includes(run.bargain) &&
      (run.bargain === 'haul') === run.banked.includes('salt-witness'), 'Invalid Witness outcome')
    run.banked.forEach(id => cleared.add(id))
    const complete = expeditionComplete(run.order,run.banked,run.bargain)
    if (index < ledger.history.length) {
      const { outcome } = ledger.history[index]
      requireField(complete ? outcome === 'completed' : outcome === 'broken' || outcome === 'retreated', 'Invalid expedition result')
    } else requireField(!complete && profile.survey?.status !== 'active' && profile.contract?.status !== 'active', 'Overlapping active orders')
    if (run.banked.includes('mawspawn')) tokens++
  }
  if (ledger.patterns !== undefined) {
    requireField(Array.isArray(ledger.patterns) && ledger.patterns.length <= frontierUniques.length, 'Invalid boss patterns')
    const known = new Set<string>(), paid = new Map<string,number>()
    let last = 0
    for (const r of ledger.patterns) {
      const part = frontierUniques.find(p=>p.id===r.baseId)
      requireField(part && !known.has(r.baseId) && count(r.afterRuns) && r.afterRuns >= last && r.afterRuns <= ledger.history.length &&
        count(r.afterHauls) && r.afterHauls <= profile.rewards.length, 'Invalid boss pattern receipt')
      const cost = (paid.get(part.source)??0) + patternPrice
      requireField(patternBalances(profile,r.afterRuns).get(part.source as typeof patternSources[number])! >= cost, 'Unfunded boss pattern')
      known.add(r.baseId)
      paid.set(part.source,cost)
      last=r.afterRuns
    }
  }
  requireField(ledger.redemption === undefined || (count(ledger.redemption) && ledger.redemption >= signaturePrice && ledger.redemption <= tokens), 'Invalid signature receipt')
}

export function patternBalances(profile:Profile, horizon=profile.campaign?.history.length ?? 0) {
  const funds = new Map(patternSources.map(id=>[id,0]))
  const completed = profile.campaign?.history.slice(0,horizon) ?? []
  for (const run of completed) for (const boss of patternSources) {
    if (run.fittingAfterHauls !== undefined && run.banked.includes(boss)) funds.set(boss,funds.get(boss)!+1)
  }
  return funds
}
export function patternCurrency(profile:Profile, source:typeof patternSources[number]) {
  const debits = profile.campaign?.patterns?.filter(r=>frontierUniques.find(p=>p.id===r.baseId)?.source===source).length ?? 0
  return patternBalances(profile).get(source)! - debits*patternPrice
}
export function makePattern(profile:Profile, baseId:string):Profile {
  const ledger = profile.campaign, part=frontierUniques.find(p=>p.id===baseId)
  requireField(ledger && part && !ledger.active && profile.survey?.status !== 'active', 'Choose a boss pattern at the workshop')
  if (ledger.patterns?.some(r=>r.baseId===baseId)) return profile
  requireField(patternCurrency(profile,part.source as typeof patternSources[number]) >= patternPrice, 'Insufficient boss marks')
  return {...profile,campaign:{...ledger,patterns:[...ledger.patterns??[],{baseId,afterRuns:ledger.history.length,afterHauls:profile.rewards.length}]}}
}

export function crossExpeditionPassage(profile: Profile, destination: ExpeditionOrder, seed: number): Profile {
  const current = profile.campaign?.active
  requireField(current, 'Enter a regional dive first')
  const from = regionForOrder(current.order).id, to = regionForOrder(destination).id
  requireField(passageOpen(profile,current.order) && ((from === 'hollow' && to === 'ossuary') ||
    (from === 'ossuary' && to === 'veil')), 'This passage is sealed')
  return startExpedition(endExpedition(profile), destination, seed)
}
