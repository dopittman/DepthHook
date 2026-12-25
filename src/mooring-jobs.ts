import type { Profile } from './contract.js'
import { surveyRigTuning } from './dive-rig.js'
import { baseDiveRig } from './dive-params.js'
import { starterRig } from './practice.js'
import { count, record, requireField } from './profile-definitions.js'
import { inventoryItems } from './token-exchange.js'
import { applyPassives } from './passives.js'
import { haulMastery } from './haul-assist.js'
import type { chartBranches } from './abyssal-chart.js'

export const linePools = {
  wisp: { label: 'Wisp', material: 'Wisp filament', xp: 3, units: 1 },
  gutfin: { label: 'Gutfin', material: 'Gutfin scale', xp: 5, units: 2 },
  shardback: { label: 'Shardback', material: 'Shardback plate', xp: 5, units: 2 },
} as const
export type LineTarget = keyof typeof linePools
type Priority = LineTarget | 'smallest' | 'valuable' | 'safest'
type Stop = 'count' | 'material cap' | 'time limit' | 'full overflow' | 'defeat' | 'player stop' | 'manual override' | 'frontier departure' | 'claim'
export interface JobLimits { count: number, material: number, minutes: number }
export interface MooringJob {
  id: string
  mode: 'queue' | 'offline'
  target: LineTarget
  seed: number
  rig: typeof baseDiveRig
  passage: boolean
  pried: boolean
  started: number
  limits: JobLimits
  pulls: number[]
  sampleJob?: string
  secondsPerCatch: number
  stopped?: { at: number, reason: Stop }
  claimed?: true
}
export interface EndgameLedger {
  pin?: typeof chartBranches[number]
  jobs?: MooringJob[]
  emptiedThrough?: number
}
export const eightHours = 8 * 3600_000
export const crateSize = 24
const validClock = (time: number) => count(time) && time <= 8640000000000000
const bounded = (value: number, max: number) => count(value) && value > 0 && value <= max
const isFrontier = (p: Profile) => p.survey?.status === 'active' || p.contract?.status === 'active' || Boolean(p.campaign?.active)
const jobs = (p: Profile) => p.endgame?.jobs ?? []
export function lastMooringJob(p: Profile) { return jobs(p).at(-1) }
export function lineMastery(p: Profile) {
  const clears = { wisp: 0, gutfin: 0, shardback: 0 }, seeds = { wisp: 0, gutfin: 0, shardback: 0 }
  for (const survey of [...p.surveyHistory, ...(p.survey ? [p.survey] : [])]) {
    if (survey.status !== 'completed' || survey.modifier !== 'standard' || survey.order === 'elite' || survey.order === 'boss') continue
    for (const catchEntry of survey.captures) {
      const target = catchEntry.targetId as LineTarget
      if (!Object.hasOwn(linePools, target) || catchEntry.species !== target) continue
      clears[target]++
      seeds[target] = survey.seed
    }
  }
  return { clears, seeds, eligible: (Object.keys(linePools) as LineTarget[]).filter(t => clears[t] >= haulMastery && p.openMoorings?.includes('fork-landing')) }
}
function earnedCatchCount(job: MooringJob) {
  if (job.mode === 'queue') return job.pulls.length
  return job.claimed ? offlineEstimate(job, job.stopped!.at).captures : 0
}
export function mooringEarnings(p: Profile) {
  let xp = 0, crate = 0
  const materials: Record<string, number> = {}
  for (const [index, job] of jobs(p).entries()) {
    const n = earnedCatchCount(job), pool = linePools[job.target]
    xp += n * pool.xp
    materials[pool.material] = (materials[pool.material] ?? 0) + n * (job.mode === 'offline' ? 1 : pool.units)
    if (job.mode === 'queue' && index >= (p.endgame?.emptiedThrough ?? 0)) crate += n
  }
  return { xp, crate, materials }
}
export function unloadCrate(p: Profile): Profile {
  requireField(!isFrontier(p) && (!lastMooringJob(p) || lastMooringJob(p)?.stopped), 'Stop the line before unloading')
  return { ...p, endgame: { ...p.endgame, emptiedThrough: jobs(p).length } }
}
function measuredRate(past: readonly MooringJob[], target: LineTarget) {
  const ticks = past.filter(j => j.mode === 'queue' && j.target === target).flatMap(j => j.pulls)
  if (!ticks.length) return 0
  // Four times the measured mean, with a ten-minute floor per unattended catch.
  return Math.max(600, Math.ceil(ticks.reduce((sum, v) => sum + v, 0) / ticks.length / 30 * 4))
}
function withLast(p: Profile, job: MooringJob) {
  return { ...p, endgame: { ...p.endgame, jobs: [...jobs(p).slice(0, -1), job] } }
}
function clockFloor(p: Profile) {
  const last = lastMooringJob(p)
  return last?.stopped?.at ?? last?.started ?? 0
}
function checkLimits(limits: JobLimits) {
  requireField(record(limits) && bounded(limits.count, 100) && bounded(limits.material, 200) && bounded(limits.minutes, 480), 'Invalid mooring stop rules')
}
export function startMooringJob(p: Profile, mode: MooringJob['mode'], priority: Priority, limits: JobLimits, now = Math.trunc(Date.now())): Profile {
  requireField(!isFrontier(p) && validClock(now) && (mode === 'queue' || mode === 'offline'), 'Return to the workshop before setting a line')
  const last = lastMooringJob(p)
  requireField(!last || (last.stopped && (last.mode === 'queue' || last.claimed)), 'Stop and claim the existing line')
  const knowledge = lineMastery(p)
  const targets = [...knowledge.eligible].filter(t => mode === 'queue' || measuredRate(jobs(p), t) > 0)
  if (priority === 'valuable') targets.sort((a, b) => linePools[b].xp - linePools[a].xp)
  else if (priority === 'safest') targets.sort((a, b) => knowledge.clears[b] - knowledge.clears[a])
  const target = priority === 'smallest' || priority === 'valuable' || priority === 'safest' ? targets[0] : priority
  requireField(targets.includes(target), 'Master five standard hauls at an open landing. An offline watch also needs a measured repeat.')
  checkLimits(limits)
  const pool = linePools[target]
  requireField(limits.material >= (mode === 'queue' ? pool.units : 1), 'Material limit is smaller than the first haul')
  if (mode === 'queue') requireField(mooringEarnings(p).crate < crateSize, 'Unload the full overflow crate')
  const gear = inventoryItems(p).filter(i => p.equipped[i.slot] === i.id)
  const measured = [...jobs(p)].reverse().find(job => job.mode === 'queue' && job.target === target && job.pulls.length)
  const fitted = surveyRigTuning(p.workshopRig ?? starterRig, gear, 'standard', p.buildLoadout)
  const rig = mode === 'offline' ? { ...measured!.rig } : applyPassives(fitted, p.passives)
  requireField(target !== 'shardback' || p.priedShell || rig.penetration >= 2, 'Fit a piercing hook for the Shardback line')
  const job: MooringJob = {
    id: 'mooring-' + (jobs(p).length + 1), mode, target, seed: mode === 'offline' ? measured!.seed : knowledge.seeds[target], rig,
    passage: mode === 'offline' ? measured!.passage : Boolean(p.openPassage),
    pried: mode === 'offline' ? measured!.pried : Boolean(p.priedShell), started: Math.max(clockFloor(p), now), limits: { ...limits },
    pulls: [], ...(mode === 'offline' && {sampleJob:measured!.id}),
    secondsPerCatch: mode === 'offline' ? measuredRate([measured!], target) : 0
  }
  return { ...p, endgame: { ...p.endgame, jobs: [...jobs(p), job] } }
}
export function offlineEstimate(job: MooringJob, now: number) {
  requireField(job.mode === 'offline' && validClock(now), 'Invalid offline clock')
  const elapsed = Math.min(eightHours, job.limits.minutes * 60000, Math.max(0, (job.stopped?.at ?? now) - job.started))
  const captures = Math.min(job.limits.count, job.limits.material, Math.floor(elapsed / (1000 * job.secondsPerCatch)))
  return { elapsed, captures, xp: captures * linePools[job.target].xp, material: linePools[job.target].material, units: captures }
}
function closeJob(p: Profile, job: MooringJob, reason: Stop, now: number): Profile {
  requireField(validClock(now), 'Invalid mooring clock')
  // Cap the saved clock as well as the payout. A future leap cannot lock later jobs beyond this departure.
  return withLast(p, { ...job, stopped: { reason, at: Math.max(job.started, Math.min(now, job.started + eightHours)) } })
}
export function stopMooringJob(p: Profile, id: string, now = Math.trunc(Date.now())): Profile {
  const job = lastMooringJob(p)
  return job?.id === id && !job.stopped ? closeJob(p, job, 'player stop', now) : p
}
export function suspendMooringJob(p: Profile, now = Math.trunc(Date.now())): Profile {
  const job = lastMooringJob(p)
  return job && !job.stopped ? closeJob(p, job, 'frontier departure', now) : p
}
export function claimMooringJob(p: Profile, id: string, now = Math.trunc(Date.now())): Profile {
  const job = lastMooringJob(p)
  if (job?.id !== id || job.mode !== 'offline' || job.claimed) return p
  const stopped = job.stopped ? p : closeJob(p, job, 'claim', now)
  return withLast(stopped, { ...lastMooringJob(stopped)!, claimed: true })
}
export type PullResult = { manual?: boolean, ticks: number, outcome: 'hauled' | 'defeat' | 'manual override' | 'time limit' }
export function settleLinePull(p: Profile, id: string, index: number, result: PullResult, now = Math.trunc(Date.now())): Profile {
  const job = lastMooringJob(p)
  if (job?.id !== id || job.stopped || job.mode !== 'queue' || job.pulls.length !== index) return p
  requireField(validClock(now) && bounded(result.ticks, 14400) && ['hauled', 'defeat', 'manual override', 'time limit'].includes(result.outcome), 'Invalid repeat result')
  if (result.outcome !== 'hauled') return closeJob(p, job, result.outcome, now)
  if (now - job.started >= job.limits.minutes * 60000) return closeJob(p, job, 'time limit', now)
  const next = { ...job, pulls: [...job.pulls, result.ticks] }, updated = withLast(p, next)
  const earned = next.pulls.length
  const reason = result.manual ? 'manual override' : earned >= next.limits.count ? 'count' : (earned + 1) * linePools[job.target].units > next.limits.material ? 'material cap' :
    mooringEarnings(updated).crate >= crateSize ? 'full overflow' : undefined
  return reason ? closeJob(updated, next, reason, now) : updated
}
export function validateEndgame(p: Profile) {
  const ledger = p.endgame
  if (ledger === undefined) return
  const emptiedThrough = ledger.emptiedThrough ?? 0
  requireField(record(ledger) && Array.isArray(ledger.jobs ?? []) && count(emptiedThrough) && emptiedThrough <= jobs(p).length, 'Invalid mooring records')
  const mastery = lineMastery(p)
  let floor = 0
  for (const [i, job] of jobs(p).entries()) {
    requireField(record(job) && job.id === 'mooring-' + (i + 1) && ['offline', 'queue'].includes(job.mode) && mastery.eligible.includes(job.target), 'Unknown mooring contract')
    checkLimits(job.limits)
    requireField(validClock(job.started) && job.started >= floor && count(job.seed) && job.seed <= 0xffffffff && typeof job.passage === 'boolean' && typeof job.pried === 'boolean', 'Invalid mooring checkpoint')
    requireField(record(job.rig) && Object.keys(job.rig).length === Object.keys(baseDiveRig).length && Object.entries(job.rig).every(([k, v]) =>
      Object.hasOwn(baseDiveRig, k) && Number.isFinite(v) && v >= 0 && v < 10000), 'Invalid mooring rig')
    requireField(Array.isArray(job.pulls) && job.pulls.every(t => bounded(t, 14400)) && job.pulls.length <= job.limits.count &&
      job.pulls.length * linePools[job.target].units <= job.limits.material, 'Invalid mooring catches')
    requireField(job.rig.reach > 0 && job.rig.safeTension <= 100 && job.rig.steerSpeed > 0 && job.rig.steerSpeed <= 390 &&
      count(job.rig.build) && job.rig.build <= 3 && count(job.rig.rules) && job.rig.rules <= 31 &&
      job.rig.massScale >= .75 && job.rig.massScale <= 1.5 && count(job.rig.utilityCooldownReduction) && job.rig.utilityCooldownReduction <= 120, 'Invalid line behavior')
    const historical = i < jobs(p).length - 1
    if (job.stopped) {
      requireField(record(job.stopped) && validClock(job.stopped.at) && job.stopped.at >= job.started && job.stopped.at <= job.started + eightHours &&
        ['count', 'material cap', 'time limit', 'full overflow', 'defeat', 'player stop', 'manual override', 'frontier departure', 'claim'].includes(job.stopped.reason), 'Invalid stop receipt')
      floor = job.stopped.at
    } else requireField(!historical && !isFrontier(p), 'Overlapping mooring job')
    if (job.mode === 'offline') {
      const measured = jobs(p).slice(0, i).reverse().find(prev => prev.mode === 'queue' && prev.target === job.target && prev.pulls.length)
      requireField(measured && Object.keys(baseDiveRig).every(k => job.rig[k as keyof typeof baseDiveRig] === measured.rig[k as keyof typeof baseDiveRig]), 'Unmeasured offline loadout')
      requireField(job.sampleJob === undefined || (job.sampleJob === measured.id && job.seed === measured.seed &&
        job.passage === measured.passage && job.pried === measured.pried), 'Offline sample does not match this route')
      const samples = job.sampleJob === undefined ? jobs(p).slice(0,i) : [measured]
      requireField(!job.pulls.length && job.secondsPerCatch > 0 && job.secondsPerCatch === measuredRate(samples,job.target) &&
        (job.claimed === undefined || (job.claimed === true && job.stopped)) && (!historical || job.claimed), 'Invalid offline receipt')
    } else requireField(job.sampleJob === undefined && job.secondsPerCatch === 0 && job.claimed === undefined, 'Invalid active line')
  }
  requireField(mooringEarnings(p).crate <= crateSize, 'Overflow crate exceeded')
}
