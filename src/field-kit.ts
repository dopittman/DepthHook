import type { Profile } from './contract.js'
import { allOrders, type ExpeditionTarget, type ExpeditionOrder, type CampaignRegion } from './campaign-content.js'
import { requireField, record } from './profile-definitions.js'

export const lamps = { oil: 'Winch lamp', brine: 'Brine glass', choir: 'Choir lantern', wake: 'Wake lantern' } as const
export type FieldLamp = keyof typeof lamps
export const tools = { brake: 'Pell’s slip brake', lung: 'Mawspawn’s Lung', chime: 'Saint’s Chime', thread: 'Pale Thread' } as const
export type FieldTool = keyof typeof tools
type HuntStage = 'sign' | 'sight' | 'hunt'
type SetId = 'keel' | 'vesper' | 'drift'
export const sets = {
  keel: { name: 'Keel’s soundings', effect: 'The slip brake vents twice as much tension.', story: 'Keel marked every turn on the rim of her reel. Her last sounding leads home.' },
  vesper: { name: 'Vesper’s chapel rig', effect: 'The Chime removes eight more resistance.', story: 'Vesper carried the choir’s last chord beyond the Veil. The three pieces still answer each other.' },
  drift: { name: 'Drift’s night watch', effect: 'The second utility recovers three seconds sooner.', story: 'Drift kept watch until the Bell returned. His marks align beneath three different lights.' },
} as const
interface Quarry { name: string, target: ExpeditionTarget, lamp: Exclude<FieldLamp,'oil'>, prize: string, rumor: string, set?: SetId }
export const quarries = {
  'glass-chorister': { name:'Glass Chorister', target:'bell-jellies', lamp:'brine', prize:'Sounding weight', set:'keel', rumor:'A bell in the nursery rings a note below the rest.' },
  'needle-bell': { name:'Needle Bell', target:'bell-jellies', lamp:'brine', prize:'Watchkeeper’s clasp', set:'drift', rumor:'A single green filament threads the school.' },
  'widow-mantle': { name:'Widow Mantle', target:'mawspawn', lamp:'brine', prize:'Chapel pin', set:'vesper', rumor:'A folded veil gleams over a mantle deep in the Hollow.' },
  'cold-cantor': { name:'Cold Cantor', target:'mawspawn', lamp:'brine', prize:'Cantor’s lens', rumor:'Salt frost gathers at the lower mantle.' },
  'chalk-pilgrim': { name:'Chalk Pilgrim', target:'salt-witness', lamp:'choir', prize:'Keel’s ferrule', set:'keel', rumor:'Pale prints lead to the speaker in the choir.' },
  'brass-widow': { name:'Brass Widow', target:'ossuary-saint', lamp:'choir', prize:'Vesper’s thimble', set:'vesper', rumor:'A brass plate catches the light beneath the Saint.' },
  'blind-sacristan': { name:'Blind Sacristan', target:'ossuary-saint', lamp:'choir', prize:'Night keeper', set:'drift', rumor:'Three closed eyes mark a shell in the lower chapel.' },
  'ink-witness': { name:'Ink Witness', target:'salt-witness', lamp:'choir', prize:'Inkstone', rumor:'The speaking stone leaves ink on the line.' },
  'keel-shadow': { name:'Keel Shadow', target:'hollow-leviathan', lamp:'wake', prize:'Keel’s reel rim', set:'keel', rumor:'A second sounding echoes below Pale Landing.' },
  'vesper-eater': { name:'Vesper Eater', target:'hollow-leviathan', lamp:'wake', prize:'Vesper’s tuning key', set:'vesper', rumor:'The last mantle hums the chapel chord.' },
  'dawnless': { name:'Dawnless', target:'hollow-leviathan', lamp:'wake', prize:'Last watch glass', set:'drift', rumor:'A dark wake crosses the pale heart.' },
} as const satisfies Record<string,Quarry>
export type QuarryId = keyof typeof quarries
export const quarryIds = Object.keys(quarries) as QuarryId[]
export interface FieldKitLedger { lamp?: FieldLamp, tool?: FieldTool, pin?: QuarryId }
export interface FieldLoadout { lamp: FieldLamp, tool?: FieldTool, sets: SetId[], lens?: true, ink?: true }
export interface RegionalKitLoadout extends FieldLoadout { quarry?: { id: QuarryId, stage: HuntStage } }
type Voyage = NonNullable<NonNullable<Profile['campaign']>['active']>
function voyages(p: Profile) { return [...p.campaign?.history ?? [], ...(p.campaign?.active ? [p.campaign.active] : [])] }
function stageFor(runs: readonly Voyage[], id: QuarryId): HuntStage | 'caught' {
  let stage: HuntStage | 'caught' = 'sign'
  for (const run of runs) {
    const hunt = run.kit?.quarry
    if (hunt?.id !== id || hunt.stage !== stage) continue
    if (stage === 'hunt' && run.banked.includes(quarries[id].target)) return 'caught'
    if (run.fieldNote && stage !== 'hunt') stage = stage === 'sign' ? 'sight' : 'hunt'
  }
  return stage
}
export function quarryStage(p: Profile, id: QuarryId) { return stageFor(voyages(p),id) }
function setPieces(id: SetId) { return quarryIds.filter(q => (quarries[q] as Quarry).set === id) }
export function kitSets(p: Profile) {
  return (Object.keys(sets) as SetId[]).map(id => {
    const pieces = setPieces(id), owned = pieces.filter(q => quarryStage(p,q) === 'caught')
    return {id, ...sets[id], pieces, owned, complete:owned.length === pieces.length}
  })
}
export function kitAccess(p: Profile) {
  const banked = new Set(voyages(p).flatMap(r => r.banked))
  const open = p.rewards.some(r => r.bossTokens === 1)
  const lights: FieldLamp[] = ['oil'], gear: FieldTool[] = []
  if (open) { lights.push('brine'); gear.push('brake') }
  if (banked.has('mawspawn')) { lights.push('choir'); gear.push('lung') }
  if (banked.has('ossuary-saint')) { lights.push('wake'); gear.push('chime') }
  if (banked.has('hollow-leviathan')) gear.push('thread')
  return { lights, gear, open }
}
export function fitFieldKit(p: Profile, next: FieldKitLedger): Profile {
  requireField(!p.campaign?.active && p.survey?.status !== 'active' && p.contract?.status !== 'active', 'Return to town to fit the kit')
  const result = {...p, fieldKit: {...next}}
  validateFieldKit(result)
  return result
}
export function fieldLoadout(p: Profile): FieldLoadout | undefined {
  if (!p.fieldKit) return undefined
  return {lamp:p.chase?.candleFitted ? 'oil' : p.fieldKit.lamp ?? 'oil', ...(p.fieldKit.tool && {tool:p.fieldKit.tool}), sets:kitSets(p).filter(s => s.complete).map(s => s.id),
    ...(quarryStage(p,'cold-cantor') === 'caught' && {lens:true}), ...(quarryStage(p,'ink-witness') === 'caught' && {ink:true})}
}
export function regionalKitCheckpoint(p: Profile, order: ExpeditionOrder, _seed: number): {kit?:RegionalKitLoadout} {
  const kit = fieldLoadout(p)
  if (!kit) return {}
  const id = p.fieldKit?.pin, stage = id && quarryStage(p,id)
  if (id && stage && stage !== 'caught' && quarries[id].lamp === kit.lamp && (allOrders[order].targets as readonly ExpeditionTarget[]).includes(quarries[id].target)) {
    return {kit:{...kit,quarry:{id,stage}}}
  }
  return {kit}
}
export function validKit(kit: RegionalKitLoadout, order?: ExpeditionOrder) {
  if (!record(kit) || !Object.keys(kit).every(k=>['lamp','tool','sets','quarry','lens','ink'].includes(k)) ||
    (kit.lens !== undefined && kit.lens !== true) || (kit.ink !== undefined && kit.ink !== true) || !Object.hasOwn(lamps,kit.lamp) || (kit.tool !== undefined && !Object.hasOwn(tools,kit.tool)) ||
    !Array.isArray(kit.sets) || new Set(kit.sets).size !== kit.sets.length || !kit.sets.every(s=>Object.hasOwn(sets,s))) return false
  const hunt = kit.quarry
  if (hunt === undefined) return true
  return Boolean(order && record(hunt) && Object.keys(hunt).every(k=>k === 'id' || k === 'stage') && Object.hasOwn(quarries,hunt.id) && ['sign','sight','hunt'].includes(hunt.stage) &&
    kit.lamp === quarries[hunt.id].lamp && (allOrders[order].targets as readonly ExpeditionTarget[]).includes(quarries[hunt.id].target))
}
export function validateFieldKit(p: Profile) {
  const ledger = p.fieldKit, prior: Voyage[] = []
  for (const run of voyages(p)) {
    if (run.kit !== undefined) {
      requireField(validKit(run.kit,run.order), 'Invalid frozen expedition kit')
      const hunt = run.kit.quarry
      if (hunt) requireField(hunt.stage === stageFor(prior,hunt.id), 'Invalid named hunt sequence')
      requireField(!run.kit.lens || stageFor(prior,'cold-cantor') === 'caught', 'Unearned Cantor lens')
      requireField(!run.kit.ink || stageFor(prior,'ink-witness') === 'caught', 'Unearned Inkstone')
      const banked = prior.flatMap(r=>r.banked)
      requireField((run.kit.lamp !== 'choir' && run.kit.tool !== 'lung') || banked.includes('mawspawn'), 'Unearned mantle gear')
      requireField((run.kit.lamp !== 'wake' && run.kit.tool !== 'chime') || banked.includes('ossuary-saint'), 'Unearned choir gear')
      requireField(run.kit.tool !== 'thread' || banked.includes('hollow-leviathan'), 'Unearned Pale Thread')
      requireField(run.kit.sets.every(s=>setPieces(s).every(id=>stageFor(prior,id)==='caught')), 'Unearned hauler set')
    }
    requireField(run.fieldNote === undefined || (run.fieldNote === true && run.kit?.quarry && run.kit.quarry.stage !== 'hunt'), 'Invalid field note')
    prior.push(run)
  }
  if (ledger === undefined) return
  const {lights,gear,open} = kitAccess(p)
  requireField(record(ledger) && open && Object.keys(ledger).every(k=>['lamp','tool','pin'].includes(k)), 'Invalid field kit')
  requireField(ledger.lamp === undefined || lights.some(id=>id===ledger.lamp), 'Unearned lantern')
  requireField(ledger.tool === undefined || gear.some(id=>id===ledger.tool), 'Unearned second utility')
  requireField(ledger.pin === undefined || (typeof ledger.pin === 'string' && Object.hasOwn(quarries,ledger.pin)), 'Unknown named creature')
}
export function fieldAction(kit: FieldLoadout) {
  const tool = kit.tool
  if (!tool) return undefined
  return {name:tools[tool], relief:tool === 'lung' ? 100 : tool === 'brake' ? (kit.sets.includes('keel') ? 36 : 18) : 5,
    damage:tool === 'chime' ? (kit.sets.includes('vesper') ? 18 : 10) : tool === 'thread' ? 14 : 0,
    cooldown: (tool === 'lung' ? 450 : 270) - (kit.sets.includes('drift') ? 90 : 0) - (kit.ink ? 30 : 0)}
}

export const toolPassages = {
  hollow: {name:'Lung vent',tool:'lung',row:7,first:5,last:9},
  ossuary: {name:'Chime door',tool:'chime',row:6,first:6,last:10},
  veil: {name:'Thread seam',tool:'thread',row:6,first:5,last:10},
} as const
const passageMaps = new WeakMap<CampaignRegion, CampaignRegion>()
export function fieldRegion(region: CampaignRegion, tool?: FieldTool) {
  const passage = toolPassages[region.id as keyof typeof toolPassages]
  if (!passage || passage.tool !== tool) return region
  const cached = passageMaps.get(region)
  if (cached) return cached
  const rows = [...region.rows], {row, first, last} = passage
  rows[row] = rows[row].slice(0,first) + '.'.repeat(last-first+1) + rows[row].slice(last+1)
  const opened = {...region, rows}
  passageMaps.set(region,opened)
  return opened
}
