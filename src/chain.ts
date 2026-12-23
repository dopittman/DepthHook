import type { Point, Snapshot } from './domain.js'

/** World-space vertices for the displayed chain. Collision always uses the domain hook. */
export function chainPoints(state: Snapshot, reducedMotion: boolean): Point[] {
  const winch = { x: 180, y: 30 }
  const detached = state.phase === 'broken' || state.phase === 'escaped' || state.phase === 'aborted'
  const end = detached ? { x: 183, y: 52 } : state.hook
  const slack = state.phase === 'latched' ? 4 : 0
  const vibration = state.phase === 'reeling' && !reducedMotion
    ? Math.sin(state.tick * 1.9) * (state.capture?.tension ?? 0) / 60 : 0
  const points = [winch]
  for (let segment = 1; segment < 8; segment++) {
    const t = segment / 8
    points.push({
      x: winch.x + (end.x - winch.x) * t + Math.sin(2 * Math.PI * t) * (slack + vibration),
      y: winch.y + (end.y - winch.y) * t,
    })
  }
  points.push(end)
  return points
}

export function chainColor(state: Snapshot) {
  return (state.capture?.tension ?? 0) >= 75 ? 0xff795f : 0xffbd65
}

export function spoolSpoke(state: Snapshot): Point {
  const angle = state.capture ? state.capture.distance * 1.8 : 0
  return { x: 180 + 8 * Math.cos(angle), y: 22 + 8 * Math.sin(angle) }
}

export function creatureArt(id: string) {
  if (id.startsWith('gutfin')) return 'gutfin'
  if (id.startsWith('shardback')) return 'shardback'
  if (id.startsWith('chain-eater')) return 'chain-eater'
  return 'wisp'
}

export function contactHalo(state: Snapshot) {
  if (!state.contact || state.phase === 'aborted' || state.phase === 'escaped' || state.phase === 'broken') return null
  if (state.phase === 'hauled') return { color: 0xc4efc6, scale: 1.7 }
  if (state.threat?.stage === 'active') return { color: 0xff785c, scale: 1.65 }
  if (state.threat?.stage === 'warning') return { color: 0xffdf91, scale: 1.5 }
  return { color: 0xffbd65, scale: 1.38 }
}
