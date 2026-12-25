import type { Point } from './domain.js'
import { between, distance } from './dive-route.js'

export interface SubmergedChainFrame {
  tick: number
  route: readonly Point[]
  reducedMotion?: boolean
  pulling?: boolean
  tension?: number
  current?: (p: Point, tick: number) => Point
  clear?: (a: Point, b: Point) => boolean
}
export interface SubmergedChainPose { chain: Point[], angle: number }

type Joint = Point & { vx: number, vy: number }
type Span = { start: Point, end: Point, joints: Joint[] }
const dt = 1 / 30
const limit = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const open = () => true
const joint = (p: Point): Joint => ({ ...p, vx: 0, vy: 0 })

// Hook waypoints describe safe movement, including the hook's larger clearance.
// A thinner chain slides across an open turn and comes to rest against rock.
function supports(route: readonly Point[], clear: (a: Point, b: Point) => boolean) {
  const pins: Point[] = []
  for (const p of route) {
    if (pins.length && distance(pins[pins.length - 1], p) < 0.001) continue
    while (pins.length >= 2 && clear(pins[pins.length - 2], p)) pins.pop()
    pins.push(p)
  }
  for (let i = 1; i < pins.length - 1; i++) {
    const a = pins[i - 1], p = pins[i], b = pins[i + 1]
    const dx = b.x - a.x, dy = b.y - a.y
    const along = limit(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const target = between(a, b, along)
    let lo = 0, hi = 1
    for (let probe = 0; probe < 9; probe++) {
      const t = (lo + hi) / 2, candidate = between(p, target, t)
      if (clear(a, candidate) && clear(candidate, b)) lo = t
      else hi = t
    }
    pins[i] = between(p, target, lo)
  }
  return pins
}

function sample(joints: Joint[], t: number): Joint {
  const at = t * (joints.length - 1), i = Math.floor(at), f = at - i
  const a = joints[i], b = joints[Math.min(i + 1, joints.length - 1)]
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
    vx: a.vx + (b.vx - a.vx) * f, vy: a.vy + (b.vy - a.vy) * f }
}

function prepareSpan(start: Point, end: Point, count: number, old?: Span): Span {
  if (old && distance(start, old.start) < 18 && distance(end, old.end) < 30) {
    const joints = old.joints.length === count + 1 ? old.joints :
      Array.from({ length: count + 1 }, (_, i) => sample(old.joints, i / count))
    return { start, end, joints }
  }
  return { start, end, joints: Array.from({ length: count + 1 }, (_, i) => joint(between(start, end, i / count))) }
}

function moveWithContact(from: Point, to: Joint, clear: (a: Point, b: Point) => boolean) {
  if (clear(from, to)) return
  // Resolve the two tangential components separately so a link can slide down
  // a vertical wall or settle along a shelf while pressing against it.
  let p = from
  for (const axis of ['x', 'y'] as const) {
    const trial = { ...p, [axis]: to[axis] }
    if (clear(p, trial)) p = trial
    else {
      let lo = 0, hi = 1
      for (let i = 0; i < 6; i++) {
        const mid = (lo + hi) / 2
        if (clear(p, between(p, trial, mid))) lo = mid
        else hi = mid
      }
      p = between(p, trial, lo)
    }
  }
  to.x = p.x
  to.y = p.y
}

function settle(span: Span, frame: SubmergedChainFrame, extra: number, load: number) {
  const { start, end, joints } = span, n = joints.length - 1
  const length = distance(start, end), clear = frame.clear ?? open
  joints[0] = joint(start)
  joints[n] = joint(end)
  if (n === 1) return

  const before = joints.map(p => ({ x: p.x, y: p.y }))
  const rest = (length + extra) / n
  const stiffness = 2 + load * 36
  for (let i = 1; i < n; i++) {
    const p = joints[i], t = i / n, guide = between(start, end, t)
    const flow = frame.current?.(p, frame.tick)
    // A slow local water motion remains in sheltered caverns. Drag is relative
    // to water velocity; the submerged weight acts in world space.
    const wash = 3.5 * Math.sin(frame.tick / 39 - p.y / 93) + 1.5 * Math.sin(frame.tick / 67 + p.x / 71)
    const drag = 3.1
    const ax = drag * ((flow?.x ?? 0) + wash - p.vx) + (guide.x - p.x) * stiffness
    const ay = 22 + drag * ((flow?.y ?? 0) - p.vy) + (guide.y - p.y) * stiffness
    p.x += p.vx * dt + ax * dt * dt
    p.y += p.vy * dt + ay * dt * dt
  }

  // Distance constraints give neighbors inertia and transmit the hook's pull.
  // A retraced run feeds chain before the brake takes it back up; a loaded
  // winch removes that reserve. Alternate sweep order to avoid a preferred end.
  for (let pass = 0; pass < 8; pass++) {
    for (let j = 0; j < n; j++) {
      const i = pass % 2 ? n - 1 - j : j, a = joints[i], b = joints[i + 1]
      const dx = b.x - a.x, dy = b.y - a.y, separation = Math.hypot(dx, dy)
      if (!separation) continue
      const correction = (separation - rest) / separation * (i === 0 || i + 1 === n ? 1 : .5)
      if (i !== 0) { a.x += dx * correction; a.y += dy * correction }
      if (i + 1 !== n) { b.x -= dx * correction; b.y -= dy * correction }
    }
    // Rounded interlocking rings resist folding back through one another.
    // A weak bending constraint spreads a reversing hook's compression into
    // the neighboring links instead of storing all its slack in one hinge.
    for (let i = 1; i < n; i++) {
      const a = joints[i - 1], b = joints[i], c = joints[i + 1]
      const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y
      const alignment = (ux * vx + uy * vy) / Math.max(.001, Math.hypot(ux, uy) * Math.hypot(vx, vy))
      const strength = .065 + .53 * limit(.88 - alignment, 0, 1)
      b.x += ((a.x + c.x) * .5 - b.x) * strength
      b.y += ((a.y + c.y) * .5 - b.y) * strength
    }
  }
  for (let i = 1; i < n; i++) {
    const t = i / n, guide = between(start, end, t), p = joints[i]
    // Limit lateral drift by available material. The elliptical span envelope
    // follows directly from the two distances back to its fixed endpoints.
    const amplitude = Math.sqrt(extra * (2 * length + extra)) * .5
    const reach = Math.max(.25, amplitude * Math.sqrt(4 * t * (1 - t)))
    const offset = distance(guide, p)
    if (offset > reach) Object.assign(p, between(guide, p, reach / offset))
    // New route support can appear during a turn. Its straight span is already
    // certified in water and is a safe initial position for the new contact.
    if (frame.clear) moveWithContact(clear(guide, before[i]) ? before[i] : guide, p, clear)
  }
  // Two valid joint centers can still straddle a tile corner. Relax just the
  // offending span toward its known safe supports until every link fits.
  if (frame.clear && joints.some((p, i) => i > 0 && !clear(joints[i - 1], p))) {
    const guides = joints.map((_, i) => between(start, end, i / n))
    let lo = 0, hi = 1
    for (let probe = 0; probe < 8; probe++) {
      const t = (lo + hi) / 2
      const trial = joints.map((p, i) => between(guides[i], p, t))
      if (trial.every((p, i) => i === 0 || clear(trial[i - 1], p))) lo = t
      else hi = t
    }
    joints.forEach((p, i) => Object.assign(p, between(guides[i], p, lo)))
  }
  for (let i = 1; i < n; i++) {
    const p = joints[i]
    p.vx = limit((p.x - before[i].x) / dt, -230, 230)
    p.vy = limit((p.y - before[i].y) / dt, -230, 230)
  }
}

// Inset outline of the largest 17×23 sprite, measured from the eye. The
// supplied 2.6-unit capsule sweep adds the metal thickness back: the eye is
// 2.4 units tall above its center, the bowl 5.8 wide and 20 deep below it.
const hookHull = [[0, 0], [3.1, 8.7], [3.4, 13.1], [2.7, 16.1],
  [.5, 17.6], [-.9, 17.5], [-3.0, 15.7], [-3.4, 12.5], [-2.5, 9.6]]

export function hookFits(eye: Point, angle: number, clear: (a: Point, b: Point) => boolean) {
  const cs = Math.cos(angle), sn = Math.sin(angle)
  let last: Point | undefined, first: Point | undefined
  for (const [x, y] of hookHull) {
    const p = { x: eye.x + x * cs - y * sn, y: eye.y + x * sn + y * cs }
    if (last && !clear(last, p)) return false
    first ??= p
    last = p
  }
  return clear(last!, first!)
}

function wallAngle(eye: Point, old: number, desired: number, clear: (a: Point, b: Point) => boolean) {
  const step = Math.PI / 24
  const fits = (angle: number) => hookFits(eye, angle, clear)
  // Search from a free orientation back toward contact. Keeping the nearest
  // valid angle also keeps a grounded hook on the same side of its eye.
  const lastFree = (free: number, blocked: number) => {
    for (let i = 0; i < 7; i++) {
      const middle = (free + blocked) / 2
      if (fits(middle)) free = middle
      else blocked = middle
    }
    return free
  }
  if (old === desired && fits(old)) return old
  if (!fits(old)) {
    const side = desired < old ? -1 : 1
    for (let ring = 1; ring <= 24; ring++) {
      for (const direction of [side, -side]) {
        const delta = step * direction
        const trial = old + delta * ring
        if (fits(trial)) return lastFree(trial, trial - delta)
      }
    }
    return old
  }
  const difference = Math.atan2(Math.sin(desired - old), Math.cos(desired - old))
  const count = Math.max(1, Math.ceil(Math.abs(difference) / step))
  let last = old
  for (let i = 1; i <= count; i++) {
    const trial = old + difference * i / count
    if (!fits(trial)) return lastFree(last, trial)
    last = trial
  }
  return last
}

export function createSubmergedChain() {
  let spans: Span[] = [], previousTick = -1, previousLength = 0, reserve = 0, load = 0
  let anchor: Point | undefined, previousHook: Point | undefined, angleSpeed = 0
  let previousReduced = false
  let pose: SubmergedChainPose = { chain: [], angle: 0 }
  function reset() {
    spans = []; previousTick = -1; previousLength = reserve = load = angleSpeed = 0
    anchor = previousHook = undefined
    pose = { chain: [], angle: 0 }
  }
  function update(frame: SubmergedChainFrame): SubmergedChainPose {
    const hook = frame.route.at(-1)
    if (!hook) { reset(); return pose }
    const reduced = !!frame.reducedMotion
    if (frame.tick < previousTick || frame.tick - previousTick > 8 ||
      (anchor && distance(anchor, frame.route[0]) > .01) || reduced !== previousReduced) reset()
    if (previousTick === frame.tick && previousHook && distance(hook, previousHook) < .001) return pose
    const elapsed = previousTick < 0 ? 1 : Math.max(1, frame.tick - previousTick)
    const pins = supports(frame.route, frame.clear ?? open)
    const lengths = pins.slice(1).map((p, i) => distance(pins[i], p))
    const total = lengths.reduce((sum, length) => sum + length, 0)
    const growth = previousTick < 0 ? 0 : (total - previousLength) / elapsed
    const targetLoad = Math.max(frame.pulling ? .97 : 0, limit((frame.tension ?? 0) / 100, 0, 1), limit(growth / 3.8, 0, 1))
    const pitch = Math.max(11, total / 128)
    spans = lengths.map((length, i) => prepareSpan(pins[i], pins[i + 1], Math.max(1, Math.round(length / pitch)), spans[i]))
    for (let step = 0; step < elapsed; step++) {
      load += (targetLoad - load) * (targetLoad > load ? .52 : .15)
      reserve = limit(reserve + (frame.pulling ? 0 : Math.max(0, -growth)) - Math.max(0, growth), 0, Math.min(25, total * .15))
      reserve *= frame.pulling ? .66 : .957
      if (reduced) continue
      for (let i = 0; i < spans.length; i++) {
        const length = lengths[i]
        const extra = (Math.min(3.4, length * .018) + reserve * length / Math.max(1, total)) * (1 - .995 * load)
        settle(spans[i], { ...frame, tick: frame.tick - elapsed + step + 1 }, extra, load)
      }
    }
    const chain = reduced ? pins : spans.flatMap((span, i) => span.joints.slice(i ? 1 : 0).map(p => ({ x: p.x, y: p.y })))
    if (!chain.length) chain.push(hook)
    // A heavy hook swings from its eye, driven by the last link and damped by
    // water. Translation stays exactly on the endpoint manipulated by the player.
    const tail = chain[Math.max(0, chain.length - 2)]
    const speedX = previousHook ? (hook.x - previousHook.x) / (dt * elapsed) : 0
    const targetAngle = total < 4 || reduced ? 0 : limit(Math.atan2(speedX, 245) * .6 +
      limit((hook.x - tail.x) / Math.max(1, distance(tail, hook)), -1, 1) * (.12 + load * .15) +
      Math.sin(frame.tick / 34 + hook.y / 103) * .032 * (1 - load), -.68, .68)
    let angle = pose.angle
    for (let step = 0; step < elapsed; step++) {
      const error = Math.atan2(Math.sin(targetAngle - angle), Math.cos(targetAngle - angle))
      angleSpeed += (error * 42 - angleSpeed * 9) * dt
      angle += angleSpeed * dt
    }
    if (reduced) angle = 0
    if (frame.clear) {
      const safe = wallAngle(hook, pose.angle, angle, frame.clear)
      if (Math.abs(safe - angle) > .001) angleSpeed = 0
      angle = safe
    }
    previousTick = frame.tick; previousReduced = reduced; previousLength = total
    anchor = frame.route[0]; previousHook = hook
    return pose = { chain, angle }
  }
  return { update, reset }
}
