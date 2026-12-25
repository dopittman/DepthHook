import { mooringEarnings } from './mooring-jobs.js'
import { chartStatus } from './abyssal-chart.js'
import { deepBalance, mountOfferings } from './deep-offerings.js'
import { frontierUniques, patternSources, patternPrice } from './frontier-gear.js'
import { campaignStatus, makePattern, patternCurrency } from './expedition-profile.js'
import { mountInputSettings } from './input-settings.js'
import { mountFieldKitBench } from './field-kit-bench.js'
import { mountEndgameBench } from './endgame-bench.js'
import { startExpedition } from './expedition-profile.js'
import { mountSaveFiles } from './save-files.js'
import { mountExpeditionPanel } from './expedition-panel.js'
import { createBreachAudio } from './breach-audio.js'
import { chaseCheckpoint, fitCandle, hasCandle, hasJaw, whiteEel } from './chase-items.js'
import { forgeOpen, rescueOdda } from './town.js'
import { mountTownBench } from './town-bench.js'
import { mountFieldGuide } from './field-guide.js'
import { drawContractChart } from './contract-chart.js'
import { buildSlots } from './build-gear.js'
import { isItemLocked } from './crafting.js'
import { mountCraftingBench } from './crafting-bench.js'
import { mountPassiveBench } from './passive-bench.js'
import { applyPassives, haulerXP } from './passives.js'
import { inventoryItems, redeemUnique, tokenBalance, uniquePrice } from './token-exchange.js'
import { surveyUniques } from './build-gear.js'
import { vergeOrders, orderUnlocked, satisfiesObjective, type Order } from './verge-orders.js'
import { beginSurvey, contractModifiers, discoverMooring, dockSurvey, endSurvey, equipItem, lockSurveyEquipment, serviceSurvey, settleSurvey, severSurvey,
  unequipSlot, type ContractModifier, type Profile } from './contract.js'
import { emberWisp, hollowPassage, vergeMooring } from './cavern.js'
import { fittedPartName, mountBuildBench } from './build-bench.js'
import { caughtSpecimens, nextSurveySeed } from './survey.js'
import { surveyRigTuning } from './dive-rig.js'
import type { DiveBank, DiveSnapshot } from './dive.js'
import { hunts, practiceParts, starterRig, type PracticeRig } from './practice.js'
import { createProfileStore, playingDemo, StaleProfileError } from './profile-store.js'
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

function rarityGlyph(rarity: Reward['item']['rarity']) { return { Common: '○', Magic: '◇', Unique: '✦' }[rarity] }

function totals(profile: Profile) {
  const tokens = tokenBalance(profile)
  const chart = chartStatus(profile)
  const materials = new Map<string, number>()
  for (const reward of profile.rewards) {
    materials.set(reward.material, (materials.get(reward.material) ?? 0) + reward.materialCount)
  }
  for (const source of [mooringEarnings(profile).materials,campaignStatus(profile).materials,chart.materials,deepBalance(profile)]) {
    for (const [name,n] of Object.entries(source)) if(n) materials.set(name,(materials.get(name)??0)+n)
  }
  return [haulerXP(profile) + ' XP', ...(chart.charts ? [chart.charts+' Charts'] : []), ...Array.from(materials, ([name, count]) => count + ' × ' + name),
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
  const order = get<HTMLSelectElement>('survey-order'), unique = get<HTMLSelectElement>('token-unique')
  order.replaceChildren(...Object.entries(vergeOrders).map(([id, entry]) => new Option(entry.name, id)))
  unique.replaceChildren(...surveyUniques.map(part => new Option(part.name, part.id)))
  const breachAudio = createBreachAudio(), sound = get<HTMLInputElement>('breach-sound')
  document.addEventListener('pointerdown', () => { if (sound.checked) breachAudio.unlock() })
  document.addEventListener('keydown', () => { if (sound.checked) breachAudio.unlock() })
  sound.onchange = () => {
    if (!profile || busy || retry) return
    if (sound.checked) breachAudio.unlock()
    void save({ ...profile, settings: { ...profile.settings, sound: sound.checked } }, refresh)
  }
  const filter = get<HTMLSelectElement>('gear-filter')
  for (const slot of buildSlots) filter.add(new Option(slot[0].toUpperCase() + slot.slice(1), slot))
  const store = createProfileStore()
  let profile: Profile | undefined
  let view: View = 'workshop'
  let busy = true
  let retry: (() => Promise<void>) | undefined
  let previewSeed: number | undefined
  let selection = ''
  let showBreakTrace = false

  function workshopChange(update: (profile: Profile) => Profile) {
    if (!profile || busy || retry || profile.survey?.status === 'active') return
    const next = update(profile)
    if (next !== profile) void save(next, () => { notice.textContent = 'Workshop changes saved.' })
  }
  const refreshSaveFiles = mountSaveFiles(get('save-files'), store, () => { void load() })
  const patterns = get<HTMLSelectElement>('boss-pattern')
  patterns.replaceChildren(...frontierUniques.map(p => new Option(p.name+' · '+p.source,p.id)))
  const make = button('make-pattern')
  patterns.onchange = () => refresh()
  make.onclick = () => workshopChange(p => makePattern(p,patterns.value))
  const refreshInput = mountInputSettings(get('input-settings'), changes => {
    if (profile && !busy && !retry) void save({ ...profile, settings: { ...profile.settings, ...changes } }, refresh)
  })
  const refreshOfferings = mountOfferings(get('deep-offerings'), workshopChange)
  const refreshKit = mountFieldKitBench(get('field-kit-bench'), workshopChange)
  const refreshEndgame = mountEndgameBench(get('endgame-bench'), update => {
    if (!profile || busy || retry) return
    const next = update(profile)
    if (next !== profile) void save(next, refresh)
  })
  const refreshExpedition = mountExpeditionPanel(get('regional-expedition'), update => {
    if (!profile || busy || retry) return
    const next = update(profile)
    if (next !== profile) void save(next, refresh)
  }, () => enter('workshop'))
  const refreshTown = mountTownBench(get('town-people'), update => {
    if (profile && !busy && !retry) void save(update(profile), refresh)
  })
  const refreshGuide = mountFieldGuide(get('field-guide'), update => {
    if (profile && !busy && !retry) void save(update(profile), refresh)
  })
  const refreshPassives = mountPassiveBench(get('passive-bench'), workshopChange)
  const refreshCrafting = mountCraftingBench(get('craft-bench'), workshopChange)
  const refreshBuild = mountBuildBench(update => {
    if (!profile || busy || retry || profile.survey?.status === 'active') return
    void save(update(profile), () => { station.restoreRig(profile!.workshopRig ?? starterRig); notice.textContent = 'Workshop rig saved.' })
  })

  panel.querySelector('.survey-bench')!.append(loadout)
  button('dive-fit').hidden = true
  parts.querySelector('legend')!.textContent = 'Base fittings'
  get('dive-fit-hint').textContent = 'Workshop parts replace the base fitting in their slot.'
  modifier.replaceChildren(...Object.entries(contractModifiers).map(([id, entry]) => new Option(entry.label, id)))

  function refreshInventory() {
    if (!profile) return
    get('survey-totals').textContent = totals(profile)
    const allItems = inventoryItems(profile)
    const protectedIds = new Set(allItems.filter(i => profile!.equipped[i.slot] === i.id || isItemLocked(profile!,i.id)).map(i=>i.id))
    const loose = allItems.filter(i=>!protectedIds.has(i.id))
    const overflow = new Set(loose.slice(Math.max(0,40-protectedIds.size)).map(i=>i.id))
    get('overflow-note').textContent = overflow.size ? overflow.size + ' spare fittings held in overflow. Select Overflow to inspect them.' : ''
    const search = get<HTMLInputElement>('survey-search').value.trim().toLowerCase()
    const items = allItems.filter(item => ((filter.value === 'all' && !overflow.has(item.id)) || (filter.value === 'overflow' && overflow.has(item.id)) || item.slot === filter.value ||
      item.rarity === filter.value || (filter.value === 'locked' && isItemLocked(profile!, item.id))) &&
      (!search || [item.name, item.provenance.targetId, ...item.affixes.map(a=>a.id)].join(' ').toLowerCase().includes(search)))
    get('survey-empty').textContent = allItems.length ? 'No matching parts.' : 'Haul a specimen to bank your first part.'
    get('survey-empty').hidden = items.length > 0
    get('survey-inventory').hidden = items.length === 0
    if (!items.length) return
    const item = items.find(item => item.id === selection) ?? items[items.length - 1]
    itemSelect.replaceChildren(...items.map((item, i) => new Option((item.id.startsWith('token-exchange/') ? 'Exchange' : 'Haul ' + (i + 1)) + ' · ' + rarityGlyph(item.rarity) + ' ' + item.name, item.id)).reverse())
    itemSelect.value = selection = item.id
    const wearing = profile.equipped[item.slot] === item.id
    const equippedIds = profile.equipped
    const equipped = allItems.filter(part => equippedIds[part.slot] === part.id)
    const after = equipped.filter(part => part.slot !== item.slot)
    if (!wearing) after.push(item)
    const survey = profile.survey?.status === 'active' ? profile.survey : undefined
    const rig = survey?.rig ?? station.selectedRig()
    const condition = survey?.modifier ?? 'standard'
    const template = survey ? survey.loadout : profile.buildLoadout
    const beforeTuning = applyPassives(surveyRigTuning(rig, equipped, condition, template), profile.passives)
    const afterTuning = applyPassives(surveyRigTuning(rig, after, condition, template), profile.passives)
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
    get('survey-description').draggable = !survey?.equipmentLocked
    get('survey-description').textContent = rarityGlyph(item.rarity) + ' ' + item.rarity + ' ' + item.slot + ' · ' + describeItem(item) + ' · Source: ' + item.provenance.targetId
    get('survey-comparison').textContent = ['Fitted ' + item.slot + ' · ' + current,
      (wearing ? 'If removed · ' : 'If equipped · ') + (changes.join(' · ') || 'Same rig stats')].join('. ')
    equip.textContent = (wearing ? 'Unequip ' : 'Equip ') + item.name
  }

  function refresh() {
    const survey = profile?.survey
    const active = survey?.status === 'active'
    const blocked = busy || Boolean(retry)
    refreshInput(profile, blocked)
    const rewards = profile?.rewards ?? []
    get('breach-sound-setting').hidden = !profile || view !== 'workshop'
    sound.checked = profile?.settings.sound ?? false
    sound.disabled = blocked
    const atLanding = survey && checkpointBank(survey.origin) === vergeMooring.id
    const completed = survey?.targets.filter(id => caughtSpecimens(survey.captures).some(capture => satisfiesObjective(survey.order, id, capture))) ?? []
    refreshBuild(profile, Boolean(profile) && !active && (view === 'workshop' || view === 'preview'), blocked)
    const town = Boolean(profile) && view === 'workshop' && !active
    get('passive-panel').hidden = !town
    get('craft-panel').hidden = !town || !profile || !forgeOpen(profile)
    if (town) { refreshPassives(profile, blocked); refreshCrafting(profile, blocked) }
    panel.classList.toggle('region-active', Boolean(profile?.campaign?.active))
    panel.classList.toggle('region-retry', Boolean(retry))
    refreshSaveFiles(view, blocked, Boolean(retry && !profile))
    refreshExpedition(profile, blocked, view)
    refreshEndgame(profile, blocked, view)
    const patternHost = get('pattern-forge')
    patternHost.hidden = !profile?.campaign?.history.length || view !== 'workshop' || Boolean(profile?.campaign?.active)
    if (!patternHost.hidden && profile) {
      const part=frontierUniques.find(p=>p.id===patterns.value)!
      const balance=patternCurrency(profile,part.source as typeof patternSources[number])
      const owned=profile.campaign?.patterns?.some(r=>r.baseId===part.id) || inventoryItems(profile).some(i=>i.baseId===part.id)
      get('pattern-preview').textContent=part.description+' '+balance+' of '+patternPrice+' '+part.source+' marks.'
      make.disabled=blocked || Boolean(active) || Boolean(owned) || balance<patternPrice
      make.textContent=owned?'Pattern owned':'Make '+part.name
    }
    refreshKit(profile, blocked, view)
    refreshOfferings(profile, blocked, view)
    refreshTown(profile, blocked, view)
    refreshGuide(profile, blocked, view)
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
      if (playingDemo) order.value = 'quick'
      else if (active) order.value = survey.order ?? 'survey'
      for (const option of order.options) option.disabled = !profile || !orderUnlocked(profile, option.value as Order)
      order.disabled = playingDemo || active || blocked
      if (profile && previewSeed === undefined) previewSeed = nextSurveySeed(profile, seedForNewSurvey())
      drawContractChart(get<HTMLCanvasElement>('contract-chart'), active ? (survey.rulesVersion && survey.seed) : previewSeed, Boolean(profile?.openMoorings?.length), departure.value === vergeMooring.id)
      const selected = order.value as Order
      const targets = active ? survey.targets : vergeOrders[selected].targets
      get('survey-pool').textContent = selected === 'elite' ? 'Elite target · Ember Wisp. Dim your lantern in the western pocket.' :
        'In these waters · Wisp, Gutfin, armored Shardback, Ember Wisp and Chain-Eater. Bank a Wisp to unlock the Ember hunt. Your first Chain-Eater opens repeat boss hunts.'

      get('survey-targets').replaceChildren(...targets.map(id => {
        const li = document.createElement('li'), image = document.createElement('span')
        image.className = 'specimen-portrait'
        image.setAttribute('aria-hidden','true')
        image.style.backgroundImage = 'url(./creature-'+(selected==='elite' ? 'ember-wisp' : id)+'.webp)'
        li.append(image, (selected === 'elite' ? 'Ember Wisp' : hunts[id].label) + (active && completed.includes(id) ? ' · Banked' : ''))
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
    const gear = get('chase-gear'), candle = get<HTMLInputElement>('fit-candle')
    gear.hidden = !profile || !town || !hasJaw(profile)
    if (profile && !gear.hidden) {
      candle.disabled = blocked || !hasCandle(profile)
      candle.checked = Boolean(profile.chase?.candleFitted)
    }
    const exchange = get('token-exchange')
    exchange.hidden = !profile || view !== 'workshop'
    if (!exchange.hidden && profile) {
      const part = surveyUniques.find(part => part.id === unique.value)!
      const balance = tokenBalance(profile)
      const owned = profile.exchanges?.some(entry => entry.baseId === part.id)
      get('token-balance').textContent = balance + ' / ' + uniquePrice + ' tokens · Each banked Chain-Eater earns one.'
      get('token-effect').textContent = part.description
      button('token-redeem').textContent = owned ? 'Redeemed' : 'Redeem for ' + uniquePrice + ' tokens'
      button('token-redeem').disabled = blocked || active || owned || balance < uniquePrice
    }
    modifier.disabled = blocked || active
    breach.hidden = view !== 'breach'
    if (!breach.hidden && rewards.length) {
      const main = survey?.captures.at(-1)
      const reward = rewards.find(r => r.transactionId === main?.transactionId) ?? rewards[rewards.length - 1]
      const echo = main?.echo && rewards.find(r => r.transactionId === main.echo!.transactionId)
      const species = reward.item.provenance.species
      const eel = reward.item.provenance.targetId === whiteEel.id
      const ember = reward.item.provenance.targetId === emberWisp.id
      const model = eel ? 'white-eel' : ember ? 'ember-wisp' : species
      get('survey-specimen').style.backgroundImage = 'url(./creature-'+model+'.webp)'
      get('survey-catch').textContent = (eel ? 'White Eel' : ember ? 'Ember Wisp' : hunts[species].label) + ' banked'
      get('survey-payout').textContent = [reward.item.name, '+' + reward.xp + ' XP' + (ember ? ' (includes +6 XP for the Ember Wisp)' : ''),
        reward.materialCount + ' × ' + reward.material, reward.bossTokens ? '+1 boss token' : '',
        eel ? 'White Eel candle unlocked' : species === 'chain-eater' && rewards.find(r => r.bossTokens)?.transactionId === reward.transactionId ? 'Eater’s Jaw unlocked · use it at the fork or against armor' : '',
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
    if (playingDemo) {
      const done = profile?.survey?.status === 'completed'
      const note = get('demo-notice')
      note.hidden = view === 'dive'
      note.textContent = done ? 'Demo complete. Inspect and equip your haul. Export it from Save files in the workshop to continue in the full game.' :
        'Verge demo · Guide the hook to a Wisp and bank one quick haul. Demo progress has its own save.'
      if (done && view === 'workshop') action.hidden = true
      if (done && view === 'inspector') action.textContent = 'Return to workshop'
      if (done && view === 'breach') skip.hidden = true
      get('regional-expedition').hidden = true
      get('endgame-bench').hidden = true
    }
    station.setCheckpointBlocked(blocked)
    const resultView = view === 'breach' || view === 'inspector' || view === 'failure' || view === 'workshop' && showBreakTrace
    const traceHost = resultView ? panel.querySelector('.survey-actions')! : traceParent
    if (trace.parentElement !== traceHost) traceHost.append(trace)
  }

  function enter(next: View, message = '') {
    if (next === 'preview' && view !== 'preview') previewSeed = undefined
    view = next
    if (next === 'breach' && profile?.settings.sound) void breachAudio.play()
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
    if (playingDemo && profile.survey?.status === 'completed' && (view === 'workshop' || view === 'inspector')) { enter('workshop'); return }
    if (view === 'workshop') { enter('preview'); return }
    if (view === 'breach') { enter('inspector'); return }
    if (view === 'preview' && profile.survey?.status !== 'active') {
      const start = profile.openMoorings?.includes(vergeMooring.id) && departure.value === vergeMooring.id ? vergeMooring.id : 'town'
      void save(beginSurvey(profile, previewSeed ?? seedForNewSurvey(), station.selectedRig(), modifier.value as ContractModifier, start, order.value as Order),
        () => launch(start === vergeMooring.id))
    } else continueDive()
  }

  const passage = button('dive-hollow-entry')
  passage.onclick = () => {
    if (!profile || busy || retry || view !== 'dive' || passage.hidden) return
    const next = startExpedition(endSurvey(profile), 'carry', seedForNewSurvey())
    station.stop()
    passage.hidden = true
    void save(next, () => enter('workshop'))
  }
  skip.onclick = continueDive
  workshop.onclick = () => enter('workshop')
  retreat.onclick = () => {
    if (!profile || busy || retry) return
    station.stop()
    void save(endSurvey(profile), () => enter('workshop', 'Retreated. Your banked hauls are safe.'))
  }
  get<HTMLInputElement>('fit-candle').onchange = e => workshopChange(p => fitCandle(p, (e.target as HTMLInputElement).checked))
  order.onchange = unique.onchange = refresh
  button('token-redeem').onclick = () => {
    if (!profile || busy || retry || profile.survey?.status === 'active') return
    const next = redeemUnique(profile, unique.value)
    void save(next, () => enter('workshop', 'Redeemed. Your unique is ready to fit.'))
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
  get('survey-search').oninput = refreshInventory
  get<HTMLInputElement>('dive-motion').addEventListener('change',event => {
    if (!profile || busy || retry) return
    const motion = (event.target as HTMLInputElement).checked ? 'reduce' : 'full'
    void save({...profile,settings:{...profile.settings,motion}},refresh)
  })
  filter.onchange = refreshInventory
  get('survey-description').ondragstart = event => event.dataTransfer?.setData('application/x-gravehook-item', selection)
  itemSelect.onchange = () => { selection = itemSelect.value; refreshInventory() }
  equip.onclick = () => {
    if (!profile || busy || retry) return
    const item = inventoryItems(profile).find(item => item.id === selection)
    if (!item) return
    const remove = profile.equipped[item.slot] === item.id
    void save(remove ? unequipSlot(profile, item.slot) : equipItem(profile, item.id), () => {
      notice.textContent = item.name + (remove ? ' unequipped.' : ' equipped for the next dive.')
      refresh()
    })
  }

  return {
    load,
    showPassage(state: DiveSnapshot) {
      passage.hidden = view !== 'dive' || state.phase !== 'steering' || !state.chaseItems?.jaw ||
        Math.hypot(state.hook.x - hollowPassage.x, state.hook.y - hollowPassage.y) > hollowPassage.radius
    },
    live: () => view === 'dive' && !busy && !retry,
    checkpoint(state: DiveSnapshot, terminal: boolean, docked: boolean, serviced: boolean, reason: string) {
      if (!profile || !profile.survey || view !== 'dive' || busy || retry) return
      const attempt = profile.survey.attemptId
      let next = chaseCheckpoint(profile, attempt, state)
      const chaseChanged = next !== profile
      const rescued = state.rescue?.arrived && !forgeOpen(profile)
      if (rescued) next = rescueOdda(next, attempt)
      const openedPassage = state.passage?.open && !profile.openPassage
      const pried = state.priedShell && !profile.priedShell
      if (pried) next = { ...next, priedShell: true }
      if (openedPassage) next = { ...next, openPassage: true }
      if (state.mooring?.open && !profile.openMoorings?.includes(vergeMooring.id)) next = discoverMooring(next, attempt)
      const lantern = state.lantern && { fuel: state.lantern.fuel, dimmed: state.lantern.dimmed, serviceUsed: state.lantern.serviceUsed }
      if (serviced && lantern) next = serviceSurvey(next, attempt, lantern.dimmed)
      else if (docked) next = dockSurvey(next, attempt, lantern)
      if (!terminal) {
        if (next === profile) return
        notice.textContent = chaseChanged ? 'Saving discovery…' : rescued ? 'Helping Odda ashore…' : pried ? 'Saving opened shell…' : openedPassage ? 'Saving shortcut…' : 'Saving mooring…'
        void save(next, () => {
          notice.textContent = chaseChanged ? state.chaseItems?.grateOpen ? 'Grate opened.' : 'White Eel sighted. Return on another dive.' : rescued ? 'Odda is safe. The forge is open in town.' : pried ? 'Shardback shell opened.' : openedPassage ? 'Shortcut opened.' : serviced ? 'Serviced at Fork Landing. Chain repaired and lantern refilled.' :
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
