import { contractTuning, equipItem, finishAttempt, lockEquipment, retreat, stages, startContract, unequipSlot, type Profile } from './contract.js'
import { createProfileStore, StaleProfileError } from './profile-store.js'
import { hunts, practiceEncounter, practiceParts, type HuntId, type PracticeRig } from './practice.js'
import { applyItems, describeItem, type Reward } from './rewards.js'
import { isTerminal, starterTuning, type EncounterTuning, type Snapshot } from './domain.js'

interface Scene {
  rig(): PracticeRig
  prepare(hunt: HuntId, rig: PracticeRig, seed: number, tuning: EncounterTuning): void
  atSurface(): boolean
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
  const itemSelect = document.querySelector<HTMLSelectElement>('#gear-item')!
  const totals = document.querySelector<HTMLElement>('#gear-totals')!
  const empty = document.querySelector<HTMLElement>('#gear-empty')!
  const inventory = document.querySelector<HTMLElement>('#gear-inventory')!
  const rewardText = document.querySelector<HTMLElement>('#gear-reward')!
  const description = document.querySelector<HTMLElement>('#gear-description')!
  const equippedList = document.querySelector<HTMLElement>('#gear-equipped')!
  const comparison = document.querySelector<HTMLElement>('#gear-comparison')!
  const lockHint = document.querySelector<HTMLElement>('#gear-lock')!
  const equip = document.querySelector<HTMLButtonElement>('#gear-equip')!
  const unequip = document.querySelector<HTMLButtonElement>('#gear-unequip')!
  let selected: Reward | undefined
  const store = createProfileStore()
  let profile: Profile | undefined
  let armed = false
  let busy = true
  let retry: (() => Promise<void>) | undefined

  function gearAvailable() {
    return Boolean(profile && !busy && !retry && scene.atSurface() &&
      !(profile.contract?.status === 'active' && profile.contract.equipmentLocked))
  }

  function syncControls() {
    if (!selected) return
    const disabled = !gearAvailable()
    if (equip.disabled !== disabled) equip.disabled = disabled
    if (unequip.disabled !== disabled) unequip.disabled = disabled
    const hint = busy ? 'Saving…' : retry ? 'Use Retry to recover your checkpoint.' :
      disabled ? 'Equipment is locked for this attempt.' : ''
    if (lockHint.textContent !== hint) lockHint.textContent = hint
  }

  function inspect() {
    if (!profile || !selected) return
    const { item } = selected
    const active = profile.contract?.status === 'active' ? profile.contract : null
    const rig = active?.rig ?? scene.rig()
    const base = practiceEncounter(active ? stages[active.stage] : 'wisp', rig)
    const equippedIds = profile.equipped
    const equipped = profile.rewards.map(reward => reward.item).filter(part => equippedIds[part.slot] === part.id)
    const wearing = profile.equipped[item.slot] === item.id
    const preview = equipped.filter(part => part.slot !== item.slot)
    if (!wearing) preview.push(item)
    const current = { ...starterTuning, ...applyItems(base, equipped) }
    const proposed = { ...starterTuning, ...applyItems(base, preview) }
    const slots = ['hook', 'chain', 'winch'] as const
    equippedList.replaceChildren(...slots.map(slot => {
      const row = document.createElement('div')
      const label = document.createElement('dt')
      label.textContent = slot
      const value = document.createElement('dd')
      value.textContent = equipped.find(part => part.slot === slot)?.name ??
        practiceParts[slot].find(part => part.id === rig[slot])!.label
      row.append(label, value)
      return row
    }))
    const statNames = {
      hookPower: 'Hook power', penetration: 'Penetration', reach: 'Reach', reelSpeed: 'Pull speed',
      reliefRate: 'Relief/s', tensionLoad: 'Load/s', safeTension: 'Safe tension', wearCoefficient: 'Wear',
    } as const
    const changed = (Object.keys(statNames) as (keyof typeof statNames)[])
      .filter(key => current[key] !== proposed[key])
      .map(key => statNames[key] + ' ' + Number(current[key].toFixed(3)) + ' → ' + Number(proposed[key].toFixed(3)))
    comparison.textContent = (wearing ? 'If unequipped' : 'If equipped') + ' · ' + (changed.join(' · ') || 'Same rig stats')
    rewardText.textContent = [hunts[item.provenance.species].label + ' banked', '+' + selected.xp + ' XP', selected.materialCount + ' × ' + selected.material,
      selected.bossTokens > 0 ? '+' + selected.bossTokens + ' boss token' : ''].filter(Boolean).join(' · ')
    description.textContent = item.rarity + ' ' + item.slot + ' · ' + describeItem(item)
    equip.hidden = wearing
    unequip.hidden = !wearing
    equip.textContent = 'Equip ' + item.name
    unequip.textContent = 'Unequip ' + item.name
    syncControls()
  }

  function refreshInventory() {
    const rewards = profile?.rewards ?? []
    empty.hidden = rewards.length > 0
    inventory.hidden = !rewards.length
    empty.textContent = profile ? 'Haul a specimen to bank your first reward.' :
      retry ? 'Rewards unavailable until the profile loads.' : 'Loading rewards…'
    if (!profile) return
    const materials = new Map<string, number>()
    let xp = 0, tokens = 0
    for (const reward of rewards) {
      xp += reward.xp
      tokens += reward.bossTokens
      materials.set(reward.material, (materials.get(reward.material) ?? 0) + reward.materialCount)
    }
    totals.textContent = [xp + ' XP', ...Array.from(materials, ([name, count]) => count + ' × ' + name),
      tokens + ' boss token' + (tokens === 1 ? '' : 's')].join(' · ')
    const previousId = itemSelect.value
    const chooseLatest = rewards.length !== itemSelect.length
    itemSelect.replaceChildren(...rewards.map(({ item }, i) => new Option('Haul ' + (i + 1) + ' · ' + item.name, item.id)).reverse())
    if (!chooseLatest && rewards.some(({ item }) => item.id === previousId)) itemSelect.value = previousId
    selected = rewards.find(({ item }) => item.id === itemSelect.value)
    inspect()
  }

  itemSelect.onchange = () => {
    selected = profile?.rewards.find(({ item }) => item.id === itemSelect.value)
    inspect()
  }
  equip.onclick = () => {
    if (profile && selected && gearAvailable())
      void commit(equipItem(profile, selected.item.id), selected.item.name + ' equipped for the next pull.', () => unequip.focus({ preventScroll: true }))
  }
  unequip.onclick = () => {
    if (profile && selected && gearAvailable())
      void commit(unequipSlot(profile, selected.item.slot), selected.item.name + ' unequipped.', () => equip.focus({ preventScroll: true }))
  }
  document.querySelector('#practice legend')!.textContent = 'Base rig'
  document.querySelector('#practice')!.addEventListener('change', inspect)

  function refresh() {
    const c = profile?.contract
    const active = c?.status === 'active'
    const objective = active && c ? ' · Next target: ' + hunts[stages[c.stage]].label : ''
    const banked = profile?.banked.length ?? 0
    progress.textContent = profile
      ? `${c ? c.stage : 0} / ${stages.length} objectives · ${banked} specimen${banked === 1 ? '' : 's'} banked${objective}`
      : ''
    action.hidden = Boolean(armed && !retry)
    action.disabled = busy
    action.textContent = retry ? 'Retry' : active ? 'Prepare next cast' : c ? 'Repeat contract' : 'Start contract'
    leave.hidden = !active
    leave.disabled = busy || Boolean(retry)
    refreshInventory()
    scene.refresh()
  }

  function prepare() {
    const c = profile?.contract
    if (!profile || !c || c.status !== 'active') return
    armed = c.equipmentLocked
    scene.prepare(stages[c.stage], c.rig, c.seed, contractTuning(profile))
    refresh()
  }

  async function load() {
    profile = undefined
    selected = undefined
    totals.textContent = ''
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
        ? c.equipmentLocked ? 'Checkpoint restored. Restart this target with its saved seed and rig.' : 'Checkpoint restored. Review your equipment before preparing the next cast.'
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
    if (profile.contract?.status === 'active') {
      if (profile.contract.equipmentLocked) prepare()
      else void commit(lockEquipment(profile), 'Rig ready. Aim for the next target.', prepare)
      return
    }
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
    syncControls,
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
        ? next.contract?.status === 'completed' ? 'Final specimen banked. Contract complete.' : 'Specimen banked. Inspect your reward before preparing the next cast.'
        : 'Cast ended. Retry this objective or retreat with your banked specimens.'
      void commit(next, message)
    },
  }
}
