import { allOrders, regionForOrder, type ExpeditionOrder, type ExpeditionTarget } from './campaign-content.js'
import { appliesTo, chartRules, checkChart, type ChartModifier } from './chart-rules.js'
import type { Profile } from './contract.js'
import { startExpedition } from './expedition-profile.js'
import { requireField } from './profile-definitions.js'

export const chartBranches = ['carry', 'herd', 'mawspawn', 'ossuary-carry', 'ossuary-saint', 'veil-leviathan'] as const
type ChartBranch = typeof chartBranches[number]
export function chartStatus(profile: Profile) {
  const known = new Set<ExpeditionTarget>(), materials: Record<string, number> = {}
  let charts = 0, clears = 0
  function gate(order: ExpeditionOrder, mods: readonly ChartModifier[]) {
    requireField((chartBranches as readonly string[]).includes(order), 'Choose a single chart branch')
    requireField(allOrders[order].targets.every(target => known.has(target)), 'Bank this target in the explored cavern first')
    checkChart(order, mods)
    requireField(mods.length === 1 || clears >= 3, 'Complete three chart branches to combine modifiers')
    requireField(charts >= 1, 'Earn a Chart by completing a normal regional order')
  }
  const history = profile.campaign?.history ?? []
  for (const run of [...history, ...(profile.campaign?.active ? [profile.campaign.active] : [])]) {
    if (run.chart !== undefined) {
      gate(run.order, run.chart)
      charts--
      for (const target of run.banked) for (const mod of run.chart) {
        if (!appliesTo(mod, target)) continue
        const { material, amount } = chartRules[mod]
        materials[material] = (materials[material] ?? 0) + amount
      }
    }
    run.banked.forEach(target => known.add(target))
    if ('outcome' in run && run.outcome === 'completed') {
      if (run.chart) clears++
      else charts++
    }
  }
  return { charts, clears, tier: clears >= 3 ? 2 : 1, materials, known, gate }
}
export function validateChartLedger(profile: Profile) {
  const state = chartStatus(profile)
  const pin = profile.endgame?.pin
  if (pin !== undefined) requireField(chartBranches.includes(pin) && state.known.has(allOrders[pin].targets[0]), 'Unknown pinned chart branch')
}
export function pinBranch(profile: Profile, branch: ChartBranch): Profile {
  requireField(chartBranches.includes(branch) && chartStatus(profile).known.has(allOrders[branch].targets[0]), 'Explore this branch first')
  return { ...profile, endgame: { ...profile.endgame, pin: branch } }
}
export function launchChart(profile: Profile, order: ChartBranch, mods: readonly ChartModifier[], seed: number): Profile {
  requireField(!profile.campaign?.active, 'Finish the current expedition')
  chartStatus(profile).gate(order, mods)
  const region = regionForOrder(order)
  const open = profile.campaign?.history.some(r => r.mooringFound && regionForOrder(r.order).id === region.id)
  const next = startExpedition(profile, order, seed, open ? region.mooring.id : 'entry')
  const campaign = next.campaign!
  return { ...next, campaign: { ...campaign, active: { ...campaign.active!, chart: [...mods] } } }
}
