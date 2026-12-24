import { beginSurvey, contractModifiers, discoverMooring, dockSurvey, endSurvey, equipItem, lockSurveyEquipment, serviceSurvey, settleSurvey, severSurvey,
  stages, unequipSlot, type ContractModifier, type Profile } from './contract.js'
import { emberWisp, vergeMooring } from './cavern.js'
import { fittedPartName, mountBuildBench } from './build-bench.js'
import { caughtSpecimens } from './survey.js'
import { surveyRigTuning } from './dive-rig.js'
import type { DiveBank, DiveSnapshot } from './dive.js'
import { hunts, practiceParts, starterRig, type PracticeRig } from './practice.js'
import { createProfileStore, StaleProfileError } from './profile-store.js'
import { describeItem, type Reward } from './rewards.js'

type View = 'workshop' | 'preview' | 'dive' | 'breach' | 'inspector' | 'failure'

interface Station {
  selectedRig(): PracticeRig
  restoreRig(rig: PracticeRig): void
  launch(profile: Profile, bellRide: boolean): void
  setCheckpointBlocked(blocked: boolean): void
  stop(): void
}

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const button = (id: string) => get<HTMLButtonElement>(id)

export function checkpointBank(origin: { x: number, y: number }): DiveBank {
  return origin.x === vergeMooring.x && origin.y === vergeMooring.y ? vergeMooring.id : 'town'
}

function totals(rewards: readonly Reward[]) {
  let xp = 0, tokens = 0
  const materials = new Map<string, number>()
  for (const reward of rewards) {
    xp += reward.xp
    tokens += reward.bossTokens
    materials.set(reward.material, (materials.get(reward.material) ?? 0) + reward.materialCount)
  }
  return [xp + ' XP', ...Array.from(materials, ([name, count]) => count + ' × ' + name),
    tokens + ' boss token' + (tokens === 1 ? '' : 's')].join(' · ')
}

export function mountSurvey(station: Station, seedForNewSurvey: () => number) {
  const panel = get('survey-panel'), title = get('survey-title'), progress = get('survey-progress')
  const notice = get('survey-notice'), preview = get('survey-preview'), breach = get('survey-breach')
  const action = button('survey-action'), skip = button('survey-continue'), workshop = button('survey-workshop')
  const retreat = button('survey-retreat'), equip = button('survey-equip')
  const storage = get<HTMLDetailsElement>('survey-storage'), loadout = get('dive-loadout')
  const parts = get<HTMLFieldSetElement>('dive-parts'), toggle = get<HTMLInputElement>('dive-toggle')
  const modifier = get<HTMLSelectElement>('survey-modifier'), itemSelect = get<HTMLSelectElement>('survey-item')
  const departure = get<HTMLSelectElement>('survey-start')
  const trace = button('dive-trace'), traceParent = trace.parentElement!
  const store = createProfileStore()
  let profile: Profile | undefined
  let view: View = 'workshop'
  let busy = true
  let retry: (() => Promise<void>) | undefined
  let selection = ''
  let showBreakTrace = false

  const refreshBuild = mountBuildBench(update => {
    if (!profile || busy || retry || profile.survey?.status === 'active') return
    void save(update(profile), () => { notice.textContent = 'Rig fitted for the next survey.' })
  })

  panel.querySelector('.survey-bench')!.append(loadout)
  button('dive-fit').hidden = true
  parts.querySelector('legend')!.textContent = 'Base fittings'
  get('dive-fit-hint').textContent = 'Workshop parts replace the base fitting in their slot.'
  modifier.replaceChildren(...Object.entries(contractModifiers).map(([id, entry]) => new Option(entry.label, id)))

  function refreshInventory() {
    if (!profile) return
    const rewards = profile.rewards
    get('survey-totals').textContent = totals(rewards)
    get('survey-empty').hidden = rewards.length > 0
    get('survey-inventory').hidden = rewards.length === 0
    if (!rewards.length) return
    const selected = rewards.find(reward => reward.item.id === selection) ?? rewards[rewards.length - 1]
    const item = selected.item
    itemSelect.replaceChildren(...rewards.map(({ item }, i) => new Option('Haul ' + (i + 1) + ' · ' + item.name, item.id)).reverse())
    itemSelect.value = selection = item.id
    const wearing = profile.equipped[item.slot] === item.id
    const equippedIds = profile.equipped
    const equipped = rewards.map(r => r.item).filter(part => equippedIds[part.slot] === part.id)
    const after = equipped.filter(part => part.slot !== item.slot)
    if (!wearing) after.push(item)
    const survey = profile.survey?.status === 'active' ? profile.survey : undefined
    const rig = survey?.rig ?? station.selectedRig()
    const condition = survey?.modifier ?? 'standard'
    const template = survey ? survey.loadout : profile.buildLoadout
    const beforeTuning = surveyRigTuning(rig, equipped, condition, template), afterTuning = surveyRigTuning(rig, after, condition, template)
    const stats = { reelSpeed: 'Haul speed', reliefRate: 'Relief/s', penetration: 'Penetration', reach: 'Reach',
      safeTension: 'Safe tension', hookPower: 'Hook power', bossReliefBonus: 'Chain-Eater relief/s', steerSpeed: 'Steering speed',
      wearCoefficient: 'Wear factor', tensionLoad: 'Reel load/s', utilityCooldownReduction: 'Cooldown reduction', escapeSpeed: 'Slack drift' } as const
    const changes = (Object.keys(stats) as (keyof typeof stats)[]).flatMap(stat => {
      const before = beforeTuning[stat], next = afterTuning[stat]
      return next !== before ? [stats[stat] + ' ' + before + ' → ' + next] : []
    })
    const current = equipped.find(part => part.slot === item.slot)?.name ??
      fittedPartName(profile, item.slot) ?? (item.slot === 'core' || item.slot === 'relic' ? 'Standard' :
        practiceParts[item.slot].find(part => part.id === rig[item.slot as keyof PracticeRig])!.label)
    get('survey-description').textContent = item.rarity + ' ' + item.slot + ' · ' + describeItem(item)
    get('survey-comparison').textContent = ['Fitted ' + item.slot + ' · ' + current,
      (wearing ? 'If removed · ' : 'If equipped · ') + (changes.join(' · ') || 'Same rig stats')].join('. ')
    equip.textContent = (wearing ? 'Unequip ' : 'Equip ') + item.name
  }

  function refresh() {
    const survey = profile?.survey
    const active = survey?.status === 'active'
    const blocked = busy || Boolean(retry)
    const rewards = profile?.rewards ?? []
    const atLanding = survey && checkpointBank(survey.origin) === vergeMooring.id
    const completed = survey?.targets.filter(id => caughtSpecimens(survey.captures).some(capture => capture.species === id)) ?? []
    refreshBuild(profile, Boolean(profile) && !active && (view === 'workshop' || view === 'preview'), blocked)
    panel.dataset.view = view
    title.textContent = { workshop: 'Surface workshop', preview: 'Verge survey', dive: 'Verge survey',
      breach: atLanding ? 'Fork Landing' : 'Surface breach', inspector: 'Haul inspector',
      failure: atLanding ? 'Back at Fork Landing' : 'Back at the winch' }[view]
    progress.textContent = !profile ? '' : [(active || view === 'breach') && survey
      ? completed.length + ' / ' + survey.targets.length + ' objectives' : '',
      view !== 'dive' ? rewards.length + ' banked' : '',
      active && view === 'dive' && survey.modifier !== 'standard' ? contractModifiers[survey.modifier].label : ''].filter(Boolean).join(' · ')
    get('survey-orders').hidden = view !== 'dive'
    if (active && view === 'dive') {
      get('survey-remaining').textContent = survey.targets.filter(id => !completed.includes(id)).map(id => hunts[id].label).join(' · ')
    }
    preview.hidden = view !== 'preview'
    if (!preview.hidden) {
      const targets = active ? survey.targets : stages
      get('survey-targets').replaceChildren(...targets.map(id => {
        const li = document.createElement('li'), image = new Image()
        image.src = './' + id + '.svg'
        image.alt = ''
        li.append(image, hunts[id].label + (active && completed.includes(id) ? ' · Banked' : ''))
        return li
      }))
      if (active) modifier.value = survey.modifier
      get('survey-condition').textContent = contractModifiers[modifier.value as ContractModifier].description
      const bellOpen = Boolean(profile?.openMoorings?.includes(vergeMooring.id))
      get('survey-departure').hidden = active || !bellOpen
      departure.disabled = blocked || active || !bellOpen
      get('survey-start-hint').textContent = active ? 'Resume from ' + (atLanding ? 'Fork Landing.' : 'the town winch.') :
        !bellOpen ? 'To open the Bell stop, steer down to the first fork and turn right to Fork Landing.' :
        departure.value === vergeMooring.id ? 'Ride to Fork Landing. Reel catches back to the Bell to bank them there.' :
        'Start at the surface. Reel catches back to the winch, or dock at Fork Landing.'
    }
    modifier.disabled = blocked || active
    breach.hidden = view !== 'breach'
    if (!breach.hidden && rewards.length) {
      const main = survey?.captures.at(-1)
      const reward = rewards.find(r => r.transactionId === main?.transactionId) ?? rewards[rewards.length - 1]
      const echo = main?.echo && rewards.find(r => r.transactionId === main.echo!.transactionId)
      const species = reward.item.provenance.species
      const ember = reward.item.provenance.targetId === emberWisp.id
      get<HTMLImageElement>('survey-specimen').src = './' + species + '.svg'
      get('survey-catch').textContent = (ember ? 'Ember Wisp' : hunts[species].label) + ' banked'
      get('survey-payout').textContent = [reward.item.name, '+' + reward.xp + ' XP' + (ember ? ' (includes +6 XP for the Ember Wisp)' : ''),
        reward.materialCount + ' × ' + reward.material, reward.bossTokens ? '+1 boss token' : '',
        echo ? 'Spectral haul · ' + echo.item.name + ' · +' + echo.xp + ' XP · ' + echo.materialCount + ' × ' + echo.material : ''].filter(Boolean).join(' · ')
    }
    storage.hidden = !profile || view !== 'workshop' && view !== 'inspector'
    loadout.hidden = !profile || active || view !== 'preview' && view !== 'workshop'
    parts.disabled = blocked || loadout.hidden
    toggle.disabled = blocked
    itemSelect.disabled = equip.disabled = blocked || Boolean(active && survey.equipmentLocked)
    if (!storage.hidden) refreshInventory()

    const labels = { workshop: active ? 'Review survey' : 'Preview survey',
      preview: active ? 'Resume dive' : 'Start survey', dive: '', failure: 'Try again',
      breach: 'Inspect reward', inspector: active ? 'Continue survey' : 'Preview next survey' }
    action.textContent = retry ? 'Retry' : busy ? profile ? 'Saving…' : 'Loading profile…' : labels[view]
    action.hidden = view === 'dive' && !retry
    action.disabled = busy
    skip.textContent = active ? atLanding ? 'Continue from Fork Landing' : 'Continue survey' : 'Preview next survey'
    skip.hidden = view !== 'breach'
    workshop.hidden = view === 'workshop' || view === 'dive'
    retreat.hidden = !active
    skip.disabled = workshop.disabled = retreat.disabled = blocked
    get('dive-station').hidden = view !== 'dive'
    get('dive-station').inert = Boolean(retry)
    station.setCheckpointBlocked(blocked)
    const resultView = view === 'breach' || view === 'inspector' || view === 'failure' || view === 'workshop' && showBreakTrace
    const traceHost = resultView ? panel.querySelector('.survey-actions')! : traceParent
    if (trace.parentElement !== traceHost) traceHost.append(trace)
  }

  function enter(next: View, message = '') {
    view = next
    get<HTMLDetailsElement>('survey-orders').open = false
    notice.textContent = message
    if (next === 'inspector') storage.open = true
    refresh()
    if (next !== 'dive') title.focus()
  }

  function launch(bellRide = false) {
    showBreakTrace = false
    enter('dive')
    station.launch(profile!, bellRide)
  }

  async function load() {
    busy = true
    retry = undefined
    profile = undefined
    selection = ''
    showBreakTrace = false
    station.stop()
    enter('workshop', 'Opening the local checkpoint…')
    try {
      const loaded = await store.load()
      profile = loaded.profile
      const survey = profile.survey
      toggle.checked = profile.settings.toggle
      modifier.value = 'standard'
      departure.value = 'town'
      station.restoreRig(profile.workshopRig ?? survey?.rig ?? starterRig)
      if (survey?.status === 'active' && survey.equipmentLocked) launch()
      else {
        const status = survey?.status === 'active' ? 'Checkpoint restored. Resume from ' +
          (checkpointBank(survey.origin) === vergeMooring.id ? 'Fork Landing' : 'the winch') + ' with your banked hauls.' :
          survey?.status === 'completed' ? 'Survey complete. Your hauls are in storage.' :
          survey?.status === 'severed' ? 'Survey ended when the Chain-Eater cut the empty line. Your banked hauls are safe.' :
          survey?.status === 'retreated' ? 'Survey closed. Your banked hauls are in storage.' : 'Choose a base rig and preview the Verge survey.'
        notice.textContent = [loaded.notice, status].filter(Boolean).join(' ')
      }
    } catch (error) {
      notice.textContent = 'Profile unavailable. ' + String(error)
      retry = load
    } finally {
      busy = false
      refresh()
      if (retry) action.focus()
    }
  }

  async function save(next: Profile, saved: () => void) {
    if (!profile || busy) return
    busy = true
    retry = undefined
    refresh()
    try {
      profile = await store.save(profile, next)
    } catch (error) {
      if (error instanceof StaleProfileError) {
        station.stop()
        notice.textContent = 'Another tab updated this profile. Retry to load its checkpoint.'
        retry = load
      } else {
        notice.textContent = 'Save failed. Retry to commit this checkpoint. ' + String(error)
        retry = () => save(next, saved)
      }
      return
    } finally {
      busy = false
      refresh()
      if (retry) action.focus()
    }
    saved()
  }

  function continueDive() {
    if (profile?.survey?.status !== 'active') {
      modifier.value = 'standard'
      departure.value = 'town'
      enter('preview')
    } else if (profile.survey.equipmentLocked) launch()
    else void save(lockSurveyEquipment(profile), launch)
  }

  action.onclick = () => {
    if (retry) { void retry(); return }
    if (busy || !profile) return
    if (view === 'workshop') { enter('preview'); return }
    if (view === 'breach') { enter('inspector'); return }
    if (view === 'preview' && profile.survey?.status !== 'active') {
      const start = profile.openMoorings?.includes(vergeMooring.id) && departure.value === vergeMooring.id ? vergeMooring.id : 'town'
      void save(beginSurvey(profile, seedForNewSurvey(), station.selectedRig(), modifier.value as ContractModifier, start),
        () => launch(start === vergeMooring.id))
    } else continueDive()
  }

  skip.onclick = continueDive
  workshop.onclick = () => enter('workshop')
  retreat.onclick = () => {
    if (!profile || busy || retry) return
    station.stop()
    void save(endSurvey(profile), () => enter('workshop', 'Retreated. Your banked hauls are safe.'))
  }
  modifier.onchange = refresh
  departure.onchange = refresh
  parts.addEventListener('change', () => {
    if (!profile || busy || retry) return
    void save({ ...profile, workshopRig: station.selectedRig() }, refresh)
  })
  toggle.addEventListener('change', () => {
    if (!profile || busy || retry) return
    void save({ ...profile, settings: { ...profile.settings, toggle: toggle.checked } }, refresh)
  })
  itemSelect.onchange = () => { selection = itemSelect.value; refreshInventory() }
  equip.onclick = () => {
    if (!profile || busy || retry) return
    const item = profile.rewards.find(reward => reward.item.id === selection)?.item
    if (!item) return
    const remove = profile.equipped[item.slot] === item.id
    void save(remove ? unequipSlot(profile, item.slot) : equipItem(profile, item.id), () => {
      notice.textContent = item.name + (remove ? ' unequipped.' : ' equipped for the next dive.')
      refresh()
    })
  }

  return {
    load,
    live: () => view === 'dive' && !busy && !retry,
    checkpoint(state: DiveSnapshot, terminal: boolean, docked: boolean, serviced: boolean, reason: string) {
      if (!profile || !profile.survey || view !== 'dive' || busy || retry) return
      const attempt = profile.survey.attemptId
      let next = profile
      const openedPassage = state.passage?.open && !profile.openPassage
      if (openedPassage) next = { ...next, openPassage: true }
      if (state.mooring?.open && !profile.openMoorings?.includes(vergeMooring.id)) next = discoverMooring(next, attempt)
      const lantern = state.lantern && { fuel: state.lantern.fuel, dimmed: state.lantern.dimmed, serviceUsed: state.lantern.serviceUsed }
      if (serviced && lantern) next = serviceSurvey(next, attempt, lantern.dimmed)
      else if (docked) next = dockSurvey(next, attempt, lantern)
      if (!terminal) {
        if (next === profile) return
        notice.textContent = openedPassage ? 'Saving shortcut…' : 'Saving mooring…'
        void save(next, () => {
          notice.textContent = openedPassage ? 'Shortcut opened.' : serviced ? 'Serviced at Fork Landing. Chain repaired and lantern refilled.' :
            docked ? 'Docked at Fork Landing. Reel catches here to bank them.' :
            'Fork Landing opened. The Bell can return here on a later survey.'
        })
        return
      }
      if (state.phase === 'broken' && !state.contact) {
        notice.textContent = 'Closing survey…'
        void save(severSurvey(next, attempt), () => {
          showBreakTrace = true
          enter('workshop', reason + ' Survey ended. Your banked hauls are safe.')
        })
        return
      }
      const hauled = state.phase === 'hauled'
      next = settleSurvey(next, attempt, hauled ? 'hauled' : 'failed', state.contact?.targetId, state.integrity, state.mooring?.bank, hauled ? lantern : undefined, hauled ? state.utility?.echoTargetId : undefined)
      notice.textContent = hauled ? 'Banking haul…' : 'Saving checkpoint…'
      void save(next, () => {
        selection = ''
        if (hauled) {
          const bank = state.mooring?.bank === vergeMooring.id ? 'Fork Landing' : 'the winch'
          enter('breach', 'Haul saved at ' + bank + '.' + (next.survey?.status === 'completed' ? ' Survey complete. All objectives are banked.' : ''))
        }
        else enter('failure', reason + ' Your banked hauls and last saved chain integrity are safe.')
      })
    },
  }
}
