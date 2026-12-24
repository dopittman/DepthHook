import RAPIER from '@dimforge/rapier2d-compat'
import type { Point } from './domain.js'
import { ticksPerSecond } from './domain.js'

await RAPIER.init()

const unitsPerMetre = 10
const dt = 1 / ticksPerSecond
const thrustSpeed = 178
const hookSpeedLimit = 195

// A smooth, bounded tide shared by simulation and rendering. Integer tick phases
// keep the result independent of the render clock and the host's trig functions.
function tide(tick: number, period: number): number {
  const triangle = 1 - Math.abs(2 * (tick % period) / period - 1)
  return triangle * triangle * (3 - 2 * triangle)
}

function flowBand(y: number, center: number, width: number) {
  const weight = Math.max(0, 1 - Math.abs(y - center) / width)
  return weight * weight * (3 - 2 * weight)
}

export function waterCurrent(p: Point, tick: number, layoutSeed?: number): Point {
  // A westward crossflow at the fork, opposing vertical flows down the two
  // channels and an eastward wash in the boss chamber. The winch is sheltered.
  const fork = flowBand(p.y, 239, 89)
  const channels = flowBand(p.y, 424, 170)
  const chamber = flowBand(p.y, 860, 160)
  const side = Math.max(-1, Math.min(1, (p.x - 408) / 108))
  const tideOffset = layoutSeed === undefined || layoutSeed === 42 ? 0 : layoutSeed % 240
  const strength = 0.74 + 0.26 * tide(tick + tideOffset, 240)
  return {
    x: strength * (-30 * fork + 37 * chamber),
    y: strength * (-38 * side * channels + 8 * chamber),
  }
}

export function createHookPhysics(origin: Point, speedLimit = hookSpeedLimit, rideCurrents = false, layoutSeed?: number) {
  const world = new RAPIER.World({ x: 0, y: 0 })
  world.timestep = dt
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(origin.x / unitsPerMetre, origin.y / unitsPerMetre)
    .setAdditionalMass(1).lockRotations().setCanSleep(false))
  body.recomputeMassPropertiesFromColliders()
  let freed = false

  // Rapier integrates thrust and drag in metres. The cavern's swept clearance
  // and paid-out chain constrain the resulting displacement once per tick.
  function step(start: Point, input: Point, tick: number) {
    const magnitude = Math.hypot(input.x, input.y)
    const water = waterCurrent(start, tick, layoutSeed)
    const along = magnitude > 0 ? (input.x * water.x + input.y * water.y) / magnitude : 0
    // Conductive tackle can ride a strong countercurrent. Reflect its opposing
    // component along the thrust axis, leaving lateral drift and the speed cap intact.
    const ridingCurrent = rideCurrents && along < -12
    if (ridingCurrent) {
      water.x -= 2 * along * input.x / magnitude
      water.y -= 2 * along * input.y / magnitude
    }
    const thrust = (speedLimit / hookSpeedLimit) * thrustSpeed / Math.max(1, magnitude)
    const desiredX = input.x * thrust + water.x, desiredY = input.y * thrust + water.y
    const scale = Math.min(1, speedLimit / Math.max(1, Math.hypot(desiredX, desiredY))) / unitsPerMetre
    const velocity = body.linvel()
    const position = body.translation()
    body.resetForces(true)
    // Releasing steering engages the winch brake. A stopped hook stays put
    // even in a current, including after a cancelled pointer or keyboard input.
    if (magnitude === 0 && Math.hypot(velocity.x, velocity.y) < 0.3) {
      body.setLinvel({ x: 0, y: 0 }, true)
      return { x: 0, y: 0, ridingCurrent }
    }
    const drag = magnitude > 0 ? 4.4 : 10
    body.addForce({
      x: drag * ((magnitude > 0 ? desiredX * scale : 0) - velocity.x),
      y: drag * ((magnitude > 0 ? desiredY * scale : 0) - velocity.y),
    }, true)
    world.step()
    const next = body.translation()
    return { x: (next.x - position.x) * unitsPerMetre, y: (next.y - position.y) * unitsPerMetre, ridingCurrent }
  }

  function constrain(start: Point, delta: Point, tip: Point) {
    const wallX = tip.x !== start.x + delta.x, wallY = tip.y !== start.y + delta.y
    // Preserve tangential momentum when the sweep slides along one rock face.
    const velocity = body.linvel()
    if (wallX || wallY) {
      body.setTranslation({ x: tip.x / unitsPerMetre, y: tip.y / unitsPerMetre }, true)
      if (wallX) velocity.x = (tip.x - start.x) / (dt * unitsPerMetre)
      if (wallY) velocity.y = (tip.y - start.y) / (dt * unitsPerMetre)
      body.setLinvel(velocity, true)
    }
    return { x: velocity.x * unitsPerMetre, y: velocity.y * unitsPerMetre }
  }

  function dispose() {
    if (freed) return
    world.free()
    freed = true
  }
  return { step, constrain, dispose }
}
