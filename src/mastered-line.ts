import { clearSegment, guidePath } from './cavern.js'
import { createDiveRun, currentDiveVersion, type DiveCommand } from './dive.js'
import { assistDecision } from './haul-assist.js'
import { linePools, type MooringJob, type PullResult } from './mooring-jobs.js'

export function createMasteredPull(job: MooringJob) {
  if (job.mode !== 'queue' || job.stopped) throw new Error('No active repeat queue')
  const seed = (job.seed + job.pulls.length) >>> 0
  const run = createDiveRun(seed, [], job.rig, currentDiveVersion, {
    capturedIds: [], integrity: 100, mooring: { open: true, start: 'fork-landing' }, layoutSeed: job.seed,
    encounters: true, ...(job.pried && { priedShell: true }), passageOpen: job.passage,
  })
  let state = run.snapshot(), manual = false
  let reason = 'Steering to ' + linePools[job.target].label
  let result: PullResult | undefined
  // Waypoints use the charted layout from the actual mastered clear. Prefer a straight span with clearance.
  const target = state.targets.find(t => t.id === job.target)!
  const lane = guidePath(state.hook, target, job.passage, job.seed)
  let waypoint = 0
  function steer() {
    const target = state.targets.find(t => t.id === job.target)!
    let goal = target as { x: number, y: number }
    if (!clearSegment(state.hook, target, 12, job.passage, job.seed) && lane.length) {
      while (waypoint < lane.length - 1 && (Math.hypot(lane[waypoint].x - state.hook.x, lane[waypoint].y - state.hook.y) < 13 ||
        clearSegment(state.hook, lane[waypoint + 1], 12, job.passage, job.seed))) waypoint++
      goal = lane[waypoint]
    }
    const dx = goal.x - state.hook.x, dy = goal.y - state.hook.y, scale = Math.max(24, Math.hypot(dx, dy))
    run.enqueue({ tick: state.tick + 1, type: 'steer', x: dx / scale, y: dy / scale })
  }
  function advance(now: number) {
    if (result) return state
    if (now - job.started >= job.limits.minutes * 60000 || state.tick >= 14400) {
      result = { ticks: Math.max(1, state.tick), outcome: 'time limit' }
      return state
    }
    if (!manual) {
      if (state.phase === 'steering') steer()
      else if (state.contact?.targetId === job.target) {
        const decision = assistDecision(state, job.rig.safeTension)
        reason = decision.reason
        if (decision.command) run.enqueue({ tick: state.tick + 1, type: decision.command })
        const safeUtility = state.utility?.eligible && !state.utility.cooldownTicks && ((job.rig.build === 1 && (state.capture?.tension ?? 0) >= 45) ||
          (job.rig.build === 2 && Boolean(state.threat)))
        if (safeUtility) run.enqueue({ tick: state.tick + 1, type: 'utility' })
      } else {
        result = { ticks: Math.max(1, state.tick), outcome: 'defeat' }
        reason = 'A different specimen reached the line.'
        return state
      }
    }
    state = run.advance(1000 / 30)
    if (state.phase === 'hauled') result = { ticks: state.tick, outcome: state.contact?.targetId === job.target ? 'hauled' : 'defeat', manual }
    else if (!['steering', 'latched', 'reeling'].includes(state.phase)) result = { ticks: state.tick, outcome: 'defeat' }
    return state
  }
  function control(command: DiveCommand['type']) {
    if (result || !['latched', 'reeling'].includes(state.phase) || !['reel-start', 'reel-stop', 'utility'].includes(command)) return
    manual = true
    reason = 'Manual control. This pull is the last in the queue.'
    run.enqueue({ tick: state.tick + 1, type: command as 'reel-start' | 'reel-stop' | 'utility' })
  }
  return { advance, control, snapshot: () => state, result: () => result, reason: () => reason, manual: () => manual, dispose: run.dispose }
}
