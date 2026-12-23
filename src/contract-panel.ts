import { finishAttempt, retreat, stages, startContract, type Profile } from './contract.js'
import { createProfileStore, StaleProfileError } from './profile-store.js'
import { hunts, type HuntId, type PracticeRig } from './practice.js'
import { isTerminal, type Snapshot } from './domain.js'

interface Scene {
  rig(): PracticeRig
  prepare(hunt: HuntId, rig: PracticeRig, seed: number): void
  stop(): void
  refresh(): void
}

export function mountContract(scene: Scene) {
  const panel = document.querySelector<HTMLElement>('#contract-panel')!
  const progress = document.querySelector<HTMLElement>('#contract-progress')!
  const notice = document.querySelector<HTMLElement>('#contract-notice')!
  const action = document.querySelector<HTMLButtonElement>('#contract-action')!
  const leave = document.querySelector<HTMLButtonElement>('#contract-retreat')!
  const toggle = document.querySelector<HTMLInputElement>('[data-testid="reel-toggle"]')!
  const sound = document.querySelector<HTMLInputElement>('#rig-sounds')!
  const store = createProfileStore()
  let profile: Profile | undefined
  let armed = false
  let busy = true
  let retry: (() => Promise<void>) | undefined

  function refresh() {
    const c = profile?.contract
    const active = c?.status === 'active'
    const objective = active && c ? ' · Next target: ' + hunts[stages[c.stage]].label : ''
    progress.textContent = profile
      ? `${c ? c.stage : 0} / ${stages.length} objectives · ${profile.banked.length} specimens banked${objective}`
      : ''
    action.hidden = Boolean(armed && !retry)
    action.disabled = busy
    action.textContent = retry ? 'Retry' : active ? 'Prepare next cast' : c ? 'Repeat contract' : 'Start contract'
    leave.hidden = !active
    leave.disabled = busy || Boolean(retry)
    scene.refresh()
  }

  function prepare() {
    const c = profile?.contract
    if (!c || c.status !== 'active') return
    armed = true
    scene.prepare(stages[c.stage], c.rig, c.seed)
    refresh()
  }

  async function load() {
    scene.stop()
    busy = true
    armed = false
    retry = undefined
    refresh()
    try {
      const loaded = await store.load()
      profile = loaded.profile
      toggle.checked = profile.settings.toggle
      sound.checked = profile.settings.sound
      const c = profile.contract
      const status = c?.status === 'active'
        ? 'Checkpoint restored. Restart this target with its saved seed and rig.'
        : c ? (c.status === 'completed' ? 'Contract complete.' : 'Retreated. Earlier hauls are banked.') : 'Choose a rig and start when ready.'
      notice.textContent = [loaded.notice, status].filter(Boolean).join(' ')
      if (c?.status === 'active') prepare()
    } catch (error) {
      notice.textContent = 'Profile unavailable. ' + String(error)
      retry = load
    } finally {
      busy = false
      refresh()
    }
  }

  async function commit(next: Profile, message: string, onSaved?: () => void) {
    if (!profile || busy) return
    busy = true
    retry = undefined
    refresh()
    try {
      profile = await store.save(profile, next)
    } catch (error) {
      if (error instanceof StaleProfileError) {
        armed = false
        scene.stop()
        notice.textContent = 'Another tab updated this profile. Retry to load its checkpoint.'
        retry = load
      } else {
        notice.textContent = 'Save failed. Retry to commit this checkpoint. ' + String(error)
        retry = () => commit(next, message, onSaved)
      }
      return
    } finally {
      busy = false
      refresh()
    }
    notice.textContent = message
    onSaved?.()
  }

  action.onclick = () => {
    if (retry) { void retry(); return }
    if (!profile || busy) return
    if (profile.contract?.status === 'active') { prepare(); return }
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]
    void commit(startContract(profile, seed, scene.rig()), 'Contract started. Aim for the first Wisp.', prepare)
  }
  leave.onclick = () => {
    if (!profile || busy || retry) return
    armed = false
    scene.stop()
    void commit(retreat(profile), 'Retreated. All previously banked specimens are safe.')
  }

  function saveSettings() {
    if (!profile || busy || retry) return
    void commit({ ...profile, settings: { toggle: toggle.checked, sound: sound.checked } }, 'Settings saved.')
  }
  toggle.addEventListener('change', saveSettings)
  sound.addEventListener('change', saveSettings)
  panel.hidden = false
  return {
    load,
    canCast: () => armed && !busy && !retry,
    canConfigure: () => Boolean(profile && profile.contract?.status !== 'active' && !busy && !retry),
    canSetPreferences: () => Boolean(profile && !busy && !retry),
    settle(state: Snapshot) {
      const c = profile?.contract
      if (!armed || !profile || !c || !isTerminal(state.phase)) return
      armed = false
      const hauled = state.phase === 'hauled'
      const next = finishAttempt(profile, c.attemptId, hauled ? 'hauled' : 'failed', state.contact?.targetId)
      const message = hauled
        ? next.contract?.status === 'completed' ? 'Final specimen banked. Contract complete.' : 'Specimen banked. Next objective unlocked.'
        : 'Cast ended. Retry this objective or retreat with your banked specimens.'
      void commit(next, message)
    },
  }
}
