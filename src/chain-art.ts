import type PhaserAPI from 'phaser'
import type { Point } from './domain.js'

export interface ChainPose {
  chain: readonly Point[]
  angle: number
}

type Ink = PhaserAPI.GameObjects.Graphics
export type Link = { x: number, y: number, dx: number, dy: number }

// Sample from the shackle so new links pay out at the winch.
const pitch = 5.2
const outline = [[0, -3.6], [.72, -3.25], [1, -2.22], [1, 2.22], [.72, 3.25],
  [0, 3.6], [-.72, 3.25], [-1, 2.22], [-1, -2.22], [-.72, -3.25]]
const glint = [[-.86, 1.7], [-.86, -2.22], [-.63, -3.04], [0, -3.32]]

function traceLinks(ink: Ink, links: Link[], width: number, profile: number[][], closed: boolean) {
  ink.beginPath()
  for (const { x, y, dx, dy } of links) {
    for (let i = 0; i < profile.length; i++) {
      const side = profile[i][0] * width, along = profile[i][1]
      const px = x + dx * along - dy * side, py = y + dy * along + dx * side
      if (i === 0) ink.moveTo(px, py)
      else ink.lineTo(px, py)
    }
    if (closed) ink.closePath()
  }
  ink.strokePath()
}

export function steelLinks(chain: readonly Point[]): Link[] {
  const rings: Link[] = []
  let distanceToRing = pitch * .5
  for (let i = chain.length - 1; i > 0; i--) {
    const from = chain[i], to = chain[i - 1]
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    if (length < .001) continue
    const dx = (to.x - from.x) / length, dy = (to.y - from.y) / length
    for (; distanceToRing <= length; distanceToRing += pitch) {
      rings.push({ x: from.x + distanceToRing * dx, y: from.y + distanceToRing * dy, dx, dy })
    }
    distanceToRing -= length
  }

  // Orient each rigid ring between its neighbours. This keeps it pivoting
  // through a bend even while its centre crosses a simulation joint.
  for (let i = 0; i < rings.length; i++) {
    const a = rings[i - 1] ?? chain[chain.length - 1]
    const b = rings[i + 1] ?? chain[0]
    const separation = Math.hypot(b.x - a.x, b.y - a.y)
    const ring = rings[i]
    if (separation > .01) {
      ring.dx = (b.x - a.x) / separation
      ring.dy = (b.y - a.y) / separation
    }
  }
  return rings
}

export function drawSteelChain(ink: Ink, chain: readonly Point[], tension: number) {
  const broad:Link[]=[], edge:Link[]=[]
  steelLinks(chain).forEach((ring,i)=>(i%2 ? broad : edge).push(ring))

  const strained = tension > 70
  // Edge-on links sit inside open faces. An occlusion stroke and narrow
  // polished facet keep the metal readable against both shale and open water.
  for (const [links, width, body, shine] of [
    [edge, .68, strained ? 0xb15e44 : 0x807e70, strained ? 0xf4a272 : 0xd3bd91],
    [broad, 1.57, strained ? 0xcc805b : 0xb2a087, strained ? 0xffc08c : 0xf2dab0]
  ] as const) {
    if (!links.length) continue
    ink.lineStyle(2.15, 0x192522)
    traceLinks(ink, links, width, outline, true)
    ink.lineStyle(1.38, body)
    traceLinks(ink, links, width, outline, true)
    ink.lineStyle(.65, shine)
    traceLinks(ink, links, width, glint, false)
  }
}

// Centre of the oval attachment eye in the 144×144 brass hook texture.
export const hookEye = { x: 71 / 144, y: 17 / 144 }
