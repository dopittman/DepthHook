import { ticksPerSecond } from './domain.js'

export interface LanternState {
  fuel: number
  dimmed: boolean
  serviceUsed: boolean
}

export function fullLantern(): LanternState {
  return { fuel: 100, dimmed: false, serviceUsed: false }
}

export function isLanternState(value: unknown): value is LanternState {
  if (!value || typeof value !== 'object') return false
  const state = value as Partial<LanternState>
  return typeof state.fuel === 'number' && Number.isFinite(state.fuel) && state.fuel >= 0 && state.fuel <= 100 &&
    typeof state.dimmed === 'boolean' && typeof state.serviceUsed === 'boolean'
}

export function burnLantern(lantern: LanternState) {
  const seconds = lantern.dimmed ? 455 : 140
  const remaining = lantern.fuel - 100 / (seconds * ticksPerSecond)
  lantern.fuel = remaining < 1e-9 ? 0 : remaining
}

export function lightRadius(lantern: LanternState) {
  if (lantern.fuel === 0) return 78
  return lantern.dimmed ? 155 : 280
}
