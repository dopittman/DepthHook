import type { Profile } from './contract.js'
import type { DiveSnapshot } from './dive.js'

export const haulMastery = 5

// Cache this eligibility for the duration of a latch. Only primary hauls count
// as practicing that species; the encounter variant must also be familiar.
export function assistEligibility(snapshot: DiveSnapshot, profile: Profile | undefined): string | undefined {
  if (!snapshot.contact || !snapshot.capture || (snapshot.phase !== 'latched' && snapshot.phase !== 'reeling')) return 'Latch a catch manually first.'
  const survey = profile?.survey
  if (!profile || survey?.status !== 'active' || !survey.equipmentLocked || survey.modifier !== 'standard') return 'Available on standard survey orders.'
  if (!profile.surveyHistory.some(s => s.status === 'completed' && s.modifier === 'standard' && (s.order ?? 'survey') === (survey.order ?? 'survey'))) {
    return 'Complete this standard order once to unlock haul assistance.'
  }
  const target = snapshot.targets.find(t => t.id === snapshot.contact!.targetId)
  if (!target) return 'Unknown catch.'
  let count = 0, known = false
  for (const run of [...profile.surveyHistory, survey]) for (const capture of run.captures) {
    if (capture.species !== target.species) continue
    count++
    if (capture.targetId === target.id) known = true
  }
  if (!known) return 'Haul this encounter manually first.'
  if (count < haulMastery) return 'Species mastery · ' + count + '/' + haulMastery + ' primary hauls.'
}

type AssistAction = { reason: string, command?: 'reel-start' | 'reel-stop' }
export function assistDecision(snapshot: DiveSnapshot, safeTension: number): AssistAction {
  if (!snapshot.capture || !snapshot.contact || (snapshot.phase !== 'latched' && snapshot.phase !== 'reeling')) return { reason: 'Manual steering.' }
  const pulling = snapshot.phase === 'reeling'
  const ceiling = Math.min(60, Math.max(1, safeTension - 8)), resume = Math.floor(ceiling * .4)
  if (snapshot.threat || snapshot.capture.tension >= (pulling ? ceiling : resume + 1)) {
    const reason = snapshot.threat ? 'Released for ' + snapshot.threat.label.split(' · ')[0].toLowerCase() + '.' :
      'Relieving tension to ' + resume + '%.'
    return pulling ? { command: 'reel-stop', reason } : { reason }
  }
  return pulling ? { reason: 'Reeling home.' } : { command: 'reel-start', reason: 'Reeling home.' }
}
