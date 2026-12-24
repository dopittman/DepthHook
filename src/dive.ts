import { createHookPhysics } from './hook-physics.js'
import { canOccupy, clearance, clearSegment, emberWisp, moveHook, verge, vergeMooring } from './cavern.js'
import { firstContact, ticksPerSecond, type Point, type Species, type Threat } from './domain.js'
import { between, distance, extendRoute, hookRadius, retractRoute, type ChainRoute } from './dive-route.js'
import { burnLantern, isLanternState, lightRadius, type LanternState } from './lantern.js'

export type DiveCommand =
  | { tick: number, type: 'steer', x: number, y: number }
  | { tick: number, type: 'swing', x: number }
  | { tick: number, type: 'abort' | 'reel-start' | 'reel-stop' | 'dock' | 'lantern-toggle' | 'service' | 'utility' }
type Terminal = 'deflected' | 'aborted' | 'escaped' | 'broken' | 'hauled'
export type DivePhase = 'steering' | 'latched' | 'reeling' | Terminal
export type DiveTarget = Point & { id: string, species: Species, radius: number }
export type DiveBank = 'town' | typeof vergeMooring.id
export type DiveEvent = {
  tick: number, type: Terminal | 'grazed' | 'latched' | 'reel-started' | 'reel-stopped' | 'stressed' |
    'mooring-reached' | 'mooring-docked' | 'mooring-serviced' | 'line-threatened' | 'line-bitten' |
    'passage-opened' | 'current-ridden' | 'chain-stabilized' | 'surge-interrupted' | 'echo-latched' | 'echo-hauled' |
    'armor-restored' | 'last-light', targetId?: string
}
export type DiveSnapshot = {
  tick: number, phase: DivePhase, hook: Point, velocity: Point, targets: DiveTarget[],
  route: Point[], length: number, reach: number, integrity: number,
  contact: { targetId: string, tick: number } | null,
  capture: { resistance: number, maxResistance: number, tension: number, swing: number, scraping: boolean, snagged: boolean } | null,
  threat: Threat | null,
  passage?: { open: boolean },
  utility?: { name: string, cooldownTicks: number, activeTicks: number, eligible: boolean, echoTargetId?: string },
  mooring?: { open: boolean, nearby: boolean, bank: DiveBank },
  lantern?: LanternState & { radius: number, biteWarning: boolean, reachLimited: boolean },
}

export const baseDiveRig = {
  reach: 1500, reelSpeed: 98, hookPower: 16, tensionLoad: 13, reliefRate: 46,
  safeTension: 78, wearCoefficient: 0.65, penetration: 1, escapeSpeed: 0, bossReliefBonus: 0,
  build: 0, steerSpeed: 195, utilityCooldownReduction: 0, rules: 0,
}
export interface DiveCheckpoint {
  capturedIds: readonly string[]
  integrity: number
  mooring?: { open: boolean, start: DiveBank }
  lantern?: LanternState
  passageOpen?: boolean
}
export type DivePhysicsVersion = 1 | 2
export type DiveTuning = Partial<typeof baseDiveRig>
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
function nearLanding(point: Point) {
  return distance(point, landing) <= vergeMooring.radius && clearSegment(point, landing)
}
function closestPoint(start: Point, end: Point, point: Point) {
  const dx = end.x - start.x, dy = end.y - start.y
  const squaredLength = dx * dx + dy * dy
  if (!squaredLength) return start
  const along = ((point.x - start.x) * dx + (point.y - start.y) * dy) / squaredLength
  return between(start, end, Math.max(0, Math.min(1, along)))
}
function touchesLanding(start: Point, end: Point) {
  return nearLanding(closestPoint(start, end, landing))
}

// Walk only the portion removed by this pull. It may turn several corners in
// one tick, so sweeping directly between the two tips could cross solid rock.
function retractedAcrossLanding(previous: ChainRoute, next: ChainRoute) {
  for (let i = previous.points.length - 1; i >= next.points.length; i--) {
    if (touchesLanding(previous.points[i], previous.points[i - 1])) return true
  }
  return touchesLanding(previous.points[next.points.length - 1], next.points.at(-1)!)
}

const dimSpawns = [...verge.creatures, emberWisp]
function targetsAt(seed: number, tick: number, version: DivePhysicsVersion, rareActive: boolean): DiveTarget[] {
  return (rareActive ? dimSpawns : verge.creatures).map((spawn, index) => {
    const period = 132 + index * 32
    const cycle = ((seed + tick + index * 37) % period) / period
    const drift = (4 * Math.abs(cycle - 0.5) - 1) * (9 + index)
    if (version === 2) {
      const bobPeriod = 86 + index * 14
      const halfWave = Math.abs(2 * ((seed + tick + index * 19) % bobPeriod) / bobPeriod - 1)
      const bob = (2 * halfWave * halfWave * (3 - 2 * halfWave) - 1) * (4 + index)
      return { ...spawn, ...moveHook(spawn, { x: drift, y: bob }, spawn.radius) }
    }
    const p = { x: spawn.x + drift, y: spawn.y }
    return { ...spawn, ...(canOccupy(p, hookRadius) ? p : {}) }
  })
}

function sweptContact(a: Point, b: Point, before: DiveTarget[], after: DiveTarget[], passageOpen: boolean) {
  let earliest: { target: DiveTarget, hook: Point, fraction: number, grazed: boolean } | null = null
  for (let i = 0; i < after.length; i++) {
    const target = after[i], previous = before[i] ?? target
    const body = { ...target, ...traits[target.species], radius: target.radius + latchAllowance }
    const hit = firstContact(a, b, [{ ...body, x: previous.x, y: previous.y }], [body])
    if (!hit || (earliest && (hit.fraction > earliest.fraction ||
        (hit.fraction === earliest.fraction && target.id >= earliest.target.id)))) continue
    const hook = between(a, b, hit.fraction), center = between(previous, target, hit.fraction)
    if (!clearSegment(hook, center, 0, passageOpen)) continue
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
    case 'reel-start': case 'reel-stop': case 'abort': case 'dock': case 'lantern-toggle': case 'service': case 'utility':
      return { type: command.type, tick: command.tick }
  }
  throw new RangeError('Invalid dive command or control axis')
}

export function createDiveRun(seed: number, commands: readonly DiveCommand[] = [], tuning: DiveTuning = {}, physicsVersion: DivePhysicsVersion = 2, checkpoint?: DiveCheckpoint) {
  if (physicsVersion !== 1 && physicsVersion !== 2) throw new RangeError('Invalid dive physics version')
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Invalid dive seed')
  if (!tuning || typeof tuning !== 'object' || Array.isArray(tuning)) throw new RangeError('Invalid dive tuning')
  for (const [key, value] of Object.entries(tuning)) {
    if (!Object.hasOwn(baseDiveRig, key) || !Number.isFinite(value) || value < 0 ||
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
      checkpoint.capturedIds.some(id => !(checkpoint.lantern ? dimSpawns : verge.creatures).some(target => target.id === id)))) {
    throw new RangeError('Invalid dive checkpoint')
  }
  const captured = new Set(checkpoint?.capturedIds)
  if (checkpoint?.lantern !== undefined && !isLanternState(checkpoint.lantern)) throw new RangeError('Invalid dive checkpoint lantern')
  const lantern = checkpoint?.lantern && { ...checkpoint.lantern }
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
  function remainingTargets() {
    const rareActive = Boolean(lantern && lantern.dimmed && lantern.fuel > 0) || contact?.targetId === emberWisp.id || echo?.id === emberWisp.id
    const all = targetsAt(seed, tick, physicsVersion, rareActive)
    return captured.size ? all.filter(target => !captured.has(target.id)) : all
  }
  let phase: DivePhase = 'steering', terminal = false
  let route: ChainRoute = { points: [{ ...origin }], length: 0 }
  let steer = { x: 0, y: 0 }, velocity = { x: 0, y: 0 }, swingInput = 0
  let targets = remainingTargets(), catchIndex = -1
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

  let physics = physicsVersion === 2 ? createHookPhysics(origin, speedLimit, storm) : null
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
      physics = createHookPhysics(landing, speedLimit, storm)
    }
  }
  function atOpenLanding() {
    return phase === 'steering' && mooringOpen && nearLanding(hook())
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
      if (!clearSegment(start, destination) && clearSegment(start, destination, hookRadius, true)) {
        const paidOut = extendRoute(route, destination, rig.reach, true).route
        if (!clearSegment(start, paidOut.points.at(-1)!)) {
          passageOpen = true
          emit('passage-opened')
        }
      }
    }
    const end = moveHook(start, delta, hookRadius, passageOpen)
    const extension = extendRoute(route, end, rig.reach, passageOpen)
    const proposed = extension.route
    const tip = proposed.points.at(-1)!
    const hit = sweptContact(start, tip, before, targets, passageOpen)
    if (!currentRidden && 'ridingCurrent' in delta && delta.ridingCurrent && distance(start, hit?.hook ?? tip) > 0) {
      currentRidden = true
      emit('current-ridden')
    }
    reachLimited = extension.atReach && !hit
    if (mooring && !mooringOpen && touchesLanding(start, hit?.hook ?? tip)) {
      mooringOpen = true
      emit('mooring-reached')
    }
    if (!hit) {
      route = proposed
      velocity = physics ? physics.constrain(start, delta, tip) : { x: (tip.x - start.x) / dt, y: (tip.y - start.y) / dt }
      return
    }
    route = extendRoute(route, hit.hook, rig.reach, passageOpen).route
    const target = hit.target, stats = traits[target.species]
    if (hit.grazed) emit('grazed', target.id)
    if (stats.armor > rig.penetration) return finish('deflected', target.id)
    catchIndex = targets.indexOf(target)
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

  function updateEmptyLine(light: LanternState) {
    const boss = targets.find(t => t.species === 'chain-eater')
    const exposed = phase === 'steering' && !(storm && tick < activeUntil) && boss && route.points.some((end, index) => {
      if (index === 0) return false
      const closest = closestPoint(route.points[index - 1], end, boss)
      return distance(closest, boss) <= 125 && clearSegment(closest, boss, 0, passageOpen)
    })
    if (!exposed) {
      exposure = 0
      return
    }
    if (exposure === 0) emit('line-threatened')
    exposure += light.dimmed || light.fuel === 0 ? 2 : 1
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
    }, hookRadius, passageOpen)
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
      distance(hook(), target) <= 125 && clearSegment(hook(), target, hookRadius, passageOpen))
      .sort((a, b) => distance(hook(), a) - distance(hook(), b) || (a.id < b.id ? -1 : 1))[0]
  }
  function utilityEligible() {
    if (terminal || tick < cooldownUntil) return false
    if (titan) return Boolean(capture && capture.tension > 0)
    if (storm) return Boolean(threat || exposure > 0)
    return spectral && Boolean(echoCandidate())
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
    const body = targets[catchIndex], mass = traits[body.species].mass
    const reeling = phase === 'reeling', previousStrain = capture.tension
    capture.swing += Math.max(-0.16, Math.min(0.16, (reeling ? swingInput : 0) - capture.swing))
    const space = clearance(loadCenter(body.radius, capture.swing), passageOpen)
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
      if (!collecting && mooringOpen && bank === 'town' && retractedAcrossLanding(route, retracted)) anchorAtLanding()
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
        const dir = outward(), end = moveHook(hook(), { x: dir.x * drift * dt, y: dir.y * drift * dt }, hookRadius, passageOpen)
        const extension = extendRoute(route, end, rig.reach, passageOpen)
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
      if (cmd.type === 'lantern-toggle' && lantern) lantern.dimmed = !lantern.dimmed
      if (cmd.type === 'service') service()
      if (cmd.type === 'utility') useUtility()
      if (cmd.type === 'steer' && phase === 'steering') steer = { x: cmd.x, y: cmd.y }
      if (cmd.type === 'reel-start' && phase === 'latched') { phase = 'reeling'; emit('reel-started') }
      if (cmd.type === 'reel-stop' && phase === 'reeling') { phase = 'latched'; swingInput = 0; emit('reel-stopped') }
      if (cmd.type === 'swing' && phase === 'reeling') swingInput = cmd.x
    }
    if (lantern && lantern.serviceUsed === usedAtStart) burnLantern(lantern)
    const before = targets
    targets = remainingTargets()
    if (phase === 'steering') {
      steerHook(before)
      if (lantern) updateEmptyLine(lantern)
    } else pull()
  }
  function snapshot(): DiveSnapshot {
    return {
      tick, phase, hook: { ...hook() }, velocity: { ...velocity }, route: route.points.map(p => ({ ...p })),
      length: route.length, reach: rig.reach, integrity, targets: targets.map(t => ({ ...t })),
      contact: contact && { ...contact }, capture: capture && { ...capture }, threat: threat && { ...threat },
      ...((rig.build || passageOpen) ? { passage: { open: passageOpen } } : {}),
      ...(rig.build ? { utility: {
        name: titan ? 'Stabilize Chain' : storm ? 'Shock Pulse' : 'Spectral Hook',
        cooldownTicks: Math.max(0, cooldownUntil - tick), activeTicks: Math.max(0, activeUntil - tick),
        eligible: utilityEligible(), ...(echo && { echoTargetId: echo.id }),
      } } : {}),
      ...(mooring && { mooring: { open: mooringOpen, nearby: nearLanding(hook()), bank } }),
      ...(lantern && { lantern: { ...lantern, radius: lightRadius(lantern), biteWarning: !terminal && exposure > 0, reachLimited } }),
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
