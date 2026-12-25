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
export const hollowPassage = { ...center(6, 17), radius: 34 }
export const vergeMooring = { id: 'fork-landing', name: 'Fork Landing', ...center(11, 5), radius: 28 } as const
export const emberWisp = { ...creature('wisp', 2, 8, 15), id: 'ember-wisp' } as const
export const verge = {
  rows, tileSize, width: rows[0].length * tileSize, height: rows.length * tileSize,
  origin: center(8, 1),
  creatures: [creature('wisp', 6, 4, 15), creature('gutfin', 3, 9, 19),
    creature('shardback', 11, 9, 24), creature('chain-eater', 8, 18, 32)],
}
// A fractured vertical seam through the central masonry island.
export const jawGrate = { x: 7 * tileSize, y: 6 * tileSize, width: tileSize, height: 5 * tileSize }
export const weakPassage = { x: 8 * tileSize, y: 6 * tileSize, width: tileSize, height: 5 * tileSize }
function inPassage(col: number, row: number) {
  const y = row * tileSize
  return col * tileSize === weakPassage.x && y >= weakPassage.y && y < weakPassage.y + weakPassage.height
}
// Each link replaces only the rows between fixed rooms. The two fork arms
// are chosen independently; none of their pieces cut into the breakable seam.
// Pairs are inclusive column ranges on successive rows, from top to bottom.
type Link = readonly (readonly [number, number])[]
const entrance: Link[] = [
  [[7, 9], [7, 9]], [[6, 8], [6, 7]], [[8, 10], [9, 10]], [[7, 10], [9, 11]],
]
const westFork: Link[] = [
  [[3, 4], [3, 4]], [[2, 4], [2, 3]], [[4, 6], [5, 6]], [[3, 5], [4, 5]],
]
const eastFork: Link[] = [
  [[11, 12], [11, 12]], [[10, 10], [10, 11]], [[12, 13], [12, 13]], [[10, 12], [10, 11]],
]
const throat: Link[] = [
  [[7, 8], [8, 8], [8, 8]], [[8, 10], [9, 10], [9, 9]],
  [[7, 9], [7, 8], [7, 7]], [[8, 10], [9, 9], [8, 9]],
]
const layouts = new Map<number, readonly string[]>()
function baseRows(layoutSeed?: number): readonly string[] {
  if (layoutSeed === undefined || layoutSeed === 42) return rows
  // Eight bits select four authored pieces; the cache holds at most 256 maps.
  const kit = Math.imul(layoutSeed, 2654435761) >>> 24
  const cached = layouts.get(kit)
  if (cached) return cached
  const grid = rows.map(row => [...row])
  function carve(startRow: number, link: Link) {
    link.forEach(([left, right], i) => grid[startRow + i].fill('.', left, right + 1))
  }
  for (const row of [2, 3, 6, 7, 13, 14, 15]) grid[row].fill('#')
  carve(2, entrance[kit & 3])
  carve(6, westFork[(kit >> 2) & 3])
  carve(6, eastFork[(kit >> 4) & 3])
  carve(13, throat[kit >> 6])
  const result = Object.freeze(grid.map(row => row.join('')))
  layouts.set(kit, result)
  return result
}
const openedGrates = new WeakMap<readonly string[], readonly string[]>()
export function cavernRows(layoutSeed?: number, grateOpen = false): readonly string[] {
  const terrain = baseRows(layoutSeed)
  if (!grateOpen) return terrain
  let opened = openedGrates.get(terrain)
  if (!opened) {
    const col = jawGrate.x / tileSize
    opened = Object.freeze(terrain.map((row, i) => i * tileSize >= jawGrate.y && i * tileSize < jawGrate.y + jawGrate.height ?
      row.slice(0, col) + '.' + row.slice(col + 1) : row))
    openedGrates.set(terrain, opened)
  }
  return opened
}
type Rock = Point & { fractured: boolean }
const walls = new WeakMap<readonly string[], Rock[]>()
function rocksFor(terrain: readonly string[]) {
  let rocks = walls.get(terrain)
  if (!rocks) {
    rocks = terrain.flatMap((row, y) => [...row].flatMap((cell, x) =>
      cell === '#' ? [{ x: x * tileSize, y: y * tileSize, fractured: inPassage(x, y) }] : []))
    walls.set(terrain, rocks)
  }
  return rocks
}

// Clip against rock expanded by the hook's clearance on each axis. Touching
// the expanded boundary is permitted so a hook can slide along a flat wall.
function crossesRock(a: Point, b: Point, x: number, y: number, radius: number, cellSize: number) {
  let entry = 0, exit = 1
  for (const [start, change, lower] of [[a.x, b.x - a.x, x], [a.y, b.y - a.y, y]]) {
    const min = lower - radius, max = lower + cellSize + radius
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

export function clearSegment(a: Point, b: Point, radius = 5, passageOpen = false, layoutSeed?: number, grateOpen = false): boolean {
  return tileSegmentClear(cavernRows(layoutSeed, grateOpen), tileSize, a, b, radius, passageOpen ? inPassage : undefined)
}

export function tileSegmentClear(terrain: readonly string[], cellSize: number, a: Point, b: Point, radius = 5,
  openAt?: (col: number, row: number) => boolean): boolean {
  if (![a.x, a.y, b.x, b.y, radius].every(Number.isFinite) || radius < 0) return false
  const left = Math.min(a.x, b.x) - radius, right = Math.max(a.x, b.x) + radius
  const top = Math.min(a.y, b.y) - radius, bottom = Math.max(a.y, b.y) + radius
  if (left <= 0 || top <= 0 || right >= terrain[0].length * cellSize || bottom >= terrain.length * cellSize) return false
  // Include a hair of clearance for a zero-width line so it cannot slip along
  // an internal tile seam between two solid cells.
  const pad = Math.max(radius, 0.000001)
  const minCol = Math.max(0, Math.floor((Math.min(a.x, b.x) - pad) / cellSize))
  const maxCol = Math.min(terrain[0].length - 1, Math.floor((Math.max(a.x, b.x) + pad) / cellSize))
  for (let row = Math.max(0, Math.floor((Math.min(a.y, b.y) - pad) / cellSize));
       row <= Math.min(terrain.length - 1, Math.floor((Math.max(a.y, b.y) + pad) / cellSize)); row++) {
    for (let col = minCol; col <= maxCol; col++) {
      if (terrain[row][col] !== '.' && !openAt?.(col, row) && crossesRock(a, b, col * cellSize, row * cellSize, pad, cellSize)) return false
    }
  }
  return true
}

export function canOccupy(p: Point, radius = 5, passageOpen = false, layoutSeed?: number, grateOpen = false) {
  return clearSegment(p, p, radius, passageOpen, layoutSeed, grateOpen)
}

export function clearance(p: Point, passageOpen = false, layoutSeed?: number, grateOpen = false) {
  let nearest = Infinity
  for (const rock of rocksFor(cavernRows(layoutSeed, grateOpen))) {
    if (passageOpen && rock.fractured) continue
    const dx = Math.max(0, rock.x - p.x, p.x - rock.x - tileSize)
    const dy = Math.max(0, rock.y - p.y, p.y - rock.y - tileSize)
    nearest = Math.min(nearest, dx * dx + dy * dy)
  }
  return Math.sqrt(nearest)
}

export function moveHook(a: Point, delta: Point, radius = 5, passageOpen = false, layoutSeed?: number, grateOpen = false): Point {
  return moveWithinWalls(a, delta, (start, end) => clearSegment(start, end, radius, passageOpen, layoutSeed, grateOpen))
}

export function moveWithinWalls(a: Point, delta: Point, visible: (start: Point, end: Point) => boolean): Point {
  const destination = { x: a.x + delta.x, y: a.y + delta.y }
  if (visible(a, destination)) return destination
  let lo = 0, hi = 1
  for (let i = 0; i < 16; i++) {
    const t = (lo + hi) / 2
    const probe = { x: a.x + delta.x * t, y: a.y + delta.y * t }
    if (visible(a, probe)) lo = t
    else hi = t
  }
  const edge = { x: a.x + lo * delta.x, y: a.y + lo * delta.y }
  // Check the original segment too: the tick's two sampled endpoints must be
  // safe to interpolate and to use as the next segment of chain.
  for (const slide of [{ x: destination.x, y: edge.y }, { x: edge.x, y: destination.y }]) {
    if (visible(edge, slide) && visible(a, slide)) return slide
  }
  return edge
}

export function guidePath(from: Point, to: Point, passageOpen = false, layoutSeed?: number, grateOpen = false): Point[] {
  return tileGuidePath(cavernRows(layoutSeed, grateOpen), tileSize, from, to, passageOpen ? inPassage : undefined)
}

export function tileGuidePath(terrain: readonly string[], cellSize: number, from: Point, to: Point,
  openAt?: (col: number, row: number) => boolean): Point[] {
  const visible = (a: Point, b: Point) => tileSegmentClear(terrain, cellSize, a, b, 5, openAt)
  if (!visible(from, from) || !visible(to, to)) return []
  if (visible(from, to)) return [{ ...to }]
  const columns = terrain[0].length
  const cellId = (p: Point) => Math.floor(p.y / cellSize) * columns + Math.floor(p.x / cellSize)
  const start = cellId(from), end = cellId(to)
  const queue = [start], previous = new Map<number, number>([[start, -1]])
  for (let i = 0; i < queue.length && !previous.has(end); i++) {
    const id = queue[i]
    for (const next of [id - columns, id - 1, id + 1, id + columns]) {
      const col = next % columns, row = Math.floor(next / columns)
      if (previous.has(next) || (terrain[row]?.[col] !== '.' && !openAt?.(col, row))) continue
      previous.set(next, id)
      queue.push(next)
    }
  }
  if (!previous.has(end)) return []
  const path = [{ ...to }]
  for (let id = end; id !== -1; id = previous.get(id)!) {
    path.push({ x: (id % columns + .5) * cellSize, y: (Math.floor(id / columns) + .5) * cellSize })
  }
  return path.reverse()
}
