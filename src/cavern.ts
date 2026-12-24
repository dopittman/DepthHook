import type { Point, Species } from './domain.js'

// Each open cell is 4.8 m across. The masonry island splits the descent and
// reconnects below the Wisp. The single-cell throat leads into the boss room.
const rows = [
  '#################',
  '#######...#######',
  '#######...#######',
  '#######...#######',
  '###..........####',
  '###..........####',
  '###..######..####',
  '###..######..####',
  '##....#####..####',
  '##....####...####',
  '###..#####...####',
  '###..........####',
  '###..........####',
  '#######..########',
  '########.########',
  '########.########',
  '#####.......#####',
  '####.........####',
  '####.........####',
  '####.........####',
  '#####.......#####',
  '#################',
] as const
const tileSize = 48
function center(col: number, row: number): Point {
  return { x: (col + 0.5) * tileSize, y: (row + 0.5) * tileSize }
}
function creature(id: Species, col: number, row: number, radius: number) {
  return { id, species: id, ...center(col, row), radius }
}
export const vergeMooring = { id: 'fork-landing', name: 'Fork Landing', ...center(11, 5), radius: 28 } as const
export const emberWisp = { ...creature('wisp', 2, 8, 15), id: 'ember-wisp' } as const
export const verge = {
  rows, tileSize, width: rows[0].length * tileSize, height: rows.length * tileSize,
  origin: center(8, 1),
  creatures: [creature('wisp', 6, 4, 15), creature('gutfin', 3, 9, 19),
    creature('shardback', 11, 9, 24), creature('chain-eater', 8, 18, 32)],
}
// A fractured vertical seam through the central masonry island.
export const weakPassage = { x: 8 * tileSize, y: 6 * tileSize, width: tileSize, height: 5 * tileSize }
function inPassage(col: number, row: number) {
  const y = row * tileSize
  return col * tileSize === weakPassage.x && y >= weakPassage.y && y < weakPassage.y + weakPassage.height
}
function openCell(col: number, row: number, passageOpen: boolean) {
  return rows[row]?.[col] === '.' || (passageOpen && inPassage(col, row))
}
const rocks = rows.flatMap((row, y) => [...row].flatMap((cell, x) =>
  cell === '#' ? [{ x: x * tileSize, y: y * tileSize, fractured: inPassage(x, y) }] : []))

// Clip against rock expanded by the hook's clearance on each axis. Touching
// the expanded boundary is permitted so a hook can slide along a flat wall.
function crossesRock(a: Point, b: Point, x: number, y: number, radius: number) {
  let entry = 0, exit = 1
  for (const [start, change, lower] of [[a.x, b.x - a.x, x], [a.y, b.y - a.y, y]]) {
    const min = lower - radius, max = lower + tileSize + radius
    if (change === 0) {
      if (start <= min || start >= max) return false
    } else {
      const first = (min - start) / change, last = (max - start) / change
      entry = Math.max(entry, Math.min(first, last))
      exit = Math.min(exit, Math.max(first, last))
      if (entry >= exit) return false
    }
  }
  return true
}

export function clearSegment(a: Point, b: Point, radius = 5, passageOpen = false): boolean {
  if (![a.x, a.y, b.x, b.y, radius].every(Number.isFinite) || radius < 0) return false
  const left = Math.min(a.x, b.x) - radius, right = Math.max(a.x, b.x) + radius
  const top = Math.min(a.y, b.y) - radius, bottom = Math.max(a.y, b.y) + radius
  if (left <= 0 || top <= 0 || right >= verge.width || bottom >= verge.height) return false
  // Include a hair of clearance for a zero-width line so it cannot slip along
  // an internal tile seam between two solid cells.
  const pad = Math.max(radius, 0.000001)
  const minCol = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad) / tileSize))
  const maxCol = Math.min(rows[0].length - 1, Math.floor((Math.max(a.x, b.x) + pad) / tileSize))
  for (let row = Math.max(0, Math.floor((Math.min(a.y, b.y) - pad) / tileSize));
       row <= Math.min(rows.length - 1, Math.floor((Math.max(a.y, b.y) + pad) / tileSize)); row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (!openCell(col, row, passageOpen) && crossesRock(a, b, col * tileSize, row * tileSize, pad)) return false
    }
  }
  return true
}

export function canOccupy(p: Point, radius = 5, passageOpen = false) { return clearSegment(p, p, radius, passageOpen) }

export function clearance(p: Point, passageOpen = false) {
  let nearest = Infinity
  for (const rock of rocks) {
    if (passageOpen && rock.fractured) continue
    const dx = Math.max(0, rock.x - p.x, p.x - rock.x - tileSize)
    const dy = Math.max(0, rock.y - p.y, p.y - rock.y - tileSize)
    nearest = Math.min(nearest, dx * dx + dy * dy)
  }
  return Math.sqrt(nearest)
}

export function moveHook(a: Point, delta: Point, radius = 5, passageOpen = false): Point {
  const destination = { x: a.x + delta.x, y: a.y + delta.y }
  if (clearSegment(a, destination, radius, passageOpen)) return destination
  let lo = 0, hi = 1
  for (let i = 0; i < 16; i++) {
    const t = (lo + hi) / 2
    const probe = { x: a.x + delta.x * t, y: a.y + delta.y * t }
    if (clearSegment(a, probe, radius, passageOpen)) lo = t
    else hi = t
  }
  const edge = { x: a.x + lo * delta.x, y: a.y + lo * delta.y }
  // Check the original segment too: the tick's two sampled endpoints must be
  // safe to interpolate and to use as the next segment of chain.
  for (const slide of [{ x: destination.x, y: edge.y }, { x: edge.x, y: destination.y }]) {
    if (clearSegment(edge, slide, radius, passageOpen) && clearSegment(a, slide, radius, passageOpen)) return slide
  }
  return edge
}

export function guidePath(from: Point, to: Point, passageOpen = false): Point[] {
  if (!canOccupy(from, 5, passageOpen) || !canOccupy(to, 5, passageOpen)) return []
  if (clearSegment(from, to, 5, passageOpen)) return [{ ...to }]
  const columns = rows[0].length
  const cellId = (p: Point) => Math.floor(p.y / tileSize) * columns + Math.floor(p.x / tileSize)
  const start = cellId(from), end = cellId(to)
  const queue = [start], previous = new Map<number, number>([[start, -1]])
  for (let i = 0; i < queue.length && !previous.has(end); i++) {
    const id = queue[i]
    for (const next of [id - columns, id - 1, id + 1, id + columns]) {
      if (previous.has(next) || !openCell(next % columns, Math.floor(next / columns), passageOpen)) continue
      previous.set(next, id)
      queue.push(next)
    }
  }
  if (!previous.has(end)) return []
  const path = [{ ...to }]
  for (let id = end; id !== -1; id = previous.get(id)!) path.push(center(id % columns, Math.floor(id / columns)))
  return path.reverse()
}
