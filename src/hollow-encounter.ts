import { createSwimmer, strokeStep, swimPose, type Swimmer, type SwimPose } from './aquatic-motion.js'
import { quarries, validKit, fieldAction, fieldRegion, type RegionalKitLoadout, type QuarryId } from './field-kit.js'
import { allOrders, expeditionComplete, regionForOrder, type BargainChoice, type ExpeditionBank, type ExpeditionOrder, type ExpeditionTarget, type RegionTarget } from './campaign-content.js'
import { checkChart, type ChartModifier } from './chart-rules.js'
import { moveWithinWalls, tileSegmentClear } from './cavern.js'
import { baseDiveRig, type DiveTuning } from './dive-params.js'
import { between, distance, extendRouteIn, hookRadius, retractRoute, type ChainRoute } from './dive-route.js'
import { ticksPerSecond, type Point } from './domain.js'
import { createHookPhysics } from './hook-physics.js'

export interface ExpeditionOptions {
  exitOpen?: boolean
  kit?: RegionalKitLoadout
  fieldNote?: true
  seed: number
  order: ExpeditionOrder
  start?: ExpeditionBank
  mooringOpen?: boolean
  banked?: readonly ExpeditionTarget[]
  integrity?: number
  bargain?: BargainChoice
  chart?: readonly ChartModifier[]
  tuning?: DiveTuning
}
export type ExpeditionCommand = { tick: number, type: 'steer', x: number, y: number } |
{ tick: number, type: 'reel-start' | 'reel-stop' | 'cross-passage' | 'utility-two' | 'utility' | 'dock' | 'continue' | 'abort' | 'free' | 'trade' | 'haul' | 'pry' }
export type ExpeditionPhase = 'crossed' | 'steering' | 'latched' | 'reeling' | 'banked' | 'hauled' | 'broken' | 'aborted'
type EventName = 'passage-crossed' | 'field-note' | 'field-utility' | 'latched' | 'mooring-reached' | 'docked' | 'cargo-scraped' | 'school-penned' | 'lunge-warned' |
  'lunge-hit' | 'mantle-stunned' | 'brood-spawned' | 'brood-cleared' | 'bargain-resolved' | 'plate-pried' | 'armor-restored' | 'phase-changed' | 'banked' | 'hauled' | 'broken' | 'aborted'
export interface ExpeditionEvent { tick: number, type: EventName, targetId?: ExpeditionTarget, choice?: BargainChoice }
export interface ExpeditionSnapshot {
  tick: number
  phase: ExpeditionPhase
  hook: Point
  route: Point[]
  length: number
  reach: number
  integrity: number
  targets: (RegionTarget & Swimmer)[]
  school: Swimmer[]
  adds: Swimmer[]
  mooringOpen: boolean
  bank: ExpeditionBank
  banked: ExpeditionTarget[]
  contact: ExpeditionTarget | null
  tension: number
  resistance: number
  bargain?: BargainChoice | 'offered'
  armor?: { open: boolean, ticks: number, eligible: boolean }
  exit?: Point & {open:boolean,nearby:boolean,destination:'ossuary-carry'|'veil-leviathan'}
  quarry?: {id:QuarryId, name:string, stage:string, observed:boolean, target:ExpeditionTarget}
  second?: {name:string,eligible:boolean,cooldownTicks:number}
  bossPhase?: 1 | 2 | 3
  cargoIntegrity: number
  cue: string
}
const seconds = 1 / ticksPerSecond
const copy = ({ x, y }: Point): Point => ({ x, y })
const terminal = (phase: ExpeditionPhase) => phase === 'hauled' || phase === 'broken' || phase === 'aborted' || phase === 'crossed'
const buttons = ['cross-passage', 'utility-two', 'reel-start', 'reel-stop', 'utility', 'dock', 'continue', 'abort', 'free', 'trade', 'haul', 'pry'] as const
function closest(a: Point, b: Point, p: Point) {
  const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy
  return length2 ? between(a, b, Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2))) : a
}

export const currentExpeditionVersion = 2
export function createExpeditionRun(options: ExpeditionOptions, version:1|2 = currentExpeditionVersion) {
  if (version !== 1 && version !== 2) throw new RangeError('Invalid expedition version')
  if (!options || !Number.isSafeInteger(options.seed) || options.seed < 0 || options.seed > 0xffffffff ||
    !Object.hasOwn(allOrders, options.order)) throw new RangeError('Invalid Hollow expedition')
  const kit = options.kit
  if (kit !== undefined && !validKit(kit,options.order)) throw new RangeError('Invalid expedition field kit')
  const hunt = kit?.quarry, quarry = hunt && quarries[hunt.id], second = kit && fieldAction(kit)
  if (options.fieldNote !== undefined && (options.fieldNote !== true || !hunt || hunt.stage === 'hunt')) throw new RangeError('Invalid expedition field note')
  let fieldNote = Boolean(options.fieldNote), secondReady = 0, vented = false
  const chart = options.chart ?? []
  if (options.chart !== undefined) checkChart(options.order, chart)
  const required: readonly ExpeditionTarget[] = allOrders[options.order].targets
  const region = fieldRegion(regionForOrder(options.order, options.seed),kit?.tool)
  if (options.exitOpen !== undefined && typeof options.exitOpen !== 'boolean') throw new RangeError('Invalid regional passage')
  const bossRoom = region.targets.find(t => t.id === 'mawspawn' || t.id === 'ossuary-saint')
  const passage = options.exitOpen !== undefined && bossRoom ? {x:bossRoom.x+96,y:bossRoom.y,
    destination:region.id === 'hollow' ? 'ossuary-carry' as const : 'veil-leviathan' as const} : undefined
  const visible = (a: Point, b: Point, radius = hookRadius) => tileSegmentClear(region.rows, region.tileSize, a, b, radius)
  const banked = [...options.banked ?? []]
  let bargain = options.bargain ?? (banked.includes('salt-witness') ? 'haul' : undefined)
  if (bargain !== undefined && (!['free', 'trade', 'haul'].includes(bargain) || !required.includes('salt-witness') ||
      ((bargain === 'haul') !== banked.includes('salt-witness')))) throw new RangeError('Invalid witness checkpoint')
  let bank = options.start ?? 'entry', mooringOpen = options.mooringOpen ?? false, integrity = options.integrity ?? 100
  if ((bank !== 'entry' && !(bank === region.mooring.id && mooringOpen)) || typeof mooringOpen !== 'boolean' ||
    !Array.isArray(options.banked ?? []) || new Set(banked).size !== banked.length || banked.some(id => !required.includes(id)) ||
    !Number.isFinite(integrity) || integrity <= 0 || integrity > 100) throw new RangeError('Invalid Hollow checkpoint')
  const rig = { ...baseDiveRig, reach: 800, ...options.tuning }
  if (Object.entries(rig).some(([k, v]) => !Object.hasOwn(baseDiveRig, k) || !Number.isFinite(v) || v < 0) ||
    rig.reach <= 0 || rig.steerSpeed <= 0 || rig.steerSpeed > 390 || rig.safeTension > 100) throw new RangeError('Invalid expedition rig')
  const anchor = () => copy(bank === 'entry' ? region.entry : region.mooring)
  let route: ChainRoute = { points: [anchor()], length: 0 }
  let physics = createHookPhysics(anchor(), rig.steerSpeed, rig.build === 2, options.seed)
  let phase: ExpeditionPhase = expeditionComplete(options.order, banked, bargain) ? 'hauled' : 'steering'
  let contact: ExpeditionTarget | null = null, steer = { x: 0, y: 0 }, tick = 0, accumulator = 0, disposed = false
  let priedUntil = 0, latchTick = 0, bossPhase: 1 | 2 | 3 = 1
  const hasRule = (bit:number) => Boolean(rig.rules & bit)
  let anchorSpent = false
  let resistance = 0, tension = 0, cargoIntegrity = 100, scraping = false, latchLength = 0
  let lungeAt = 0, stunUntil = 0, nextLunge = 0, broodSpawned = false, addCount = 0, cooldownUntil = 0
  const byTick = new Map<number, ExpeditionCommand[]>(), history: ExpeditionCommand[] = [], events: ExpeditionEvent[] = []
  const tip = () => route.points.at(-1)!
  const jellyStart = region.targets.find(t => t.id === 'bell-jellies')
  const lanes = chart.includes('migration') ? [-2, -1, 0, 1, 2] : [-1, 0, 1]
  const school = jellyStart ? lanes.map((side) => ({
    x: jellyStart.x + side * (lanes.length === 5 ? 6 : 12) + (options.seed % 13) - 6,
    y: jellyStart.y + side * (lanes.length === 5 ? 7 : 14), laneY: jellyStart.y + side * (lanes.length === 5 ? 7 : 14), penned: false,
  })) : []
  const swimmers = new Map(region.targets.filter(t=>version===2 && !['reliquary','cursed-reliquary','bell-jellies'].includes(t.id)).map(t=>
    [t.id,createSwimmer(t.id,options.seed,t,t.radius*(hunt?.stage==='hunt' && t.id===quarry?.target ? 1.08 : 1)*
      (chart.includes('titanic') && ['mawspawn','ossuary-saint','hollow-leviathan'].includes(t.id)?1.2:1))]))
  const schoolPoses: SwimPose[] = school.map(()=>swimPose(1,0,0,'cruise',.24))
  let hookedPose:SwimPose|undefined
  let swimmingBrood:Swimmer[] = []
  const eligible = (id: ExpeditionTarget) => required.includes(id) && !banked.includes(id) &&
    !(id === 'salt-witness' && (bargain === 'free' || bargain === 'trade'))
  function emit(type: EventName, id = contact) {
    events.push(id ? { tick, type, targetId: id } : { tick, type })
  }
  function nearExit() {
    return Boolean(passage && phase === 'steering' && distance(tip(),passage) <= 42 && visible(tip(),passage,0))
  }
  function finish(outcome: 'aborted' | 'broken') {
    phase = outcome
    emit(outcome)
    physics.dispose()
  }
  function resetBody() {
    physics.dispose()
    physics = createHookPhysics(tip(), rig.steerSpeed, rig.build === 2, options.seed)
    steer = { x: 0, y: 0 }
  }
  function dock() {
    if (phase !== 'steering' || (bank === region.mooring.id && route.length === 0) || !mooringOpen || distance(tip(), region.mooring) > region.mooring.radius) return
    bank = region.mooring.id
    route = { points: [anchor()], length: 0 }
    resetBody()
    emit('docked')
  }
  function bankCatch() {
    if (!contact || !eligible(contact)) throw new Error('Ineligible Hollow bank')
    banked.push(contact)
    emit('banked')
    if (expeditionComplete(options.order, banked, bargain)) {
      phase = 'hauled'
      emit('hauled')
      physics.dispose()
    } else {
      phase = 'banked'
      physics.dispose()
    }
  }

  // Jellies turn away from the nearest visible chain span. Keep them in their
  // tidal lane, so approaching from the far side can drive the school away from its pen.
  function herd() {
    if (!jellyStart || !eligible('bell-jellies') || contact || school.every(j => j.penned)) return
    for (const [index,jelly] of school.entries()) {
      if (jelly.penned) continue
      let fence = tip(), gap = distance(jelly, fence)
      for (let i = 1; i < route.points.length; i++) {
        const p = closest(route.points[i - 1], route.points[i], jelly), d = distance(jelly, p)
        if (d < gap && visible(p, jelly, 0)) { fence = p; gap = d }
      }
      if (gap >= 65 || !visible(fence, jelly, 0)) {
        if (version===2) {
          const phase = (tick+options.seed%163)*.034 + index*.63
          const delta = {x:strokeStep(.20*Math.cos(phase)),y:strokeStep(.13*Math.cos(phase*1.5+index)+.025*(jelly.laneY-jelly.y))}
          const next = moveWithinWalls(jelly,delta,(a,b)=>visible(a,b,7))
          schoolPoses[index]=swimPose(next.x-jelly.x,next.y-jelly.y,schoolPoses[index].heading,'cruise',.32)
          Object.assign(jelly,next)
        }
        continue
      }
      const pressure = (65 - gap) * .14 / Math.max(1, gap)
      const delta = { x: (jelly.x - fence.x) * pressure, y: (jelly.y - fence.y) * pressure + (jelly.laneY - jelly.y) * .12 }
      const next=moveWithinWalls(jelly, delta, (a, b) => visible(a, b, 7))
      if (version===2) schoolPoses[index]=swimPose(next.x-jelly.x,next.y-jelly.y,schoolPoses[index].heading,'flee',.78)
      Object.assign(jelly,next)
      if (distance(jelly, region.pocket) <= region.pocket.radius) jelly.penned = true
    }
    if (school.every(j => j.penned)) emit('school-penned', 'bell-jellies')
  }
  function creatures(): (RegionTarget & Swimmer)[] {
    return region.targets.filter(t => eligible(t.id)).map(original => {
      const t = hunt?.stage === 'hunt' && quarry?.target === original.id ? {...original,name:quarry.name,radius:original.radius*1.08} : original
      if (t.id === contact) return { ...t, ...tip(), ...(hookedPose && {swim:{...hookedPose}}) }
      if (t.id === 'bell-jellies') return {
        ...t,
        x: school.reduce((sum, j) => sum + j.x, 0) / school.length, y: school.reduce((sum, j) => sum + j.y, 0) / school.length, ...(version===2 && {swim:{...schoolPoses[0]}})
      }
      const body=swimmers.get(t.id)?.read()
      const enlarged=chart.includes('titanic') && ['mawspawn', 'ossuary-saint', 'hollow-leviathan'].includes(t.id)
      return { ...t, ...body, radius:enlarged ? t.radius*1.2 : t.radius }
    })
  }
  function swim(load = false) {
    const from = tip(), factor = load ? .6 : 1
    const delta = physics.step(from, { x: steer.x * factor, y: steer.y * factor }, tick)
    const end = moveWithinWalls(from, delta, (a, b) => visible(a, b, load ? 14 : hookRadius))
    route = extendRouteIn(route, end, rig.reach, visible).route
    physics.constrain(from, delta, tip())
    if (load) return
    if (!mooringOpen && distance(tip(), region.mooring) <= region.mooring.radius) { mooringOpen = true; emit('mooring-reached') }
    herd()
    for (const creature of creatures()) {
      if (!fieldNote && hunt && hunt.stage !== 'hunt' && quarry?.target === creature.id && distance(tip(),creature) < (kit?.lens ? 120 : 90) && visible(tip(),creature,0)) {
        fieldNote = true
        emit('field-note', creature.id)
      }
      if (creature.id === 'bell-jellies' && !school.every(j => j.penned)) continue
      const near = closest(from, tip(), creature)
      if (distance(near, creature) > creature.radius + hookRadius || !visible(near, creature, 0)) continue
      // The Saint can only be hooked at the exposed underside of its shell.
      if (creature.id === 'ossuary-saint') continue
      latch(creature.id)
      return
    }
  }
  const isBoss = () => contact === 'mawspawn' || contact === 'ossuary-saint' || contact === 'hollow-leviathan'
  const isCargo = () => contact === 'reliquary' || contact === 'cursed-reliquary'
  const cursedFlare = () => contact === 'cursed-reliquary' && (tick - latchTick) % 180 >= 115
  function latch(id: ExpeditionTarget) {
    vented = false
    hookedPose = undefined
    if (version===2) {
      const swim=creatures().find(t=>t.id===id)?.swim
      if (swim) hookedPose={...swim,gait:'struggle'}
    }
    contact = id
    phase = 'latched'
    tension = 0
    resistance = isBoss() ? 100 : 0
    if (id === 'ossuary-saint' && hasRule(4)) integrity = Math.min(100,integrity + 15)
    if (isCargo() && chart.includes('hoard')) resistance = 30
    cargoIntegrity = 100
    scraping = false
    addCount = 0
    bossPhase = 1
    broodSpawned = false
    lungeAt = stunUntil = nextLunge = 0
    latchLength = route.length
    latchTick = tick
    resetBody()
    emit('latched')
  }
  function settleWitness(choice: BargainChoice) {
    if (contact !== 'salt-witness' || phase !== 'latched' || bargain) return
    bargain = choice
    if (choice === 'haul') return
    events.push({ tick, type: 'bargain-resolved', targetId: 'salt-witness', choice })
    contact = null
    phase = expeditionComplete(options.order, banked, bargain) ? 'hauled' : 'banked'
    physics.dispose()
  }
  const saintNest = region.targets.find(t => t.id === 'ossuary-saint')
  function armorState() {
    const saint=saintNest && {...saintNest,...swimmers.get('ossuary-saint')?.read()}
    if (!saint || !eligible('ossuary-saint')) return undefined
    const approaching = phase === 'steering' && distance(tip(), saint) < 110
    if (!approaching && contact !== 'ossuary-saint') return undefined
    const beat = (tick + options.seed % 150) % 150
    const natural = beat >= 84
    const ticks = natural ? 150 - beat : 84 - beat
    const angle = contact === 'ossuary-saint' || (tip().y >= saint.y + 11 && distance(tip(), saint) <= saint.radius + 17 &&
      visible(tip(), saint, 0))
    return { open: natural || tick < priedUntil, ticks: tick < priedUntil ? priedUntil - tick : ticks,
      eligible: angle && natural && tick >= priedUntil }
  }
  function pry() {
    if (!armorState()?.eligible) return
    priedUntil = tick + 110
    if (!contact) latch('ossuary-saint')
    emit('plate-pried')
  }
  function stun() {
    lungeAt = 0
    stunUntil = tick + 90
    nextLunge = tick + 390
    emit('mantle-stunned')
  }
  function utility() {
    if (!contact || tick < cooldownUntil) return
    if (lungeAt && rig.build === 2) stun()
    else if (addCount && tension <= 55) { addCount = 0; emit('brood-cleared') }
    else if (rig.build === 1) tension = Math.max(0, tension - 24)
    else return
    cooldownUntil = tick + Math.max(30, 210 - rig.utilityCooldownReduction)
  }
  function fieldEligible() {
    return Boolean(second && contact && (phase === 'latched' || phase === 'reeling') && tick >= secondReady &&
      !(kit?.tool === 'lung' && vented) && (tension > 0 || (second.damage > 0 && resistance > 0)))
  }
  function useFieldTool() {
    if (!second || !fieldEligible()) return
    tension = Math.max(0,tension - second.relief)
    resistance = Math.max(0,resistance - second.damage)
    secondReady = tick + second.cooldown
    if (kit?.tool === 'lung') vented = true
    emit('field-utility')
  }
  function fightBoss(held: boolean) {
    const leviathan = contact === 'hollow-leviathan'
    if (contact === 'ossuary-saint' && tick === priedUntil) emit('armor-restored')
    if (held && (contact !== 'ossuary-saint' || armorState()?.open)) {
      const heavy = hasRule(1) ? 1.35 : 1
      const overload = hasRule(2) && tension > rig.safeTension ? 1.4 : 1
      const exposed = (tick < stunUntil ? 2.8 : 1) * heavy * overload
      resistance = Math.max(0, resistance - rig.hookPower * (chart.includes('titanic') ? .064 : .08) * exposed * seconds)
    }
    const nextPhase = resistance <= 30 ? 3 : resistance <= (leviathan ? 70 : 55) ? 2 : 1
    if (nextPhase !== bossPhase) {
      bossPhase = nextPhase
      emit('phase-changed')
    }
    if (contact !== 'ossuary-saint' && resistance > 0 && bossPhase >= 2 && !lungeAt && tick >= nextLunge) {
      lungeAt = tick + (leviathan && bossPhase === 3 ? 36 : 45)
      emit('lunge-warned')
    }
    if (lungeAt && tick >= lungeAt) {
      if (!held) stun()
      else {
        integrity = Math.max(0, integrity - (leviathan ? 30 : 22))
        tension = Math.min(100, tension + 28)
        lungeAt = 0
        nextLunge = tick + 330
        emit('lunge-hit')
      }
    }
    if (!broodSpawned && resistance <= 30) { broodSpawned = true; addCount = leviathan ? 4 : 3; emit('brood-spawned') }
  }
  function pull() {
    const held = phase === 'reeling', boss = isBoss(), cargo = isCargo()
    const releaseBonus = !held && lungeAt && hasRule(16) ? 30 : 0
    if (boss) fightBoss(held)
    if (chart.includes('restless') && held && (tick - latchTick) % 180 === 179) {
      tension = Math.min(100, tension + 30)
      integrity = Math.max(0, integrity - 5)
    }
    if (held && cargo && chart.includes('hoard')) resistance = Math.max(0, resistance - rig.hookPower * seconds)
    if (held && cargo && chart.includes('brittle') && tension > 48) cargoIntegrity = Math.max(0, cargoIntegrity - 10 * seconds)
    if (held) {
      const extraLoad = cursedFlare() ? 3.5 : boss ? 1.25 : .65
      tension = Math.min(100, tension + (rig.tensionLoad * extraLoad + addCount * 3) * seconds)
      const payout = cargo && resistance > 0 ? 0 : boss ? Math.max(0, route.length - latchLength * resistance / 100) : route.length
      const next = retractRoute(route, Math.min(payout, rig.reelSpeed * seconds * (boss ? .7 : 1)))
      if (cargo && !visible(tip(), next.points.at(-1)!, 14)) {
        if (!scraping) emit('cargo-scraped')
        scraping = true
        cargoIntegrity = Math.max(0, cargoIntegrity - 18 * seconds)
      } else {
        route = next
        scraping = false
      }
      integrity = Math.max(0, integrity - Math.max(0, tension - rig.safeTension) * rig.wearCoefficient * seconds)
    } else {
      tension = Math.max(0, tension - (rig.reliefRate + releaseBonus + (boss ? rig.bossReliefBonus : 0)) * seconds)
      if (cargo && (steer.x || steer.y)) { swim(true); scraping = false }
    }
    if (!integrity && hasRule(8) && !anchorSpent) {
      anchorSpent = true
      integrity = 1
      tension = 0
    }
    if (!integrity || !cargoIntegrity) finish('broken')
    else if (held && route.length === 0 && resistance === 0) bankCatch()
  }
  function cue() {
    if (phase === 'crossed') return 'Crossed the passage into the next depth.'
    if (nearExit()) return options.exitOpen ? 'The stair is open. Cross to the next depth or return to your haul.' : 'The lower stair is sealed until the chamber’s guardian is banked.'
    if (phase === 'hauled' && !contact && bargain === 'free') return 'The Witness swims free. Ree will hear its account.'
    if (phase === 'hauled' && !contact && bargain === 'trade') return 'The Witness has left its salt in trade.'
    if (terminal(phase)) return phase === 'hauled' ? 'Order banked.' : phase === 'aborted' ? 'Returned to the checkpoint.' : 'The haul was lost.'
    if (phase === 'banked' && !contact) return 'The Witness has gone. Continue the expedition or return to town.'
    if (phase === 'banked') return 'Catch secured. Continue from this anchor or return with the haul.'
    if (!contact) {
      const plate = armorState()
      if (plate) return plate.eligible ? 'The lower plate is exposed. Pry now.' :
        'Circle beneath the Saint. Wait for its lower plate to open, then pry.'
      if (eligible('bell-jellies') && distance(tip(), region.pocket) < 270) return school.every(j => j.penned) ?
        'The school is penned. Touch the cluster to latch.' : 'Get west of the school. Use the hook and chain to drive it into the eastern pocket.'
      return 'Steer to a specimen. Touch ' + region.mooring.name + ' to discover its Bell.'
    }
    if (contact === 'salt-witness') return bargain ? 'Reel the Witness home.' :
      '“Will you loosen the hook?” Free the Witness, trade for salt, or haul it home.'
    if (chart.includes('restless') && (tick - latchTick) % 180 >= 144) return 'Surge rising. Ease the chain before the crest.'
    if (isCargo() && resistance > 0) return 'Plated hoard. Reel until the locks give.'
    if (isCargo() && chart.includes('brittle') && tension > 40) return 'Brittle cargo. Ease the chain below 48% tension.'
    if (cursedFlare() && !scraping) return 'The curse flares. Ease the chain until its light fades.'
    if (isCargo()) return scraping ? 'Cargo scraping! Release and steer away from the rock, then reel.' :
      'Carry the reliquary home. Release to steer the load around tight corners.'
    if (contact === 'bell-jellies') return 'Reel the penned school back to your anchor.'
    if (lungeAt) return 'Lunge! Release the reel before the strike, or interrupt with a Storm Core.'
    if (tick < stunUntil) return 'Mantle exposed. Reel during the stun.'
    if (addCount) return 'Brood on the chain. Ease below 55 tension and use the utility to clear them.'
    if (contact === 'ossuary-saint') return armorState()?.open ?
      'The shell is open. Pull on the mantle, or pry to hold it open longer.' : 'Armor renewed. Ease the chain until the plates turn.'
    if (contact === 'hollow-leviathan') return bossPhase === 1 ? 'Draw back the first mantle. The pale eyes open at 70% resistance.' :
      'Watch the pale eyes. Release for the strike and pull during its recoil.'
    return tension >= 65 ? 'Ease tension before the chain wears.' : 'Reel the glowing mantle. Watch for a lunge at half resistance.'
  }
  function step() {
    tick++
    const inputs = byTick.get(tick) ?? []
    byTick.delete(tick)
    if (inputs.some(cmd => cmd.type === 'abort')) { finish('aborted'); return }
    if (inputs.some(cmd=>cmd.type === 'cross-passage') && options.exitOpen && nearExit()) {
      phase = 'crossed'
      emit('passage-crossed')
      physics.dispose()
      return
    }
    for (const cmd of inputs) {
      if (cmd.type === 'dock') dock()
      if (cmd.type === 'continue' && phase === 'banked') { contact = null; phase = 'steering'; tension = resistance = 0; resetBody() }
      if (cmd.type === 'utility') utility()
      if (cmd.type === 'utility-two') useFieldTool()
      if (cmd.type === 'pry') pry()
      if (cmd.type === 'free' || cmd.type === 'trade' || cmd.type === 'haul') settleWitness(cmd.type)
      if (cmd.type === 'steer') steer = { x: cmd.x, y: cmd.y }
      if (cmd.type === 'reel-start' && phase === 'latched' && (contact !== 'salt-witness' || bargain === 'haul')) phase = 'reeling'
      if (cmd.type === 'reel-stop' && phase === 'reeling') { phase = 'latched'; resetBody() }
    }
    for (const [id,swimmer] of swimmers) {
      if (eligible(id) && id!==contact) swimmer.advance(tick,tip(),visible)
    }
    const start = tip()
    if (phase === 'steering') swim()
    else if (phase === 'reeling' || phase === 'latched') pull()
    if (hookedPose && contact) hookedPose=swimPose(tip().x-start.x,tip().y-start.y,hookedPose.heading,'struggle',
      contact==='salt-witness' && !bargain ? .30 : phase==='reeling' ? .92 : .50)
    if (version===2) {
      // Brood pursue different links along the loaded chain; local body waves
      // keep the school moving even when the parent is held against the brake.
      const previous=swimmingBrood
      swimmingBrood=Array.from({length:addCount},(_,i)=>{
        const t=tick*.073+i*2.1
        const link=retractRoute(route,20+i*26+strokeStep(4*Math.sin(t))).points.at(-1)!
        const goal=moveWithinWalls(link,{x:strokeStep(7*Math.sin(t)),y:strokeStep(5*Math.cos(t*.87+i))},(a,b)=>visible(a,b,3))
        const old=previous[i] ?? link
        const gap=distance(old,goal), maxStep=4
        const next=moveWithinWalls(old,{x:(goal.x-old.x)*Math.min(1,maxStep/(gap||1)),y:(goal.y-old.y)*Math.min(1,maxStep/(gap||1))},(a,b)=>visible(a,b,3))
        return {...next,swim:swimPose(next.x-old.x,next.y-old.y,previous[i]?.swim?.heading ?? 0,'rush',.78)}
      })
    }
  }
  function enqueue(cmd: ExpeditionCommand) {
    if (disposed || terminal(phase)) throw new Error('Expedition has ended')
    if (!cmd || !Number.isSafeInteger(cmd.tick) || cmd.tick <= tick) throw new RangeError('Expedition command needs a future tick')
    if (cmd.type === 'steer' ? ![cmd.x, cmd.y].every(v => Number.isFinite(v) && Math.abs(v) <= 1) : !buttons.includes(cmd.type)) {
      throw new RangeError('Invalid expedition input')
    }
    const safe = { ...cmd }
    const batch = byTick.get(cmd.tick) ?? []
    batch.push(safe); byTick.set(cmd.tick, batch); history.push(safe)
  }
  function snapshot(): ExpeditionSnapshot {
    const adds: Swimmer[] = swimmingBrood.map(p=>({...p,swim:{...p.swim!}}))
    for (let i = 0; version===1 && i < addCount; i++) adds.push(copy(retractRoute(route, 20 + i * 26).points.at(-1)!))
    return {
      tick, phase, hook: copy(tip()), route: route.points.map(copy), length: route.length, reach: rig.reach, integrity,
      targets: creatures(), school: eligible('bell-jellies') && !contact ? school.map((j,i)=>({...copy(j), ...(version===2 && {swim:{...schoolPoses[i]}})})) : [], adds,
      mooringOpen, bank, banked: [...banked], contact, tension, resistance, cargoIntegrity, cue: cue(),
      ...(passage && {exit:{...passage,open:Boolean(options.exitOpen),nearby:nearExit()}}),
      ...(hunt && quarry && {quarry:{id:hunt.id,name:quarry.name,stage:hunt.stage,observed:fieldNote,target:quarry.target}}),
      ...(second && {second:{name:second.name,eligible:fieldEligible(),cooldownTicks:Math.max(0,secondReady-tick)}}),
      ...(bargain || contact === 'salt-witness' ? { bargain: bargain ?? 'offered' } : {}),
      ...(armorState() && { armor: armorState() }), ...(isBoss() && { bossPhase }),
    }
  }
  function advance(ms: number) {
    if (disposed || !Number.isFinite(ms) || ms < 0) throw new RangeError('Invalid expedition advance')
    accumulator += ms * ticksPerSecond
    while (accumulator >= 1000 && !terminal(phase)) { step(); accumulator -= 1000 }
    return snapshot()
  }
  return {
    snapshot, advance, enqueue, commands: () => history.map(c => ({ ...c })), events: () => events.map(e => ({ ...e })),
    dispose() { disposed = true; physics.dispose() }
  }
}
