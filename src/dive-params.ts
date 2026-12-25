export const baseDiveRig = {
  reach: 1500, reelSpeed: 98, hookPower: 16, tensionLoad: 13, reliefRate: 46,
  safeTension: 78, wearCoefficient: 0.65, penetration: 1, escapeSpeed: 0, bossReliefBonus: 0,
  build: 0, steerSpeed: 195, utilityCooldownReduction: 0, rules: 0, massScale: 1,
}
export type DiveTuning = Partial<typeof baseDiveRig>
