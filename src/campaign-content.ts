import type { Point } from './domain.js'

export type ExpeditionTarget = 'reliquary' | 'bell-jellies' | 'mawspawn' | 'cursed-reliquary' | 'salt-witness' | 'ossuary-saint' | 'hollow-leviathan'
export type ExpeditionBank = 'entry' | 'rib-landing' | 'choir-landing' | 'veil-landing'
export type ExpeditionOrder = keyof typeof allOrders
export type BargainChoice = 'free' | 'trade' | 'haul'
export interface RegionTarget extends Point {
  id: ExpeditionTarget
  name: string
  radius: number
}
export interface CampaignRegion {
  id: string
  name: string
  rows: readonly string[]
  tileSize: number
  width: number
  height: number
  entry: Point
  mooring: Point & { id: ExpeditionBank, name: string, radius: number }
  pocket: Point & { radius: number }
  sealedGates: readonly (Point & { id: string, name: string })[]
  targets: readonly RegionTarget[]
}
const tileSize = 48
const center = (col: number, row: number) => ({ x: (col + .5) * tileSize, y: (row + .5) * tileSize })
const rows = [
  '#################',
  '#######...#######',
  '######.....######',
  '###..........####',
  '###...........###',
  '###...........###',
  '###...####....###',
  '###..#####....###',
  '###..#####...####',
  '###.............#',
  '###.............#',
  '######..........#',
  '######...########',
  '######...########',
  '####.......######',
  '###..........####',
  '###..........####',
  '###..........####',
  '#####......######',
  '#################',
]
export const hollowDepths: CampaignRegion = {
  id: 'hollow', name: 'Hollow Depths', rows, tileSize, width: rows[0].length * tileSize, height: rows.length * tileSize,
  entry: center(8, 1), mooring: { id: 'rib-landing', name: 'Rib Landing', radius: 28, ...center(12, 6) },
  pocket: { ...center(14, 10), radius: 42 },
  sealedGates: [{ id: 'flooded-bell', name: 'Flooded Bell Gate', ...center(2, 8) }],
  targets: [
    { id: 'reliquary', name: 'Lost Reliquary', radius: 14, ...center(4, 5) },
    { id: 'bell-jellies', name: 'Bell Jellies', radius: 12, ...center(11, 10) },
    { id: 'mawspawn', name: 'Abyssal Mawspawn', radius: 32, ...center(8, 16) },
  ],
}

// Reshuffle the ribs between rooms. Entry, relay, pocket and all target
// centers are fixed so a saved mooring or a bestiary clue survives the trip.
const hollowVariants = new Map<number, CampaignRegion>()
export function hollowRegionFor(seed: number): CampaignRegion {
  const variant = seed === 42 ? 0 : Math.imul(seed, 2654435761) >>> 29
  if (!variant) return hollowDepths
  const cached = hollowVariants.get(variant)
  if (cached) return cached
  const layout = [...rows]
  if (variant & 1) layout[7] = '####...###....###'
  if (variant & 2) layout[8] = '###...####....###'
  if (variant & 4) {
    layout[12] = '#######...#######'
    layout[13] = '#######..########'
  }
  const region = { ...hollowDepths, rows: Object.freeze(layout) }
  hollowVariants.set(variant, region)
  return region
}
export const hollowOrders = {
  carry: { name: 'Reliquary salvage', targets: ['reliquary'], risk: 'Fragile cargo', duration: '1–3 min', reward: 'Intact reliquary' },
  herd: { name: 'Bell Jelly school', targets: ['bell-jellies'], risk: 'Chain placement', duration: '1–3 min', reward: 'Charged bells' },
  mawspawn: { name: 'Mantle hunt', targets: ['mawspawn'], risk: 'Lunges and brood', duration: '2–4 min', reward: 'Mawspawn token' },
  expedition: { name: 'Hollow expedition', targets: ['reliquary', 'bell-jellies', 'mawspawn'], risk: 'Three encounters', duration: '4–8 min', reward: 'All three hauls' },
} as const satisfies Record<string, { name: string, targets: readonly ExpeditionTarget[], risk: string, duration: string, reward: string }>

const ossuaryRows = [
  '#################',
  '##....###########',
  '##.....##########',
  '##...........####',
  '##............###',
  '###....###....###',
  '###....###...####',
  '###....###....###',
  '###..........####',
  '####..........###',
  '#########....####',
  '########.....####',
  '######......#####',
  '###..........####',
  '##............###',
  '##.............##',
  '###...........###',
  '####.........####',
  '#################',
]
export const ossuary: CampaignRegion = {
  id: 'ossuary', name: 'The Ossuary', rows: ossuaryRows, tileSize,
  width: ossuaryRows[0].length * tileSize, height: ossuaryRows.length * tileSize, entry: center(3, 1),
  mooring: { id: 'choir-landing', name: 'Choir Landing', radius: 28, ...center(4, 7) },
  pocket: { ...center(5, 9), radius: 28 },
  sealedGates: [{ id: 'mute-arch', name: 'Mute Arch', ...center(14, 8) }],
  targets: [
    { id:'cursed-reliquary', name:'Cursed Reliquary', radius:14, ...center(11, 4) },
    { id:'salt-witness', name:'Salt Witness', radius:14, ...center(5, 9) },
    { id:'ossuary-saint', name:'Ossuary Saint', radius:30, ...center(8, 15) },
  ],
}
const veilRows = [
  '#################',
  '#####.....#######',
  '####.......######',
  '###.........#####',
  '###...###....####',
  '###..####.....###',
  '###...####....###',
  '###....###....###',
  '###...........###',
  '####.........####',
  '#####....########',
  '######...########',
  '####.......######',
  '###.........#####',
  '##...........####',
  '##............###',
  '###..........####',
  '####.........####',
  '#####......######',
  '#################',
]
export const veil: CampaignRegion = {
  id: 'veil', name: 'The Veil', rows: veilRows, tileSize,
  width: veilRows[0].length * tileSize, height: veilRows.length * tileSize, entry: center(7,1),
  mooring: { id:'veil-landing', name:'Pale Landing', radius:28, ...center(4,6) },
  pocket: { ...center(8,15), radius:42 }, sealedGates: [],
  targets: [{ id:'hollow-leviathan', name:'Hollow Leviathan', radius:35, ...center(8,16) }],
}
export const allOrders = {
  ...hollowOrders,
  'ossuary-carry': { name:'Processional salvage', targets:['cursed-reliquary'], risk:'The relic flares during a pull', duration:'1–3 min', reward:'Cursed silver' },
  'ossuary-bargain': { name:'The speaking hook', targets:['salt-witness'], risk:'A choice before the haul', duration:'1–3 min', reward:'Freedom, a trade or a banked witness' },
  'ossuary-saint': { name:'Saint’s vigil', targets:['ossuary-saint'], risk:'Returning armor and choir adds', duration:'2–4 min', reward:'Saint seal' },
  'ossuary-expedition': { name:'Ossuary procession', targets:['cursed-reliquary','salt-witness','ossuary-saint'], risk:'Three encounters', duration:'4–8 min', reward:'Banked relics and a Saint seal' },
  'veil-leviathan': { name:'The other end', targets:['hollow-leviathan'], risk:'Three mantle phases and shades', duration:'2–4 min', reward:'Leviathan trophy' },
} as const

const deeperVariants = new Map<string, CampaignRegion>()
export function regionForOrder(order: ExpeditionOrder, seed = 42): CampaignRegion {
  if (Object.hasOwn(hollowOrders, order)) return hollowRegionFor(seed)
  if (!Object.hasOwn(allOrders, order)) throw new Error('Unknown campaign order')
  const base = order === 'veil-leviathan' ? veil : ossuary
  const variant = seed === 42 ? 0 : Math.imul(seed, 2654435761) >>> 30
  if (!variant) return base
  const key = base.id + variant
  const cached = deeperVariants.get(key)
  if (cached) return cached
  const layout = [...base.rows]
  if (base === ossuary) {
    if (variant & 1) layout[6] = '####...###....###'
    if (variant & 2) layout[11] = '#######.....#####'
  } else {
    if (variant & 1) layout[5] = '###...###....####'
    if (variant & 2) layout[10] = '######....#######'
  }
  const region = { ...base, rows: Object.freeze(layout) }
  deeperVariants.set(key, region)
  return region
}

export function expeditionComplete(order: ExpeditionOrder, banked: readonly ExpeditionTarget[], bargain?: BargainChoice) {
  return allOrders[order].targets.every(id => banked.includes(id) || (id === 'salt-witness' && (bargain === 'free' || bargain === 'trade')))
}
