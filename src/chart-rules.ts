import { allOrders, type ExpeditionOrder, type ExpeditionTarget } from './campaign-content.js'
import { requireField } from './profile-definitions.js'

const relics: readonly ExpeditionTarget[] = ['reliquary', 'cursed-reliquary']
const giants: readonly ExpeditionTarget[] = ['mawspawn', 'ossuary-saint', 'hollow-leviathan']
export const chartRules = {
  migration: { name: 'Migration', risk: 'Five jellies must enter the pocket.', material: 'Spectral bell dust', amount: 3, targets: ['bell-jellies'] },
  titanic: { name: 'Titanic Presence', risk: 'A larger mantle takes 25% more pulls to subdue.', material: 'Titan sinew', amount: 3, targets: giants },
  hoard: { name: 'Ancient Hoard', risk: 'Break the plated chest under tension before hauling.', material: 'Vault silver', amount: 4, targets: relics },
  brittle: { name: 'Brittle Relics', risk: 'Cargo chips above 48% tension.', material: 'Crafting bundle', amount: 3, targets: relics },
  restless: { name: 'Restless Deep', risk: 'Release before the marked surge every six seconds.', material: 'Restless essence', amount: 2, targets: [...giants, ...relics, 'bell-jellies'] },
} as const satisfies Record<string, { name: string, risk: string, material: string, amount: number, targets: readonly ExpeditionTarget[] }>
export type ChartModifier = keyof typeof chartRules
export function appliesTo(mod: ChartModifier, target: ExpeditionTarget) {
  return (chartRules[mod].targets as readonly ExpeditionTarget[]).includes(target)
}
export function checkChart(order: ExpeditionOrder, mods: readonly ChartModifier[]) {
  requireField(Array.isArray(mods) && mods.length > 0 && mods.length <= 2 && new Set(mods).size === mods.length, 'Select one or two different modifiers')
  for (const mod of mods) {
    requireField(Object.hasOwn(chartRules, mod) && allOrders[order].targets.some(target => appliesTo(mod, target)), 'Modifier has no eligible target')
  }
  requireField(!(mods.includes('hoard') && mods.includes('brittle')), 'A plated hoard cannot also be brittle')
}
