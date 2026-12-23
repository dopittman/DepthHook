import type { Snapshot } from './domain.js'

// Small synthesized rig cues. The first explicit toggle unlocks browser audio.
export function mountRigAudio(toggle: HTMLInputElement) {
  let context: AudioContext | undefined
  let motor: OscillatorNode | undefined
  let previousPhase: Snapshot['phase'] | undefined
  let previousThreat: string | undefined

  function stopMotor() {
    motor?.stop()
    motor = undefined
  }

  function tone(hz: number, endHz: number, seconds: number, volume: number, loop = false) {
    if (!context || context.state !== 'running') return
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const now = context.currentTime
    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(hz, now)
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012)
    oscillator.connect(gain).connect(context.destination)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
    oscillator.start()
    if (loop) return oscillator
    oscillator.frequency.exponentialRampToValueAtTime(endHz, now + seconds)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
    oscillator.stop(now + seconds)
  }

  async function unlock() {
    if (!toggle.checked || context?.state === 'running') return
    context ??= new AudioContext()
    await context.resume()
  }
  // Restore a saved preference on the first user gesture, when audio can start.
  const restore = () => { void unlock().catch(() => { toggle.checked = false }) }
  document.addEventListener('pointerup', restore)
  document.addEventListener('keydown', restore)
  toggle.addEventListener('change', async () => {
    if (!toggle.checked) {
      stopMotor()
      await context?.suspend()
      return
    }
    try {
      await unlock()
      tone(200, 320, 0.12, 0.04)
    } catch {
      toggle.checked = false
    }
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopMotor() })
  return (state: Snapshot, paused: boolean) => {
    if (paused) {
      stopMotor()
      return
    }
    const threat = state.threat?.stage
    if (toggle.checked && !document.hidden && context?.state === 'running') {
      if (state.phase === 'reeling') {
        motor ??= tone(54, 54, 0.1, 0.035, true)
        motor?.frequency.setTargetAtTime(54 + (state.capture?.tension ?? 0) * 0.6, context.currentTime, 0.06)
      } else stopMotor()
      if (threat === 'warning' && previousThreat !== threat) tone(620, 400, 0.18, 0.09)
      if (state.phase !== previousPhase) {
        if (state.phase === 'latched') tone(430, 85, 0.09, 0.11)
        if (state.phase === 'broken') tone(220, 38, 0.24, 0.12)
        if (state.phase === 'hauled') tone(170, 510, 0.32, 0.10)
      }
    }
    previousPhase = state.phase
    previousThreat = threat
  }
}
