import { createDiveChain } from './underwater.js'
import { controlHints } from './control-hints.js'
import { reduceMotion, gameKey, keyLabel, useInputSettings } from './input-settings.js'
import { fieldLoadout } from './field-kit.js'
import { chaseLoadout, whiteEel } from './chase-items.js'
import { forgeOpen } from './town.js'
import { nessaDiveCue } from './field-guide.js'
import { assistDecision, assistEligibility } from './haul-assist.js'
import type { Profile } from './contract.js'
import { applyPassives } from './passives.js'
import { createProfileStore } from './profile-store.js'
import { buildPresets } from './build-gear.js'
import { inventoryItems } from './token-exchange.js'
import { clearSegment, emberWisp, guidePath, verge, vergeMooring } from './cavern.js'
import { baseDiveRig, createDiveRun, currentDiveVersion, type DiveSnapshot, type DiveCheckpoint } from './dive.js'
import type { Point } from './domain.js'
import { diveRigTuning, divePartEffects, surveyRigTuning } from './dive-rig.js'
import { caughtSpecimens } from './survey.js'
import { checkpointBank, mountSurvey } from './survey-panel.js'
import { hunts, starterRig, practiceParts, type Slot } from './practice.js'
import { inLanternLight, makeChart, mountDive, interpolateDive } from './dive-renderer.js'
import { fullLantern } from './lantern.js'

const element = <T extends HTMLElement>(id: string) => document.getElementById('dive-' + id) as T
const stage = element('stage'), hint = element('hint'), phase = element('phase')
const button = (id: string) => element<HTMLButtonElement>(id)
const reel = button('reel'), pause = button('pause'), release = button('release'), restart = button('new')
const travel = button('travel'), guide = element<HTMLSelectElement>('guide')
const motion = element<HTMLInputElement>('motion'), toggle = element<HTMLInputElement>('toggle')
const chartPanel = element<HTMLDetailsElement>('chart')
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
motion.checked = reduceMotion()
motionQuery.addEventListener('change', () => { motion.checked = reduceMotion() })
if (matchMedia('(max-width:680px)').matches) chartPanel.open = false
button('retry').onclick = () => location.reload()

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text
}
const readings = {
  depth: element('depth'), home: element('home'), left: element('left'), integrity: element('integrity'),
  tension: element('tension'), resistance: element('resistance')
}
const metres = (units: number) => (units / 10).toFixed(1) + ' m'
function wayHome(state: DiveSnapshot) {
  const next = state.route.at(-2)
  const home = state.mooring?.bank === vergeMooring.id ? vergeMooring.name : 'Winch'
  if (!next || state.length < 2) return home === 'Winch' ? 'At winch' : 'At ' + home
  const angle = Math.atan2(next.y - state.hook.y, next.x - state.hook.x)
  const direction = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][(Math.round(angle * 4 / Math.PI) + 8) % 8]
  return direction + ' ' + home + ' · ' + metres(state.length)
}
const phases: Record<DiveSnapshot['phase'], string> = {
  steering: 'Steering', latched: 'Latched', reeling: 'Reeling', aborted: 'Released', escaped: 'Catch escaped',
  broken: 'Chain broken', deflected: 'Hook deflected', hauled: 'Hauled home'
}
const catchActive = (state: DiveSnapshot) => state.phase === 'latched' || state.phase === 'reeling'
const ended = (state: DiveSnapshot) => state.phase !== 'steering' && !catchActive(state)
const guidance = (from: Point, to: Point, passageOpen = false, layoutSeed?: number, grateOpen = false) => {
  const path = guidePath(from, to, passageOpen, layoutSeed, grateOpen)
  // Steer toward the furthest currently unobstructed waypoint; the physics still owns every step.
  return path.reverse().find(point => clearSegment(from, point, 7, passageOpen, layoutSeed, grateOpen)) ?? path.at(-1)
}

async function start() {
  const renderer = await mountDive(stage)
  const chart = makeChart(element<HTMLCanvasElement>('map'))
  const options = new URLSearchParams(location.search)
  const practice = options.get('mode') === 'practice'
  element('lantern-help').hidden = practice
  element('mass-label').hidden = element('train-label').hidden = !practice
  const practiceRig = element<HTMLSelectElement>('practice-rig')
  element('practice-rig-label').hidden = !practice
  const savedPractice = practice ? await createProfileStore().peek().catch(() => undefined) : undefined
  if (savedPractice) useInputSettings(savedPractice.settings)
  let controls = controlHints()
  function syncControlHints() {
    controls = controlHints()
    stage.setAttribute('aria-label','Cavern. Drag to steer or use ' + controls.steer + '. Hold ' + controls.reel + ' after latching to reel.')
    stage.setAttribute('aria-keyshortcuts',controls.steerKeys + ' ' + controls.reel)
    reel.setAttribute('aria-keyshortcuts',controls.reel)
    pause.setAttribute('aria-keyshortcuts','Escape')
    button('lantern').setAttribute('aria-keyshortcuts',controls.lamp)
    button('utility').setAttribute('aria-keyshortcuts',controls.primary)
    button('utility-two').setAttribute('aria-keyshortcuts',controls.second)
    chartPanel.querySelector('summary')?.setAttribute('aria-keyshortcuts',controls.chart)
    element('controls-help').textContent = 'Drag to steer or use ' + controls.steer + '. Once latched, lift and press again to pull. Slide sideways while pulling, or hold ' + controls.reel + ' with ' + controls.swing + ' to swing. Release to ease tension.'
    element('keys-help').textContent = controls.reel + ' reels, ' + controls.chart + ' opens the chart, and Escape pauses.'
    element('lantern-help').textContent = controls.lamp + ' dims or brightens the lantern. Dim light lasts longer and attracts the Ember Wisp, but shortens bite warnings. Fork Landing can repair the chain and refill the lantern once per survey.'
  }
  syncControlHints()
  if (savedPractice) practiceRig.add(new Option('My workshop rig', 'saved'))
  for (const preset of buildPresets.filter(p => p.id !== 'starter')) practiceRig.add(new Option(preset.name, preset.id))
  const requested = options.has('seed') ? Number(options.get('seed')) : NaN
  const explicitSeed = Number.isInteger(requested) && requested >= 0 && requested <= 0xffffffff ? requested : undefined
  let seed = explicitSeed ?? 42
  let checkpoint: DiveCheckpoint | undefined
  let survey: ReturnType<typeof mountSurvey> | undefined
  let rideStarted: number | undefined
  let nessaTeaching = false
  let checkpointBlocked = false
  const canPlay = () => rideStarted === undefined && (practice || Boolean(survey?.live()))
  let rig = { ...starterRig }
  let tuning = diveRigTuning(rig)
  const slots = Object.keys(practiceParts) as Slot[]
  const selected = { ...rig }
  const parts = element<HTMLFieldSetElement>('parts'), fit = button('fit'), fitHint = element('fit-hint')
  for (const slot of slots) {
    const select = element<HTMLSelectElement>(slot), effect = element(slot + '-effect')
    select.replaceChildren(...practiceParts[slot].map(part => new Option(part.label, part.id)))
    select.value = selected[slot]
    select.onchange = () => {
      selected[slot] = select.value
      setText(effect, divePartEffects[select.value])
    }
    setText(effect, divePartEffects[selected[slot]])
  }
  let run = createDiveRun(seed, [], tuning)
  let state = run.snapshot(), before = state
  let chain = createDiveChain()
  let chainPose = chain.advance(state, motion.checked)
  let lastGuidedPosition:Point|undefined
  let paused = false, guiding = '', lastSteer = { x: 0, y: 0 }, lastSwing = 0
  let held = false, pressedSpace = false
  let pointer: { id: number, owner: HTMLElement, role: 'steer' | 'reel', point: Point, startX: number } | null = null
  const arrows = new Set<string>()
  const arrowsDown = () => ({ x: Number(arrows.has('ArrowRight')) - Number(arrows.has('ArrowLeft')),
    y: Number(arrows.has('ArrowDown')) - Number(arrows.has('ArrowUp')) })
  const command = (type: 'reel-start' | 'reel-stop' | 'abort' | 'dock' | 'service' | 'lantern-toggle' | 'utility' | 'rescue' | 'jaw' | 'utility-two') => run.enqueue({ tick: state.tick + 1, type })

  const assist = button('assist')
  let assistProfile: Profile | undefined, assistEnabled = false, assistNote = ''
  let checkedLatch = -1, assistUnavailable: string | undefined
  function stopAssist(message = '') {
    if (!assistEnabled) return
    assistEnabled = false
    if (state.phase === 'reeling') command('reel-stop')
    assistNote = message
    assist.setAttribute('aria-pressed', 'false')
  }
  assist.onclick = () => {
    if (paused || checkpointBlocked || !canPlay() || !catchActive(state) || assistUnavailable || pointer || held || pressedSpace) return
    if (assistEnabled) stopAssist('Manual control.')
    else { assistEnabled = true; assistNote = 'Haul assist on.' }
    updateReadings()
  }
  function assistTick() {
    if (!assistEnabled || !catchActive(state)) return
    const action = assistDecision(state, tuning.safeTension ?? baseDiveRig.safeTension)
    assistNote = action.reason
    if (action.command) command(action.command)
  }

  button('jaw').onclick = () => { if (canPlay() && !paused && state.chaseItems?.jawUse) command('jaw') }
  button('rescue').onclick = () => { if (canPlay() && !paused && state.rescue?.nearby) command('rescue') }
  const creep = element<HTMLInputElement>('creep')
  function steer(x: number, y: number) {
    const round = (n: number) => Math.round(n * 1000) / 1000
    const magnitude = Math.max(1, Math.hypot(x, y))
    const speed = state.phase === 'steering' && checkpoint?.encounters && creep.checked ? .28 : 1
    const next = { x: round(speed * x / magnitude), y: round(speed * y / magnitude) }
    if (next.x !== lastSteer.x || next.y !== lastSteer.y) {
      run.enqueue({ type: 'steer', tick: state.tick + 1, ...next })
      lastSteer = next
    }
  }
  function swing(x: number) {
    const next = Math.round(Math.max(-1, Math.min(1, x)) * 100) / 100
    if (next !== lastSwing) {
      run.enqueue({ type: 'swing', x: next, tick: state.tick + 1 })
      lastSwing = next
    }
  }
  function stopPull() {
    if (held && !ended(state)) {
      swing(0)
      command('reel-stop')
    }
    held = false
  }
  function pressPull() {
    stopAssist('Manual reel control.')
    if (!canPlay() || paused || !catchActive(state) || arrows.size && !held || pointer?.role === 'steer') return
    if (held && toggle.checked) stopPull()
    else if (!held) {
      command('reel-start')
      held = true
    }
  }
  function resetInputs() {
    stopAssist()
    if (pointer) {
      const { owner, id } = pointer
      pointer = null
      if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id)
    }
    arrows.clear()
    pressedSpace = false
    guiding = ''
    if (state.phase === 'steering') steer(0, 0)
    stopPull()
  }
  let previous = performance.now(), accumulated = 0
  function newScrollSample() { return { frames: 0, elapsedMs: 0, longestMs: 0, over34Ms: 0 } }
  let scrollFrames = newScrollSample()
  function togglePause() {
    if (!canPlay() || ended(state)) return
    resetInputs()
    paused = !paused
    previous = performance.now()
    update()
  }
  function onPointerDown(event: PointerEvent) {
    if (!canPlay() || paused || ended(state) || pointer || !event.isPrimary || event.button !== 0) return
    const owner = event.currentTarget as HTMLElement
    const role = state.phase === 'steering' ? 'steer' : 'reel'
    if (owner === reel && role === 'steer') return
    guiding = ''
    owner.focus({ preventScroll: true })
    pointer = { id: event.pointerId, owner, role, point: { x: event.clientX, y: event.clientY }, startX: event.clientX }
    owner.setPointerCapture(event.pointerId)
    if (role === 'reel') pressPull()
    event.preventDefault()
  }
  function finishPointer(event: PointerEvent) {
    if (pointer?.id !== event.pointerId) return
    const { role } = pointer
    pointer = null
    if (role === 'steer' && state.phase === 'steering') steer(0, 0)
    if (role === 'reel' && (event.type !== 'pointerup' || !toggle.checked)) stopPull()
  }
  for (const owner of [stage, reel]) {
    owner.addEventListener('pointerdown', onPointerDown)
    owner.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer?.id) return
      if (pointer.role === 'steer') {
        const bounds = stage.getBoundingClientRect()
        if (event.clientX < bounds.left || event.clientX >= bounds.right ||
            event.clientY < bounds.top || event.clientY >= bounds.bottom) {
          finishPointer(event)
          if (owner.hasPointerCapture(event.pointerId)) owner.releasePointerCapture(event.pointerId)
          return
        }
      }
      pointer.point = { x: event.clientX, y: event.clientY }
      if (pointer.role === 'reel' && held) swing((event.clientX - pointer.startX) / 54)
    })
    owner.addEventListener('pointerup', finishPointer)
    owner.addEventListener('pointercancel', finishPointer)
    owner.addEventListener('lostpointercapture', finishPointer)
    owner.addEventListener('contextmenu', event => event.preventDefault())
  }
  toggle.onchange = () => { stopPull(); updateReadings() }
  motion.onchange = () => { document.documentElement.classList.toggle('reduced-motion', motion.checked); update() }
  motionQuery.addEventListener('change', () => update())
  reel.onclick = event => {
    // Assistive technology may activate a button without sending pointer or key events.
    if (event.detail === 0 && !pressedSpace && catchActive(state)) {
      if (held) stopPull()
      else pressPull()
    }
  }
  function activateUtility() {
    stopAssist('Manual control.')
    if (canPlay() && !paused && state.utility?.eligible && !ended(state)) command('utility')
  }
  button('utility').onclick = activateUtility
  function activateSecond() { if (canPlay() && !paused && state.second?.eligible && !ended(state)) command('utility-two') }
  button('utility-two').onclick = activateSecond
  window.addEventListener('keydown', event => {
    const code = gameKey(event.code)
    if (!canPlay() || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
    const target = event.target as HTMLElement
    if (code === 'Escape' && !event.repeat) { event.preventDefault(); togglePause(); return }
    if (target.matches('input,select,textarea') || target.isContentEditable) return
    if (code === 'KeyM' && !event.repeat) { chartPanel.open = !chartPanel.open; return }
    if (paused || ended(state)) return
    if ((code === 'Digit2' || code === 'Numpad2') && !event.repeat && state.second) {
      event.preventDefault()
      activateSecond()
    }
    if ((code === 'Digit1' || code === 'Numpad1') && !event.repeat && state.utility) {
      event.preventDefault()
      activateUtility()
    }
    if (code === 'KeyL' && !event.repeat && !button('lantern').disabled) {
      event.preventDefault()
      stopAssist('Manual control.')
      command('lantern-toggle')
    }
    if (code.startsWith('Arrow')) {
      stopAssist('Manual control.')
      event.preventDefault()
      guiding = ''
      arrows.add(code)
      if (held) swing(arrowsDown().x)
    }
    if ((code === 'Space' || (code === 'Enter' && target === reel)) &&
        (target === reel || !target.closest('button,summary,a'))) {
      event.preventDefault()
      if (!event.repeat && !pressedSpace) {
        pressedSpace = true
        pressPull()
      }
    }
  })
  window.addEventListener('keyup', event => {
    const code = gameKey(event.code)
    if (arrows.delete(code) && held) swing(arrowsDown().x)
    if ((code === 'Space' || code === 'Enter') && pressedSpace) {
      event.preventDefault()
      pressedSpace = false
      if (!toggle.checked) stopPull()
    }
  })
  window.addEventListener('blur', () => { if (!paused && !ended(state)) togglePause() })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused && !ended(state)) togglePause()
  })
  travel.onclick = () => {
    if (!canPlay() || paused || state.phase !== 'steering' || !guide.value || pointer) return
    guiding = guide.value
    const selected=state.targets.find(t=>t.id===guiding)
    lastGuidedPosition=selected && {x:selected.x,y:selected.y}
    stage.focus({ preventScroll: true })
    update()
  }
  pause.onclick = togglePause
  button('lantern').onclick = () => {
    stopAssist('Manual control.')
    if (canPlay() && !paused && !ended(state) && state.lantern?.fuel) command('lantern-toggle')
  }
  button('service').onclick = () => {
    if (!canPlay() || paused || state.phase !== 'steering' || !state.mooring?.nearby ||
        !state.mooring.open || !state.lantern || state.lantern.serviceUsed) return
    resetInputs()
    command('service')
    stage.focus({ preventScroll: true })
  }
  release.onclick = () => {
    if (!canPlay() || paused || ended(state)) return
    resetInputs()
    command('abort')
  }
  button('dock').onclick = () => {
    if (!canPlay() || paused || state.phase !== 'steering' || !state.mooring?.nearby || !state.mooring.open || state.mooring.bank === vergeMooring.id) return
    resetInputs()
    command('dock')
    stage.focus({ preventScroll: true })
  }
  const rideOverlay = document.getElementById('survey-ride')!
  function finishRide() {
    rideStarted = undefined
    rideOverlay.hidden = button('skip-ride').hidden = true
    previous = performance.now()
    update()
    stage.focus({ preventScroll: true })
  }
  button('skip-ride').onclick = finishRide
  function launch(clearChart: boolean, bellRide = false) {
    resetInputs()
    checkedLatch = -1
    assistNote = ''
    creep.checked = false
    element('creep-label').hidden = !checkpoint?.encounters
    run.dispose()
    run = createDiveRun(seed, [], tuning, currentDiveVersion, checkpoint)
    state = run.snapshot()
    chain = createDiveChain()
    chainPose = chain.advance(state, motion.checked)
    before = state
    lastSteer = { x: 0, y: 0 }
    lastSwing = 0
    paused = false
    scrollFrames = newScrollSample()
    accumulated = 0
    previous = performance.now()
    rideStarted = bellRide && !motion.checked ? previous : undefined
    rideOverlay.hidden = button('skip-ride').hidden = rideStarted === undefined
    if (clearChart) chart.reset()
    update()
    if (rideStarted === undefined) stage.focus({ preventScroll: true })
    else button('skip-ride').focus({ preventScroll: true })
  }
  function startNext() {
    if (!practice) return
    seed = (seed + 1) >>> 0
    rig = { ...selected }
    checkpoint = element<HTMLSelectElement>('train').value === 'encounters' ? { encounters: true, layoutSeed: seed, capturedIds: [], integrity: 100, lantern: fullLantern() } : undefined
    const preset = buildPresets.find(p => p.id === practiceRig.value)
    if (practiceRig.value === 'saved' && savedPractice) {
      const kit = fieldLoadout(savedPractice)
      if (kit) checkpoint = {...checkpoint, kit, capturedIds:[], integrity:100, lantern:fullLantern()}
      rig = { ...savedPractice.workshopRig ?? starterRig }
      const items = inventoryItems(savedPractice).filter(item => savedPractice.equipped[item.slot] === item.id)
      tuning = applyPassives(surveyRigTuning(rig, items, 'standard', savedPractice.buildLoadout), savedPractice.passives)
    } else tuning = preset ? surveyRigTuning(rig, [], 'standard', preset.loadout) : diveRigTuning(rig)
    tuning = { ...tuning, massScale: Number(element<HTMLSelectElement>('mass').value) }
    launch(true)
  }
  restart.onclick = startNext
  fit.onclick = startNext
  function trace() {
    return { version: currentDiveVersion, region: 'fractured-verge', ticksPerSecond: 30, seed, rig: { ...rig }, tuning: { ...tuning },
      ...(checkpoint && { checkpoint }), commands: run.commands().filter(c => c.tick <= state.tick), events: run.events(), endTick: state.tick,
      snapshot: run.snapshot(), scrollingFrames: { ...scrollFrames } }
  }
  button('trace').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(trace())], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'gravehook-verge-' + seed + '-tick-' + state.tick + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  Object.assign(window, { gravehookDive: { snapshot: () => run.snapshot(), chainPose: () => structuredClone(chainPose), trace, worldToScreen: renderer.worldToScreen } })
  button('trace').disabled = false

  function steerTick() {
    if (state.phase !== 'steering') return
    let aim: Point | undefined
    if (pointer?.role === 'steer') aim = renderer.screenToWorld(pointer.point)
    else if (guiding) {
      const target = state.targets.find(t => t.id === guiding)
      const seen = target && inLanternLight(state,target) && renderer.visible(target)
      if (seen) lastGuidedPosition = {x:target.x,y:target.y}
      // Follow the selected sighting around a bend even when the camera briefly loses it.
      if (target && lastGuidedPosition && (seen || Math.hypot(state.hook.x-lastGuidedPosition.x,state.hook.y-lastGuidedPosition.y)>5)) {
        aim = guidance(state.hook,lastGuidedPosition,state.passage?.open,state.layoutSeed,state.chaseItems?.grateOpen)
      }
      if (!aim) guiding = ''
    }
    if (aim) {
      const dx = aim.x - state.hook.x, dy = aim.y - state.hook.y
      const distance = Math.hypot(dx, dy)
      const strength = Math.max(distance, 14)
      steer(dx / strength, dy / strength)
    } else {
      const axes = arrowsDown()
      steer(axes.x, axes.y)
    }
  }

  let lastOptions = ''
  function bellPosition(now: number): Point {
    const t = Math.max(0, Math.min(1, (now - rideStarted!) / 1700))
    const drop = vergeMooring.y - verge.origin.y, traverse = vergeMooring.x - verge.origin.x
    const travelled = t * t * (3 - 2 * t) * (drop + traverse)
    return { x: verge.origin.x + Math.max(0, travelled - drop), y: verge.origin.y + Math.min(drop, travelled) }
  }
  function update() {
    if (element('station').hidden) return
    chainPose = chain.advance(state, motion.checked)
    renderer.draw(state, motion.checked, rideStarted === undefined ? undefined : bellPosition(performance.now()), chainPose)
    updateReadings()
  }
  function updateReadings() {
    const riding = rideStarted !== undefined
    const unavailable = paused || riding || checkpointBlocked
    if (!riding) chart.draw(state)
    chartPanel.hidden = riding
    const landing = state.mooring
    element('landing').hidden = !landing || riding
    element('map-landing').hidden = !landing
    const dock = button('dock')
    dock.hidden = !landing?.open || !landing.nearby || landing.bank === vergeMooring.id || state.phase !== 'steering' || riding
    dock.disabled = unavailable
    const light = state.lantern
    const service = button('service'), serviceNote = element('service-note')
    serviceNote.hidden = !light || !landing?.nearby || state.phase !== 'steering'
    service.hidden = serviceNote.hidden || !landing?.open || Boolean(light?.serviceUsed)
    service.disabled = unavailable
    setText(service, landing?.bank === vergeMooring.id ? 'Repair & refuel' : 'Dock, repair & refuel')
    setText(serviceNote, light?.serviceUsed ? 'Repairs and fuel have been used for this survey.' :
      'One service per survey. Restore full chain integrity and lantern fuel.')
    if (landing) {
      setText(element('mooring'), landing.bank === vergeMooring.id ?
        'Chain anchored at Fork Landing. West leads to the Wisp pools. The eastern shaft leads down to the Chain-Eater.' :
        landing.nearby ? 'Fork Landing · Dock here to move your chain anchor and bank future hauls.' :
        'Fork Landing · Descend from town to the first fork, then steer right to the landing.')
    }
    const latched = catchActive(state), terminal = ended(state)
    element('assist-panel').hidden = practice || !latched
    if (!practice && latched) {
      if (checkedLatch !== state.contact!.tick) {
        checkedLatch = state.contact!.tick
        assistUnavailable = assistEligibility(state, assistProfile)
      }
      assist.disabled = unavailable || Boolean(assistUnavailable) || held || Boolean(pointer) || pressedSpace
      assist.setAttribute('aria-pressed', String(assistEnabled))
      setText(assist, assistEnabled ? 'Stop assist' : 'Assist haul')
      setText(element('assist-status'), assistUnavailable ?? assistNote)
    }
    const tool = state.chaseItems
    button('jaw').hidden = !tool?.jaw
    button('jaw').disabled = unavailable || terminal || !tool?.jawUse
    setText(button('jaw'), tool?.jawUse === 'armor' ? 'Bite armor with Jaw' : 'Open grate with Jaw')
    const rescue = state.rescue
    button('rescue').hidden = !rescue?.nearby || rescue.carrying || rescue.arrived
    button('rescue').disabled = unavailable || terminal
    const second = state.second
    button('utility-two').hidden = !second
    if (second) {
      setText(button('utility-two'), second.name + ' · ' + keyLabel('Digit2') + (second.cooldownTicks ? ' · ' + Math.ceil(second.cooldownTicks / 30) + ' s' : ''))
      button('utility-two').disabled = unavailable || terminal || !second.eligible
    }
    const power = state.utility
    element('power').hidden = (!power && !second) || riding
    button('utility').hidden = !power
    element('utility-state').hidden = !power
    if (power) {
      setText(button('utility'), power.name + ' · ' + keyLabel('Digit1'))
      button('utility').disabled = unavailable || terminal || !power.eligible || power.cooldownTicks > 0
      const help = tuning.build === 1 ? 'Stabilize a heavy pull.' : tuning.build === 2 ?
        'Pulse during a thrash or bite warning.' : 'Latch near a second small creature to cast an echo.'
      setText(element('utility-state'), power.echoTargetId ? 'Echo tethered · haul to bank both' :
        power.activeTicks > 0 ? power.name + ' active' : power.cooldownTicks > 0 ?
          'Ready in ' + Math.ceil(power.cooldownTicks / 30) + ' s' : power.eligible ? 'Ready' : help)
    }
    if (state.phase !== 'steering') guiding = ''
    const available = state.phase === 'steering' ? state.targets.filter(t => renderer.visible(t) && inLanternLight(state, t)) : []
    const ids = available.map(t => t.id).join('/')
    if (ids !== lastOptions || guide.options[0]?.text === 'Scanning…') {
      const previous = guide.value
      const options = available.map(t => new Option(t.id === emberWisp.id ? 'Ember Wisp · +6 XP' : hunts[t.species].label, t.id))
      guide.replaceChildren(...(options.length ? options : [new Option('None in view', '')]))
      if (available.some(t => t.id === previous)) guide.value = previous
      lastOptions = ids
    }
    guide.disabled = travel.disabled = !available.length || unavailable
    pause.disabled = terminal || riding || checkpointBlocked
    reel.disabled = !latched || unavailable
    release.disabled = terminal || unavailable
    setText(release, latched ? 'Let go' : landing?.bank === vergeMooring.id ? 'Return' : 'Surface')
    const atWinch = state.phase === 'steering' && state.length < 1 && !pointer && !arrows.size && !guiding
    if (practice) {
      parts.disabled = !terminal && !atWinch || paused
      fit.disabled = parts.disabled
      setText(fitHint, parts.disabled ? 'Surface to change parts.' : 'Fitted parts take effect when you start the next dive.')
    }
    restart.hidden = !terminal || !practice
    setText(reel, toggle.checked ? (held ? 'Stop reeling' : 'Start reeling') : 'Hold to reel')
    setText(pause, paused ? 'Resume' : 'Pause')
    setText(phase, riding ? 'Bell descending' : paused ? 'Paused' : phases[state.phase])
    const depth = riding ? bellPosition(performance.now()).y : state.hook.y
    setText(readings.depth, metres(Math.max(0, depth - verge.origin.y)))
    setText(readings.left, metres(Math.max(0, state.reach - state.length)))
    setText(readings.home, riding ? 'Town → Fork Landing' : wayHome(state))
    setText(readings.integrity, Math.ceil(state.integrity) + '%')
    setText(readings.tension, Math.round(state.capture?.tension ?? 0) + '%')
    setText(readings.resistance, state.capture ? Math.ceil(100 * state.capture.resistance / state.capture.maxResistance) + '%' : '—')
    element('light').hidden = !light || riding
    const lamp = button('lantern')
    lamp.disabled = unavailable || terminal || !light?.fuel
    if (light) {
      const mode = !light.fuel ? 'Glow' : light.dimmed ? 'Dim' : 'Bright'
      const fuel = Math.ceil(light.fuel)
      setText(element('fuel'), mode + ' · ' + fuel + '%')
      const meter = element<HTMLMeterElement>('fuel-meter')
      if (meter.value !== fuel) meter.value = fuel
      setText(lamp, !light.fuel ? 'Lantern empty' : light.dimmed ? 'Brighten lantern' : 'Dim lantern')
    }
    const warnings: string[] = []
    if (light && !terminal && !riding) {
      if (light.biteWarning) warnings.push('Bite incoming on the empty chain! Steer back up the throat to clear the line.')
      if (light.reachLimited || state.length >= state.reach - 0.05) warnings.push('Chain at full reach. Steer toward your anchor.')
      else if (state.length >= state.reach * .9) warnings.push('Nearly out of chain. Turn back or take a shorter route.')
      if (!light.fuel) warnings.push('Fuel empty. The hook’s glow still lets you steer and haul.')
      else if (light.fuel <= 20) {
        if (!light.dimmed) warnings.push('Fuel low. Dim the lantern to conserve it.')
        else warnings.push(light.serviceUsed ? 'Fuel low. The hook will keep its glow.' : 'Fuel low. Seek service at Fork Landing.')
      }
    }
    setText(element('warning'), warnings.join(' '))
    const messages: Record<DiveSnapshot['phase'], string> = {
      steering: guiding ? 'Guiding hook. Drag or use ' + controls.steer + ' to take over.' : 'Drag to steer or use ' + controls.steer + '. Touch a creature to latch.',
      latched: 'Lift, then hold again to reel. Let up to ease tension.',
      reeling: 'Pulling home. Slide sideways or use ' + controls.swing + ' to swing.',
      aborted: state.contact ? 'Catch released. The dive has ended.' :
        landing?.bank === vergeMooring.id ? 'Returned to Fork Landing.' : 'Returned to the surface.', escaped: 'The catch slipped away.',
      deflected: 'The hook glanced off armor.', broken: state.contact ? 'Chain integrity depleted.' : 'The Chain-Eater bit through your empty line.',
      hauled: landing?.bank === vergeMooring.id ? 'Catch hauled to Fork Landing.' : 'Catch hauled to the surface.'
    }
    if (practice && terminal) messages[state.phase] += ' Practice · ' + (state.tick / 30).toFixed(1) + ' s · ' + (100 - state.integrity).toFixed(1) + ' wear.'
    const capture = state.capture
    if (rescue?.carrying) messages.steering = 'Odda is aboard. Steer back to the winch or Fork Landing.'
    setText(hint, riding ? 'The chain will run from the Bell at Fork Landing.' : paused ? 'Dive paused.' : terminal ? messages[state.phase] :
      state.threat?.label ?? (rescue?.carrying ? messages.steering : capture?.snagged ? 'Load snagged. Slide sideways while pulling to swing clear.' :
      capture?.scraping ? 'Load scraping. Swing while pulling to ease strain.' :
      capture && state.length < .1 && capture.resistance > 0 ? 'Resistance remains. Keep pulling to secure the catch.' : (nessaTeaching ? nessaDiveCue(state) : undefined) ?? state.encounter?.cue ?? messages[state.phase]))
  }
  const step = 1000 / 30
  function frame(now: number) {
    if (rideStarted !== undefined) {
      if (motion.checked || now - rideStarted >= 1700) finishRide()
      else {
        const bell = bellPosition(now)
        renderer.draw(state, motion.checked, bell, chainPose)
        setText(readings.depth, metres(bell.y - verge.origin.y))
      }
    } else if (canPlay() && !paused && !ended(state)) {
      const startTick = state.tick
      const startMooring = state.mooring
      const hadService = state.lantern?.serviceUsed
      const oldChase = state.chaseItems
      const hadRescue = state.rescue?.arrived
      const hadPriedShell = state.priedShell
      const hadPassage = state.passage?.open
      const elapsed = Math.max(0, now - previous)
      if (!document.hidden && state.phase === 'steering' && Math.hypot(state.velocity.x, state.velocity.y) > 1) {
        scrollFrames.frames++
        scrollFrames.elapsedMs += elapsed
        scrollFrames.longestMs = Math.max(scrollFrames.longestMs, elapsed)
        if (elapsed > 34) scrollFrames.over34Ms++
      }
      accumulated += Math.min(elapsed, 250)
      while (accumulated + 1e-7 >= step && !ended(state)) {
        steerTick()
        assistTick()
        before = state
        state = run.advance(step)
        chain.advance(state, motion.checked)
        accumulated -= step
      }
      const pose = ended(state) ? state : interpolateDive(before, state, Math.max(0, accumulated / step))
      chainPose = chain.frame(pose.hook, ended(state) || before.phase !== state.phase ? 1 : Math.max(0, accumulated / step))
      renderer.draw(pose, motion.checked, undefined, chainPose)
      if (startTick !== state.tick) {
        updateReadings()
        survey?.showPassage(state)
        const terminal = ended(state)
        const bankChanged = state.mooring?.bank !== startMooring?.bank
        const serviced = Boolean(!hadService && state.lantern?.serviceUsed)
        if (survey && (terminal || bankChanged || serviced || oldChase?.grateOpen !== state.chaseItems?.grateOpen || oldChase?.eelSighted !== state.chaseItems?.eelSighted || state.rescue?.arrived !== hadRescue || state.priedShell !== hadPriedShell || state.passage?.open !== hadPassage || state.mooring?.open !== startMooring?.open)) {
          const docked = bankChanged && run.events().some(event => event.tick > startTick && event.type === 'mooring-docked')
          survey.checkpoint(state, terminal, docked, serviced, hint.textContent ?? phases[state.phase])
        }
      }
    } else accumulated = 0
    previous = now
    requestAnimationFrame(frame)
  }
  new ResizeObserver(() => update()).observe(stage)
  if (!practice) {
    let surveyId = ''
    survey = mountSurvey({
      selectedRig: () => ({ ...selected }),
      restoreRig(next) {
        Object.assign(selected, next)
        for (const slot of slots) {
          element<HTMLSelectElement>(slot).value = selected[slot]
          setText(element(slot + '-effect'), divePartEffects[selected[slot]])
        }
      },
      launch(profile, bellRide) {
        useInputSettings(profile.settings)
        syncControlHints()
        assistProfile = profile
        const saved = profile.survey!
        nessaTeaching = profile.tutorial !== 'dismissed' && !profile.rewards.some(r => r.item.provenance.species === 'wisp')
        seed = saved.seed
        rig = { ...saved.rig }
        const equipped = inventoryItems(profile).filter(item => profile.equipped[item.slot] === item.id)
        tuning = applyPassives(surveyRigTuning(rig, equipped, saved.modifier, saved.loadout), profile.passives)
        checkpoint = { capturedIds: caughtSpecimens(saved.captures).map(capture => capture.targetId), integrity: saved.integrity,
          ...(saved.rulesVersion === 2 && { encounters: true, layoutSeed: saved.seed, priedShell: profile.priedShell, oddaRescued: forgeOpen(profile), chaseItems: chaseLoadout(profile), ...(profile.fieldKit && {kit:fieldLoadout(profile)}) }),
          ...(profile.openPassage && { passageOpen: true }),
          lantern: saved.lantern ?? fullLantern(),
          mooring: { open: profile.openMoorings?.includes(vergeMooring.id) ?? false, start: checkpointBank(saved.origin) } }
        launch(surveyId !== saved.id, bellRide)
        surveyId = saved.id
      },
      stop() {
        rideStarted = undefined
        rideOverlay.hidden = button('skip-ride').hidden = true
        resetInputs()
        paused = true
      },
      setCheckpointBlocked(blocked) {
        if (checkpointBlocked === blocked) return
        checkpointBlocked = blocked
        if (!element('station').hidden) updateReadings()
      },
    }, () => explicitSeed ?? crypto.getRandomValues(new Uint32Array(1))[0])
    await survey.load()
  }
  update()
  requestAnimationFrame(frame)
}

void start().catch(error => {
  console.error(error)
  document.getElementById('survey-panel')!.hidden = true
  element('station').hidden = false
  setText(phase, 'Cavern unavailable')
  setText(hint, 'The cavern could not open. Reload to try again.')
  button('retry').hidden = false
})
