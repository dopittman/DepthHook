import { createSwimmer, swimPose, type Swimmer } from './aquatic-motion.js'
import { fieldAction, validKit, type FieldLoadout } from './field-kit.js'
import { baseDiveRig, type DiveTuning } from './dive-params.js'
import { eelPool, whiteEel, type ChaseLoadout } from './chase-items.js'
import { oddaRubble } from './town.js'
import { createHookPhysics } from './hook-physics.js'
import { canOccupy, clearance, clearSegment, emberWisp, jawGrate, moveHook, verge, vergeMooring } from './cavern.js'
import { firstContact, ticksPerSecond, type Point, type Species, type Threat } from './domain.js'
import { between, distance, extendRoute, hookRadius, retractRoute, type ChainRoute } from './dive-route.js'
import { burnLantern, isLanternState, lightRadius, type LanternState } from './lantern.js'

export type DiveCommand =
  | { tick: number, type: 'steer', x: number, y: number }
  | { tick: number, type: 'swing', x: number }
  | { tick: number, type: 'abort' | 'reel-start' | 'reel-stop' | 'dock' | 'lantern-toggle' | 'service' | 'utility' | 'rescue' | 'jaw' | 'utility-two' }
type Terminal = 'deflected' | 'aborted' | 'escaped' | 'broken' | 'hauled'
export type DivePhase = 'steering' | 'latched' | 'reeling' | Terminal
export type DiveTarget = Swimmer & { id: string, species: Species, radius: number }
export type DiveBank = 'town' | typeof vergeMooring.id
export type DiveEvent = {
  tick: number, type: Terminal | 'grazed' | 'latched' | 'reel-started' | 'reel-stopped' | 'stressed' |
    'mooring-reached' | 'mooring-docked' | 'mooring-serviced' | 'line-threatened' | 'line-bitten' |
    'passage-opened' | 'current-ridden' | 'chain-stabilized' | 'surge-interrupted' | 'echo-latched' | 'echo-hauled' |
    'armor-restored' | 'last-light' | 'plate-hooked' | 'plate-pried' | 'wisp-startled' |
    'chase-started' | 'chase-evaded' | 'rescue-started' | 'odda-rescued' | 'eel-sighted' | 'grate-opened' | 'jaw-broke-armor' | 'field-utility', targetId?: string
}
export type DiveSnapshot = {
  tick: number, phase: DivePhase, hook: Point, velocity: Point, targets: DiveTarget[],
  route: Point[], length: number, reach: number, integrity: number,
  contact: { targetId: string, tick: number } | null,
  capture: { resistance: number, maxResistance: number, tension: number, swing: number, scraping: boolean, snagged: boolean } | null,
  threat: Threat | null,
  encounter?: { kind: 'Wrestle' | 'Pry' | 'Stalk' | 'Chase', targetId: string, cue: string },
  layoutSeed?: number,
  priedShell?: true,
  second?: { name:string, eligible:boolean, cooldownTicks:number }
  lamp?: FieldLoadout['lamp']
  chaseItems?: ChaseLoadout & { eelSighted: boolean, jawUse?: 'grate' | 'armor' },
  rescue?: { nearby: boolean, carrying: boolean, arrived: boolean },
  passage?: { open: boolean },
  utility?: { name: string, cooldownTicks: number, activeTicks: number, eligible: boolean, echoTargetId?: string },
  mooring?: { open: boolean, nearby: boolean, bank: DiveBank },
  lantern?: LanternState & { radius: number, biteWarning: boolean, reachLimited: boolean },
}

export { baseDiveRig, type DiveTuning } from './dive-params.js'

export interface DiveCheckpoint {
  kit?: FieldLoadout
  capturedIds: readonly string[]
  integrity: number
  mooring?: { open: boolean, start: DiveBank }
  lantern?: LanternState
  chaseItems?: ChaseLoadout
  oddaRescued?: boolean
  passageOpen?: boolean
  encounters?: true
  layoutSeed?: number
  priedShell?: true
}
export const currentDiveVersion = 3
export type DivePhysicsVersion = 1 | 2 | 3
const traits = {
  wisp: { mass: 1, resistance: 80, armor: 1 },
  gutfin: { mass: 1.5, resistance: 95, armor: 1 },
  shardback: { mass: 2, resistance: 100, armor: 2 },
  'chain-eater': { mass: 2, resistance: 110, armor: 1 },
} as const
const latchAllowance = hookRadius + 4
const dt = 1 / ticksPerSecond
const uniqueRule = { weightOfSins: 1, unyieldingWinch: 2, mawCoil: 4, lastLight: 8, fathomBell: 16 } as const

const landing = { x: vergeMooring.x, y: vergeMooring.y }
function nearLanding(point: Point, layoutSeed?: number, grateOpen = false) {
  return distance(point, landing) <= vergeMooring.radius && clearSegment(point, landing, hookRadius, false, layoutSeed, grateOpen)
}
function closestPoint(start: Point, end: Point, point: Point) {
  const dx = end.x - start.x, dy = end.y - start.y
  const squaredLength = dx * dx + dy * dy
  if (!squaredLength) return start
  const along = ((point.x - start.x) * dx + (point.y - start.y) * dy) / squaredLength
  return between(start, end, Math.max(0, Math.min(1, along)))
}
function touchesLanding(start: Point, end: Point, layoutSeed?: number, grateOpen = false) {
  return nearLanding(closestPoint(start, end, landing), layoutSeed, grateOpen)
}

// Walk only the portion removed by this pull. It may turn several corners in
// one tick, so sweeping directly between the two tips could cross solid rock.
function retractedAcrossLanding(previous: ChainRoute, next: ChainRoute, layoutSeed?: number, grateOpen = false) {
  for (let i = previous.points.length - 1; i >= next.points.length; i--) {
    if (touchesLanding(previous.points[i], previous.points[i - 1], layoutSeed, grateOpen)) return true
  }
  return touchesLanding(previous.points[next.points.length - 1], next.points.at(-1)!, layoutSeed, grateOpen)
}

const dimSpawns = [...verge.creatures, emberWisp]
function targetsAt(seed: number, tick: number, version: DivePhysicsVersion, rareActive: boolean, layoutSeed?: number, grateOpen = false): DiveTarget[] {
  return (rareActive ? dimSpawns : verge.creatures).map((spawn, index) => {
    const period = 132 + index * 32
    const cycle = ((seed + tick + index * 37) % period) / period
    const drift = (4 * Math.abs(cycle - 0.5) - 1) * (9 + index)
    if (version === 2) {
      const bobPeriod = 86 + index * 14
      const halfWave = Math.abs(2 * ((seed + tick + index * 19) % bobPeriod) / bobPeriod - 1)
      const bob = (2 * halfWave * halfWave * (3 - 2 * halfWave) - 1) * (4 + index)
      return { ...spawn, ...moveHook(spawn, { x: drift, y: bob }, spawn.radius, false, layoutSeed, grateOpen) }
    }
    const p = { x: spawn.x + drift, y: spawn.y }
    return { ...spawn, ...(canOccupy(p, hookRadius, false, layoutSeed, grateOpen) ? p : {}) }
  })
}

function sweptContact(a: Point, b: Point, before: DiveTarget[], after: DiveTarget[], passageOpen: boolean, layoutSeed?: number, grateOpen = false) {
  let earliest: { target: DiveTarget, hook: Point, fraction: number, grazed: boolean } | null = null
  for (let i = 0; i < after.length; i++) {
    const target = after[i], previous = before.find(t => t.id === target.id) ?? target
    const body = { ...target, ...traits[target.species], radius: target.radius + latchAllowance }
    const hit = firstContact(a, b, [{ ...body, x: previous.x, y: previous.y }], [body])
    if (!hit || (earliest && (hit.fraction > earliest.fraction ||
        (hit.fraction === earliest.fraction && target.id >= earliest.target.id)))) continue
    const hook = between(a, b, hit.fraction), center = between(previous, target, hit.fraction)
    if (!clearSegment(hook, center, 0, passageOpen, layoutSeed, grateOpen)) continue
    // A shallow angle of incidence identifies contact along the outer edge,
    // including when the target's drift is what brought it onto the hook.
    const dx = b.x - a.x - (target.x - previous.x), dy = b.y - a.y - (target.y - previous.y)
    const speed = Math.hypot(dx, dy)
    const impactOffset = speed > 0 ? Math.abs((a.x - previous.x) * dy - (a.y - previous.y) * dx) / speed : distance(a, center)
    earliest = { target, hook, fraction: hit.fraction, grazed: impactOffset >= target.radius }
  }
  return earliest
}

function validateCommand(command: DiveCommand, tick: number): DiveCommand {
  if (!command || !Number.isSafeInteger(command.tick) || command.tick <= tick) throw new RangeError('Dive input must name a future tick')
  const axis = (v: number) => Number.isFinite(v) && Math.abs(v) <= 1
  switch (command.type) {
    case 'steer':
      if (axis(command.x) && axis(command.y)) return { type: command.type, tick: command.tick, x: command.x, y: command.y }
      break
    case 'swing':
      if (axis(command.x)) return { type: command.type, tick: command.tick, x: command.x }
      break
    case 'reel-start': case 'reel-stop': case 'abort': case 'dock': case 'lantern-toggle': case 'service': case 'utility': case 'rescue': case 'jaw': case 'utility-two':
      return { type: command.type, tick: command.tick }
  }
  throw new RangeError('Invalid dive command or control axis')
}

export function createDiveRun(seed: number, commands: readonly DiveCommand[] = [], tuning: DiveTuning = {}, physicsVersion: DivePhysicsVersion = currentDiveVersion, checkpoint?: DiveCheckpoint) {
  if (physicsVersion !== 1 && physicsVersion !== 2 && physicsVersion !== currentDiveVersion) throw new RangeError('Invalid dive physics version')
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid dive seed')
  if (!tuning || typeof tuning !== 'object' || Array.isArray(tuning)) throw new RangeError('Invalid dive tuning')
  for (const [key, value] of Object.entries(tuning)) {
    if (!Object.hasOwn(baseDiveRig, key) || !Number.isFinite(value) || value < 0 ||
        (key === 'massScale' && (value < 0.75 || value > 1.5)) ||
        (key === 'build' && (!Number.isInteger(value) || value > 3)) ||
        (key === 'rules' && (!Number.isInteger(value) || value > 31)) ||
        (key === 'steerSpeed' && (value <= 0 || value > 390)) ||
        (key === 'utilityCooldownReduction' && (!Number.isInteger(value) || value > 120)) ||
        (key === 'reach' && value === 0) || (key === 'safeTension' && value > 100)) throw new RangeError('Invalid dive tuning: ' + key)
  }
  const rig = { ...baseDiveRig, ...tuning }
  const titan = rig.build === 1, storm = rig.build === 2, spectral = rig.build === 3
  const speedLimit = rig.steerSpeed * (titan ? 0.88 : storm ? 1.18 : 1)
  const hasRule = (bit: number) => (rig.rules & bit) !== 0
  if (checkpoint !== undefined && (!checkpoint || !Array.isArray(checkpoint.capturedIds) ||
      !Number.isFinite(checkpoint.integrity) || checkpoint.integrity <= 0 || checkpoint.integrity > 100 ||
      (checkpoint.passageOpen !== undefined && typeof checkpoint.passageOpen !== 'boolean') ||
      new Set(checkpoint.capturedIds).size !== checkpoint.capturedIds.length ||
      checkpoint.capturedIds.some(id => !(checkpoint.chaseItems?.eel === 'caught' && id === whiteEel.id) &&
        !(checkpoint.lantern ? dimSpawns : verge.creatures).some(target => target.id === id)))) {
    throw new RangeError('Invalid dive checkpoint')
  }
  const kit = checkpoint?.kit
  if (kit !== undefined && !validKit(kit)) throw new RangeError('Invalid field kit')
  const second = kit && fieldAction(kit)
  let secondReady = 0, vented = false
  let carrying = false, arrived = false
  const rescueAvailable = checkpoint?.oddaRescued === false
  const items = checkpoint?.chaseItems && { ...checkpoint.chaseItems }
  if (checkpoint?.chaseItems !== undefined && (!items || !checkpoint.encounters || !checkpoint.lantern ||
      typeof items.jaw !== 'boolean' || typeof items.grateOpen !== 'boolean' || (items.grateOpen && !items.jaw) ||
      !['unseen', 'sighted', 'returning', 'caught'].includes(items.eel) || typeof items.candle !== 'boolean' ||
      (items.candle && items.eel !== 'caught'))) throw new RangeError('Invalid chase item checkpoint')
  let grateOpen = items?.grateOpen ?? false, armorBitten = false
  let sightedTick: number | undefined
  const layoutSeed = checkpoint?.layoutSeed
  if ((layoutSeed !== undefined && (!Number.isSafeInteger(layoutSeed) || layoutSeed < 0 || layoutSeed > 0xffffffff)) ||
      (checkpoint?.oddaRescued !== undefined && typeof checkpoint.oddaRescued !== 'boolean') ||
      (checkpoint?.encounters !== undefined && checkpoint.encounters !== true) ||
      (checkpoint?.priedShell !== undefined && (checkpoint.priedShell !== true || !checkpoint.encounters))) {
    throw new RangeError('Invalid dive checkpoint rules')
  }
  const captured = new Set(checkpoint?.capturedIds)
  if (checkpoint?.lantern !== undefined && !isLanternState(checkpoint.lantern)) throw new RangeError('Invalid dive checkpoint lantern')
  const lantern = checkpoint?.lantern && { ...checkpoint.lantern }
  if (items?.candle && lantern) lantern.dimmed = false
  const mooring = checkpoint?.mooring
  if (mooring !== undefined && (!mooring || typeof mooring.open !== 'boolean' ||
      !(mooring.start === 'town' || (mooring.start === vergeMooring.id && mooring.open)))) {
    throw new RangeError('Invalid dive checkpoint mooring')
  }
  let mooringOpen = mooring?.open ?? false, bank: DiveBank = mooring?.start ?? 'town'
  const origin = bank === vergeMooring.id ? landing : verge.origin
  let tick = 0, accumulated = 0, integrity = checkpoint?.integrity ?? 100
  let contact: DiveSnapshot['contact'] = null, capture: DiveSnapshot['capture'] = null, threat: Threat | null = null
  let passageOpen = checkpoint?.passageOpen ?? false
  let currentRidden = false
  let cooldownUntil = 0, activeUntil = 0, lastLightSpent = false
  let echo: { id: string, point: Point, attached: boolean } | undefined
  const encounters = checkpoint?.encounters === true
  let priedShell = checkpoint?.priedShell === true, hookedPlate: Point | undefined
  let spookedAt: number | undefined
  let chase: { point: Point, started: number, evaded: boolean } | undefined
  const swimmers = new Map<string,ReturnType<typeof createSwimmer>>()
  function livingTarget(spawn:DiveTarget):DiveTarget {
    let swimmer = swimmers.get(spawn.id)
    if (!swimmer) {
      swimmer = createSwimmer(spawn.id,seed,spawn,spawn.radius)
      swimmers.set(spawn.id,swimmer)
    }
    if (tick && spawn.id !== contact?.targetId && !(chase && spawn.species==='chain-eater')) {
      swimmer.advance(tick,route.points.at(-1)!, (a,b,r) => clearSegment(a,b,r,passageOpen,layoutSeed,grateOpen))
    }
    return {...spawn,...swimmer.read()}
  }
  function remainingTargets() {
    const rareActive = Boolean(lantern && (lantern.dimmed || kit?.lamp === 'brine') && lantern.fuel > 0) || contact?.targetId === emberWisp.id || echo?.id === emberWisp.id
    const showEmber = rareActive && spookedAt === undefined
    const all = physicsVersion === 3 ? (showEmber ? dimSpawns : verge.creatures).filter(t=>!captured.has(t.id)).map(livingTarget) :
      targetsAt(seed, tick, physicsVersion, showEmber, layoutSeed, grateOpen)
    if (items?.eel === 'returning' && grateOpen) {
      const wave = 1 - 4 * Math.abs(((tick + seed) % 120) / 120 - 0.5)
      all.push(physicsVersion===3 ? livingTarget(whiteEel) : { ...whiteEel, y: whiteEel.y + wave * 13 })
    } else if (items?.eel === 'unseen' && (sightedTick === undefined || tick - sightedTick < 24)) {
      const eel = {...whiteEel,...eelPool}
      if (physicsVersion === 3) {
        const body = livingTarget(eel)
        if (sightedTick !== undefined) {
          Object.assign(body,moveHook(body,{x:(tick-sightedTick)*1.4,y:0},body.radius,passageOpen,layoutSeed,grateOpen))
          body.swim=swimPose(1,0,0,'flee',1)
        }
        all.push(body)
      } else all.push({ ...eel, x: eelPool.x + (sightedTick === undefined ? 0 : (tick - sightedTick) * 1.4) })
    }
    const boss = chase && all.find(t => t.species === 'chain-eater')
    if (boss && chase) Object.assign(boss, chase.point)
    return captured.size ? all.filter(target => !captured.has(target.id)) : all
  }
  let phase: DivePhase = 'steering', terminal = false
  let route: ChainRoute = { points: [{ ...origin }], length: 0 }
  let steer = { x: 0, y: 0 }, velocity = { x: 0, y: 0 }, swingInput = 0
  let targets = remainingTargets()
  let exposure = 0, reachLimited = false
  let nextAttack = 0, bossPhase: 1 | 2 = 1
  let latchOffset = { x: 0, y: 0 }, latchLength = 0
  const byTick = new Map<number, DiveCommand[]>(), history: DiveCommand[] = [], events: DiveEvent[] = []

  let disposed = false
  const hook = () => route.points.at(-1)!
  function enqueue(input: DiveCommand) {
    if (disposed) throw new Error('Dive run disposed')
    const cmd = validateCommand(input, tick)
    const batch = byTick.get(cmd.tick) ?? []
    batch.push(cmd)
    byTick.set(cmd.tick, batch)
    history.push(cmd)
  }
  if (!Array.isArray(commands)) throw new RangeError('Expected a dive recording command list')
  for (const cmd of commands) enqueue(cmd)

  let physics = physicsVersion >= 2 ? createHookPhysics(origin, speedLimit, storm, layoutSeed) : null
  function dispose() {
    physics?.dispose()
    disposed = true
  }

  function emit(type: DiveEvent['type'], targetId = contact?.targetId) {
    events.push(targetId ? { type, tick, targetId } : { type, tick })
  }
  function finish(outcome: Terminal, targetId = contact?.targetId) {
    if (echo && outcome === 'hauled') emit('echo-hauled', echo.id)
    if (outcome !== 'hauled') echo = undefined
    phase = outcome
    terminal = true
    physics?.dispose()
    velocity = { x: 0, y: 0 }
    threat = null
    emit(outcome, targetId)
  }
  function anchorAtLanding() {
    route = { points: [{ ...landing }], length: 0 }
    bank = vergeMooring.id
  }
  function parkAtLanding() {
    anchorAtLanding()
    steer = velocity = { x: 0, y: 0 }
    if (physics) {
      physics.dispose()
      physics = createHookPhysics(landing, speedLimit, storm, layoutSeed)
    }
  }
  function atOpenLanding() {
    return phase === 'steering' && mooringOpen && nearLanding(hook(), layoutSeed, grateOpen)
  }
  function dock() {
    if (bank === vergeMooring.id || !atOpenLanding()) return
    parkAtLanding()
    emit('mooring-docked')
  }
  function service() {
    if (!lantern || lantern.serviceUsed || !atOpenLanding()) return
    parkAtLanding()
    lantern.fuel = integrity = 100
    lantern.serviceUsed = true
    emit('mooring-serviced')
  }
  function legacyStep() {
    const magnitude = Math.hypot(steer.x, steer.y)
    const scale = speedLimit / Math.max(1, magnitude)
    const desired = { x: steer.x * scale, y: steer.y * scale }
    const change = distance(velocity, desired)
    if (change > 0) velocity = between(velocity, desired, Math.min(1, (magnitude ? 960 : 1250) * dt / change))
    return { x: velocity.x * dt, y: velocity.y * dt }
  }
  function steerHook(before: DiveTarget[]) {
    const start = hook()
    const delta = physics ? physics.step(start, steer, tick) : legacyStep()
    if (titan && !passageOpen && (steer.x || steer.y)) {
      const destination = { x: start.x + delta.x, y: start.y + delta.y }
      if (!clearSegment(start, destination, hookRadius, false, layoutSeed, grateOpen) && clearSegment(start, destination, hookRadius, true, layoutSeed, grateOpen)) {
        const paidOut = extendRoute(route, destination, rig.reach, true, layoutSeed, grateOpen).route
        if (!clearSegment(start, paidOut.points.at(-1)!, hookRadius, false, layoutSeed, grateOpen)) {
          passageOpen = true
          emit('passage-opened')
        }
      }
    }
    const end = moveHook(start, delta, hookRadius, passageOpen, layoutSeed, grateOpen)
    const extension = extendRoute(route, end, rig.reach, passageOpen, layoutSeed, grateOpen)
    const proposed = extension.route
    const tip = proposed.points.at(-1)!
    let touchable = carrying ? [] : targets
    if (items?.eel === 'unseen') touchable = touchable.filter(t => t.id !== whiteEel.id)
    if (hookedPlate) touchable = touchable.filter(t => t.species !== 'shardback')
    if (chase && !chase.evaded) touchable = touchable.filter(t => t.species !== 'chain-eater')
    const hit = sweptContact(start, tip, before, touchable, passageOpen, layoutSeed, grateOpen)
    if (!currentRidden && 'ridingCurrent' in delta && delta.ridingCurrent && distance(start, hit?.hook ?? tip) > 0) {
      currentRidden = true
      emit('current-ridden')
    }
    reachLimited = extension.atReach && !hit
    if (mooring && !mooringOpen && touchesLanding(start, hit?.hook ?? tip, layoutSeed, grateOpen)) {
      mooringOpen = true
      emit('mooring-reached')
    }
    if (!hit) {
      route = proposed
      velocity = physics ? physics.constrain(start, delta, tip) : { x: (tip.x - start.x) / dt, y: (tip.y - start.y) / dt }
      return
    }
    route = extendRoute(route, hit.hook, rig.reach, passageOpen, layoutSeed, grateOpen).route
    const target = hit.target, stats = traits[target.species]
    if (encounters && target.species === 'chain-eater' && !chase) {
      chase = { point: { x: target.x, y: target.y }, started: tick, evaded: false }
      emit('chase-started', target.id)
      velocity = physics ? physics.constrain(start, delta, hit.hook) : velocity
      return
    }
    if (encounters && target.id === emberWisp.id && !spectral && (items?.candle || distance(start, tip) / dt > 95)) {
      spookedAt = tick
      emit('wisp-startled', target.id)
      targets = targets.filter(t => t !== target)
      route = proposed
      velocity = physics ? physics.constrain(start, delta, tip) : velocity
      return
    }
    if (hit.grazed) emit('grazed', target.id)
    if (stats.armor > rig.penetration && !(target.species === 'shardback' && priedShell)) {
      if (encounters && target.species === 'shardback' && hit.hook.y >= target.y + target.radius * 0.45) {
        hookedPlate = { ...hit.hook }
        velocity = physics ? physics.constrain(start, delta, hit.hook) : velocity
        emit('plate-hooked', target.id)
        return
      }
      return finish('deflected', target.id)
    }
    latchLength = route.length
    latchOffset = { x: target.x - hook().x, y: target.y - hook().y }
    steer = velocity = { x: 0, y: 0 }
    phase = 'latched'
    physics?.dispose()
    contact = { targetId: target.id, tick }
    capture = { resistance: stats.resistance, maxResistance: stats.resistance, tension: 0, swing: 0, scraping: false, snagged: false }
    nextAttack = tick + 60 + 29
    emit('latched')
    if (hasRule(uniqueRule.mawCoil) && stats.armor > 1 && integrity < 100) {
      integrity = Math.min(100, integrity + 15)
      emit('armor-restored')
    }
  }

  function jawUse(): 'grate' | 'armor' | undefined {
    if (!items?.jaw || terminal || carrying) return
    const shard = targets.find(t => t.species === 'shardback')
    if (shard && !priedShell && !armorBitten && (contact?.targetId === shard.id ||
        (phase === 'steering' && distance(shard, hook()) <= 65 && clearSegment(hook(), shard, 0, passageOpen, layoutSeed, grateOpen)))) return 'armor'
    if (phase !== 'steering' || grateOpen) return
    for (const y of [jawGrate.y - hookRadius, jawGrate.y + jawGrate.height + hookRadius]) {
      const mouth = { x: jawGrate.x + jawGrate.width / 2, y }
      if (distance(mouth, hook()) <= 46 && clearSegment(hook(), mouth, hookRadius, passageOpen, layoutSeed, grateOpen)) return 'grate'
    }
  }
  function biteJaw() {
    const use = jawUse()
    if (use === 'grate') {
      grateOpen = true
      emit('grate-opened')
    } else if (use === 'armor') {
      priedShell = armorBitten = true
      hookedPlate = undefined
      if (capture) capture.resistance = Math.max(0, capture.resistance - 30)
      emit('jaw-broke-armor', 'shardback')
    }
  }

  function updateEncounter() {
    if (items?.eel === 'unseen' && sightedTick === undefined && lantern && distance(hook(), eelPool) <= Math.min(85, lightRadius(lantern)) &&
        clearSegment(hook(), eelPool, 0, passageOpen, layoutSeed, grateOpen)) {
      sightedTick = tick
      emit('eel-sighted', whiteEel.id)
    }
    if (hookedPlate && (Math.abs(hook().x - hookedPlate.x) > 32 || hook().y < hookedPlate.y - 36)) hookedPlate = undefined
    if (hookedPlate && hook().y >= hookedPlate.y + 16) {
      priedShell = true
      hookedPlate = undefined
      emit('plate-pried', 'shardback')
    }
    if (spookedAt !== undefined && tick - spookedAt >= 30 && distance(hook(), emberWisp) > 55) {
      spookedAt = undefined
    }
    if (!chase || chase.evaded || chase.started === tick) return
    const boss = targets.find(t => t.species === 'chain-eater')!
    // Find the nearest visible link, then follow that segment toward the hook.
    // Paying out and taking up chain both change the route during the pursuit.
    let aim = hook(), nearest = Infinity
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1], b = route.points[i]
      const link = closestPoint(a, b, chase.point)
      const gap = distance(link, chase.point)
      if (gap <= nearest && clearSegment(chase.point, link, hookRadius, passageOpen, layoutSeed, grateOpen)) {
        nearest = gap
        aim = gap > 4 ? link : b
      }
    }
    const travel = (lantern?.dimmed && lantern.fuel > 0 ? 52 : 78) * dt
    const toward = between(chase.point, aim, Math.min(1, travel / Math.max(1, distance(chase.point, aim))))
    chase.point = moveHook(chase.point, { x: toward.x - chase.point.x, y: toward.y - chase.point.y },
      boss.radius, passageOpen, layoutSeed, grateOpen)
    if (boss.swim) boss.swim = swimPose(chase.point.x-boss.x,chase.point.y-boss.y,boss.swim.heading,'rush',1)
    Object.assign(boss, chase.point)
    const gap = distance(hook(), chase.point)
    if (gap >= (lantern?.dimmed && lantern.fuel > 0 ? 48 : 60)) {
      chase.evaded = true
      emit('chase-evaded', boss.id)
    } else if (tick - chase.started >= 36 && gap <= boss.radius + hookRadius) {
      integrity = Math.max(0, integrity - 25)
      emit('line-bitten', boss.id)
      finish(integrity === 0 && !surviveBreak() ? 'broken' : 'escaped', boss.id)
    }
  }

  function encounterCue(): DiveSnapshot['encounter'] {
    if (!encounters || terminal) return
    if (contact) return { kind: 'Wrestle', targetId: contact.targetId, cue: 'Reel to haul. Release when tension rises.' }
    if (hookedPlate) return { kind: 'Pry', targetId: 'shardback', cue: 'Plate hooked. Pull down to peel it away.' }
    if (chase) return { kind: 'Chase', targetId: 'chain-eater', cue: chase.evaded ?
      'The Chain-Eater is tired. Turn back and touch it to latch.' : 'It is following your chain. Steer away. Dim light slows it.' }
    if (spookedAt !== undefined && lantern?.dimmed) {
      return { kind: 'Stalk', targetId: emberWisp.id, cue: 'Ember Wisp fled. Back away, then creep in.' }
    }
    const visible = targets.filter(t => distance(t, hook()) <= 125 && clearSegment(hook(), t, 0, passageOpen, layoutSeed, grateOpen))
    visible.sort((a, b) => distance(a, hook()) - distance(b, hook()))
    const t = visible[0]
    if (!t) return
    if (t.id === whiteEel.id) return { kind: 'Wrestle', targetId: t.id, cue: items?.eel === 'unseen' ?
      'A White Eel slips toward the barred shaft. Look for it on a later dive.' : 'The White Eel has returned. Haul it to earn its candle.' }
    if (t.id === emberWisp.id) return { kind: 'Stalk', targetId: t.id, cue: 'Keep the lantern dim. Ease toward the Ember Wisp.' }
    if (t.species === 'shardback') return { kind: 'Pry', targetId: t.id, cue: priedShell ?
      'The shell is open. Touch the Shardback to latch.' : rig.penetration >= traits.shardback.armor ? 'Your hook can pierce the shell.' :
      'Circle below the Shardback and hook the underside of its shell.' }
    if (t.species === 'chain-eater') return { kind: 'Chase', targetId: t.id, cue: 'Touch the Chain-Eater to draw it out, then steer away.' }
    return { kind: 'Wrestle', targetId: t.id, cue: 'Touch the creature to latch, then reel.' }
  }

  function updateEmptyLine(light: LanternState) {
    const boss = targets.find(t => t.species === 'chain-eater')
    const exposed = phase === 'steering' && !chase && !(storm && tick < activeUntil) && boss && route.points.some((end, index) => {
      if (index === 0) return false
      const closest = closestPoint(route.points[index - 1], end, boss)
      return distance(closest, boss) <= (items?.candle ? 165 : 125) && clearSegment(closest, boss, 0, passageOpen, layoutSeed, grateOpen)
    })
    if (!exposed) {
      exposure = 0
      return
    }
    if (exposure === 0) emit('line-threatened')
    exposure += items?.candle || light.dimmed || light.fuel === 0 ? 2 : 1
    if (exposure < 60) return
    exposure = 0
    integrity = Math.max(0, integrity - 25)
    emit('line-bitten')
    if (integrity === 0 && !surviveBreak()) finish('broken')
  }

  function updateThreat(species: Species) {
    if (!capture || (species !== 'gutfin' && species !== 'chain-eater')) return
    const boss = species === 'chain-eater'
    if (boss && bossPhase === 1 && capture.resistance <= capture.maxResistance / 2) {
      bossPhase = 2
      if (tick < nextAttack - 29) nextAttack = Math.max(tick + 29, nextAttack - 30)
    }
    if (tick >= nextAttack + 35) nextAttack = tick + (bossPhase === 2 ? 30 : 60) + 29
    if (tick >= nextAttack) threat = { stage: 'active', label: boss ? 'Biting the chain' : 'Thrashing', bossPhase }
    else if (tick >= nextAttack - 29) threat = { stage: 'warning', label: boss ? 'Bite incoming · Release' : 'Fins flaring · Release', bossPhase }
    else threat = null
  }
  function outward() {
    const tip = hook(), prev = route.points.at(-2)
    if (!prev) return { x: 0, y: 1 }
    const length = distance(prev, tip)
    return { x: (tip.x - prev.x) / length, y: (tip.y - prev.y) / length }
  }
  function loadCenter(radius: number, swing: number) {
    const tangent = outward(), offset = Math.min(1, route.length / Math.max(1, latchLength))
    const sideways = swing * radius * 0.7 * Math.min(1, route.length / radius)
    return moveHook(hook(), {
      x: latchOffset.x * offset - tangent.y * sideways,
      y: latchOffset.y * offset + tangent.x * sideways,
    }, hookRadius, passageOpen, layoutSeed, grateOpen)
  }
  function surviveBreak() {
    if (!hasRule(uniqueRule.lastLight) || lastLightSpent) return false
    lastLightSpent = true
    integrity = 1
    if (capture) capture.tension = 0
    emit('last-light')
    return true
  }

  function echoCandidate() {
    if (!capture || echo) return undefined
    const emberVisible = lantern && lantern.dimmed && lantern.fuel > 0
    return targets.filter(target => (target.id !== emberWisp.id || emberVisible) && target.id !== contact?.targetId && target.species === 'wisp' &&
      distance(hook(), target) <= 125 && clearSegment(hook(), target, hookRadius, passageOpen, layoutSeed, grateOpen))
      .sort((a, b) => distance(hook(), a) - distance(hook(), b) || (a.id < b.id ? -1 : 1))[0]
  }
  function utilityEligible() {
    if (terminal || tick < cooldownUntil) return false
    if (titan) return Boolean(capture && capture.tension > 0)
    if (storm) return Boolean(threat || exposure > 0)
    return spectral && Boolean(echoCandidate())
  }
  function fieldEligible() {
    return Boolean(second && capture && tick >= secondReady && !(kit?.tool === 'lung' && vented) &&
      (capture.tension > 0 || (second.damage > 0 && capture.resistance > 0)))
  }
  function useFieldTool() {
    if (!second || !capture || !fieldEligible()) return
    capture.tension = Math.max(0,capture.tension - second.relief)
    capture.resistance = Math.max(0,capture.resistance - second.damage)
    secondReady = tick + second.cooldown
    if (kit?.tool === 'lung') vented = true
    emit('field-utility',contact?.targetId)
  }
  function useUtility() {
    if (!utilityEligible()) return
    if (titan && capture) {
      capture.tension = Math.max(0, capture.tension - 24)
      activeUntil = tick + 60
      emit('chain-stabilized')
    } else if (storm) {
      threat = null
      exposure = 0
      nextAttack = tick + 89
      activeUntil = tick + 30
      emit('surge-interrupted', contact?.targetId ?? 'chain-eater')
    } else {
      const target = echoCandidate()!
      echo = { id: target.id, point: { x: target.x, y: target.y }, attached: false }
      emit('echo-latched', target.id)
    }
    cooldownUntil = tick + (titan ? 300 : storm ? 240 : 360) - rig.utilityCooldownReduction
  }
  function collectEcho() {
    if (!echo || echo.attached) return
    // The winch holds the primary in place until the side line has reeled the
    // Wisp across the clear segment checked at launch. A release loses both.
    const remaining = distance(echo.point, hook()), travel = 260 * dt
    if (remaining <= travel) {
      echo.point = { ...hook() }
      echo.attached = true
    } else {
      echo.point = between(echo.point, hook(), travel / remaining)
    }
  }
  function damageMultiplier(mass: number, tension: number) {
    let multiplier = 1
    if (titan && mass >= 1.5 && tension < 60) multiplier *= 1.6
    if (titan && mass === 1) multiplier *= 0.85
    if (storm && tick < activeUntil) multiplier *= 1.2
    if (spectral && mass >= 1.5) multiplier *= 0.8
    if (hasRule(uniqueRule.weightOfSins) && mass >= 2) multiplier *= 1.35
    if (hasRule(uniqueRule.unyieldingWinch) && tension > rig.safeTension) multiplier *= 1.4
    return multiplier
  }
  function pull() {
    if (!capture) return
    const body = targets.find(target => target.id === contact!.targetId)!, mass = traits[body.species].mass * rig.massScale
    const reeling = phase === 'reeling', previousStrain = capture.tension
    capture.swing += Math.max(-0.16, Math.min(0.16, (reeling ? swingInput : 0) - capture.swing))
    const space = clearance(loadCenter(body.radius, capture.swing), passageOpen, layoutSeed, grateOpen)
    capture.scraping = route.length > 0 && space < body.radius + 3
    capture.snagged = capture.scraping && space < body.radius * 0.85
    let escaped = false
    updateThreat(body.species)
    collectEcho()
    const collecting = echo && !echo.attached
    const surge = threat?.stage === 'active'
    if (reeling) {
      const drag = capture.snagged ? 0.42 : capture.scraping ? 0.72 : 1
      const retracted = collecting ? route : retractRoute(route, rig.reelSpeed * drag * dt / mass)
      if (!collecting && mooringOpen && bank === 'town' && retractedAcrossLanding(route, retracted, layoutSeed, grateOpen)) anchorAtLanding()
      else route = retracted
      const remaining = capture.resistance - rig.hookPower * damageMultiplier(mass, capture.tension) * dt / mass
      capture.resistance = remaining < 1e-9 ? 0 : remaining
      const load = rig.tensionLoad * mass + (capture.scraping ? 17 : 0) + (surge ? 95 : 0)
      capture.tension = Math.min(100, capture.tension + load * dt * (titan && tick < activeUntil ? 0.5 : 1))
      if (surge && body.species === 'chain-eater') integrity = Math.max(0, integrity - 0.6)
    } else {
      const relief = rig.reliefRate + (body.species === 'chain-eater' ? rig.bossReliefBonus : 0) +
        (hasRule(uniqueRule.fathomBell) && surge ? 30 : 0)
      capture.tension = Math.max(0, capture.tension - relief * dt)
      const drift = rig.escapeSpeed + (surge && body.species === 'gutfin' ? 6 : 0)
      if (drift > 0 && !collecting) {
        const dir = outward(), end = moveHook(hook(), { x: dir.x * drift * dt, y: dir.y * drift * dt }, hookRadius, passageOpen, layoutSeed, grateOpen)
        const extension = extendRoute(route, end, rig.reach, passageOpen, layoutSeed, grateOpen)
        route = extension.route
        escaped = extension.atReach
      }
    }
    const wear = Math.max(0, capture.tension - rig.safeTension) * rig.wearCoefficient * dt * (storm ? 1.35 : 1)
    integrity = Math.max(0, integrity - wear)
    if (echo) {
      const childId = echo.id
      const child = targets.find(target => target.id === childId)!
      Object.assign(child, echo.attached ? hook() : echo.point)
    }
    Object.assign(body, loadCenter(body.radius, capture.swing))
    if (previousStrain < 100 && capture.tension === 100) emit('stressed')
    if (integrity === 0 && !surviveBreak()) finish('broken')
    else if (escaped) finish('escaped')
    else if (!collecting && route.length === 0 && capture.resistance === 0) finish('hauled')
  }

  function step() {
    tick++
    const inputs = byTick.get(tick) ?? []
    byTick.delete(tick)
    if (inputs.some(cmd => cmd.type === 'abort')) return finish('aborted')
    const usedAtStart = lantern?.serviceUsed
    for (const cmd of inputs) {
      if (cmd.type === 'dock') dock()
      if (cmd.type === 'jaw') biteJaw()
      if (cmd.type === 'lantern-toggle' && lantern && !items?.candle) lantern.dimmed = !lantern.dimmed
      if (cmd.type === 'service') service()
      if (cmd.type === 'rescue' && nearRubble() && !carrying && !arrived) { carrying = true; emit('rescue-started') }
      if (cmd.type === 'utility') useUtility()
      if (cmd.type === 'utility-two') useFieldTool()
      if (cmd.type === 'steer' && phase === 'steering') steer = { x: cmd.x, y: cmd.y }
      if (cmd.type === 'reel-start' && phase === 'latched') { phase = 'reeling'; emit('reel-started') }
      if (cmd.type === 'reel-stop' && phase === 'reeling') { phase = 'latched'; swingInput = 0; emit('reel-stopped') }
      if (cmd.type === 'swing' && phase === 'reeling') swingInput = cmd.x
    }
    if (lantern && !(items?.candle && capture) && lantern.serviceUsed === usedAtStart) burnLantern(lantern)
    const before = targets
    targets = remainingTargets()
    if (phase === 'steering') {
      steerHook(before)
      if (carrying && (distance(hook(), verge.origin) <= 22 || atOpenLanding())) {
        carrying = false
        arrived = true
        emit('odda-rescued')
      }
      if (encounters && phase === 'steering') updateEncounter()
      if (lantern) updateEmptyLine(lantern)
    } else pull()
    if (physicsVersion === 3) {
      for (const body of targets) {
        const old = before.find(t=>t.id===body.id)
        if (!body.swim || !old) continue
        if (body.id === contact?.targetId || body.id === echo?.id) {
          body.swim = swimPose(body.x-old.x,body.y-old.y,old.swim?.heading ?? body.swim.heading,'struggle',
            phase === 'reeling' || threat?.stage === 'active' ? .95 : .55)
        } else if (body.species==='chain-eater' && chase?.evaded) {
          body.swim = swimPose(0,0,old.swim?.heading ?? body.swim.heading,'brace',.18)
        }
      }
    }
  }
  function nearRubble() {
    return rescueAvailable && phase === 'steering' && distance(hook(), oddaRubble) <= oddaRubble.radius &&
      clearSegment(hook(), oddaRubble, hookRadius, passageOpen, layoutSeed, grateOpen)
  }
  function snapshot(): DiveSnapshot {
    const encounter = encounterCue()
    const useJaw = jawUse()
    return {
      tick, phase, hook: { ...hook() }, velocity: { ...velocity }, route: route.points.map(p => ({ ...p })),
      length: route.length, reach: rig.reach, integrity, targets: targets.map(t => ({ ...t, ...(t.swim && {swim:{...t.swim}}) })),
      contact: contact && { ...contact }, capture: capture && { ...capture }, threat: threat && { ...threat },
      ...(kit && {lamp:kit.lamp}),
      ...(second && {second:{name:second.name,eligible:fieldEligible(),cooldownTicks:Math.max(0,secondReady-tick)}}),
      ...(layoutSeed !== undefined && { layoutSeed }),
      ...(items && { chaseItems: { ...items, grateOpen, eelSighted: sightedTick !== undefined, ...(useJaw && { jawUse: useJaw }) } }),
      ...(rescueAvailable && { rescue: { nearby: nearRubble(), carrying, arrived } }),
      ...(priedShell && { priedShell: true }),
      ...(encounter && { encounter }),
      ...((rig.build || passageOpen) ? { passage: { open: passageOpen } } : {}),
      ...(rig.build ? { utility: {
        name: titan ? 'Stabilize Chain' : storm ? 'Shock Pulse' : 'Spectral Hook',
        cooldownTicks: Math.max(0, cooldownUntil - tick), activeTicks: Math.max(0, activeUntil - tick),
        eligible: utilityEligible(), ...(echo && { echoTargetId: echo.id }),
      } } : {}),
      ...(mooring && { mooring: { open: mooringOpen, nearby: nearLanding(hook(), layoutSeed, grateOpen), bank } }),
      ...(lantern && { lantern: { ...lantern, radius: lightRadius(lantern) + (kit?.lens && lantern.fuel > 0 ? 30 : 0), biteWarning: !terminal && exposure > 0, reachLimited } }),
    }
  }
  function advance(ms: number) {
    if (disposed) throw new Error('Dive run disposed')
    if (!Number.isFinite(ms) || ms < 0) throw new RangeError('Frame duration must be finite and nonnegative')
    accumulated += ms * ticksPerSecond
    while (accumulated >= 1000 && !terminal) { step(); accumulated -= 1000 }
    if (terminal) accumulated = 0
    return snapshot()
  }
  return { snapshot, advance, enqueue, dispose, events: () => events.map(e => ({ ...e })), commands: () => history.map(c => ({ ...c })) }
}
