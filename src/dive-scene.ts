import { clearSegment, guidePath, verge, vergeMooring } from './cavern.js'
import { createDiveRun, type DiveSnapshot, type DiveCheckpoint } from './dive.js'
import type { Point } from './domain.js'
import { diveRigTuning, divePartEffects, surveyRigTuning } from './dive-rig.js'
import { checkpointBank, mountSurvey } from './survey-panel.js'
import { hunts, starterRig, practiceParts, type Slot } from './practice.js'
import { makeChart, mountDive, interpolateDive } from './dive-renderer.js'

const element = <T extends HTMLElement>(id: string) => document.getElementById('dive-' + id) as T
const stage = element('stage'), hint = element('hint'), phase = element('phase')
const button = (id: string) => element<HTMLButtonElement>(id)
const reel = button('reel'), pause = button('pause'), release = button('release'), restart = button('new')
const travel = button('travel'), guide = element<HTMLSelectElement>('guide')
const motion = element<HTMLInputElement>('motion'), toggle = element<HTMLInputElement>('toggle')
const chartPanel = element<HTMLDetailsElement>('chart')
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)')
motion.checked = motionQuery.matches
motionQuery.addEventListener('change', () => { motion.checked = motionQuery.matches })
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
const guidance = (from: Point, to: Point) => {
  const path = guidePath(from, to)
  // Steer toward the furthest currently unobstructed waypoint; the physics still owns every step.
  return path.reverse().find(point => clearSegment(from, point, 7)) ?? path.at(-1)
}

async function start() {
  const renderer = await mountDive(stage)
  const chart = makeChart(element<HTMLCanvasElement>('map'))
  const options = new URLSearchParams(location.search)
  const practice = options.get('mode') === 'practice'
  const requested = options.has('seed') ? Number(options.get('seed')) : NaN
  const explicitSeed = Number.isInteger(requested) && requested >= 0 && requested <= 0xffffffff ? requested : undefined
  let seed = explicitSeed ?? 42
  let checkpoint: DiveCheckpoint | undefined
  let survey: ReturnType<typeof mountSurvey> | undefined
  let rideStarted: number | undefined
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
  let paused = false, guiding = '', lastSteer = { x: 0, y: 0 }, lastSwing = 0
  let held = false, pressedSpace = false
  let pointer: { id: number, owner: HTMLElement, role: 'steer' | 'reel', point: Point, startX: number } | null = null
  const arrows = new Set<string>()
  const arrowsDown = () => ({ x: Number(arrows.has('ArrowRight')) - Number(arrows.has('ArrowLeft')),
    y: Number(arrows.has('ArrowDown')) - Number(arrows.has('ArrowUp')) })
  const command = (type: 'reel-start' | 'reel-stop' | 'abort' | 'dock') => run.enqueue({ tick: state.tick + 1, type })

  function steer(x: number, y: number) {
    const round = (n: number) => Math.round(n * 1000) / 1000
    const magnitude = Math.max(1, Math.hypot(x, y))
    const next = { x: round(x / magnitude), y: round(y / magnitude) }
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
    if (!canPlay() || paused || !catchActive(state) || arrows.size && !held || pointer?.role === 'steer') return
    if (held && toggle.checked) stopPull()
    else if (!held) {
      command('reel-start')
      held = true
    }
  }
  function resetInputs() {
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
  motion.onchange = () => update()
  motionQuery.addEventListener('change', () => update())
  reel.onclick = event => {
    // Assistive technology may activate a button without sending pointer or key events.
    if (event.detail === 0 && !pressedSpace && catchActive(state)) {
      if (held) stopPull()
      else pressPull()
    }
  }
  window.addEventListener('keydown', event => {
    if (!canPlay() || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return
    const target = event.target as HTMLElement
    if (event.code === 'Escape' && !event.repeat) { event.preventDefault(); togglePause(); return }
    if (target.matches('input,select,textarea') || target.isContentEditable) return
    if (event.code === 'KeyM' && !event.repeat) { chartPanel.open = !chartPanel.open; return }
    if (paused || ended(state)) return
    if (event.code.startsWith('Arrow')) {
      event.preventDefault()
      guiding = ''
      arrows.add(event.code)
      if (held) swing(arrowsDown().x)
    }
    if ((event.code === 'Space' || (event.code === 'Enter' && target === reel)) &&
        (target === reel || !target.closest('button,summary,a'))) {
      event.preventDefault()
      if (!event.repeat && !pressedSpace) {
        pressedSpace = true
        pressPull()
      }
    }
  })
  window.addEventListener('keyup', event => {
    if (arrows.delete(event.code) && held) swing(arrowsDown().x)
    if ((event.code === 'Space' || event.code === 'Enter') && pressedSpace) {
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
    stage.focus({ preventScroll: true })
    update()
  }
  pause.onclick = togglePause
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
    run.dispose()
    run = createDiveRun(seed, [], tuning, 2, checkpoint)
    state = run.snapshot()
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
    tuning = diveRigTuning(rig)
    launch(true)
  }
  restart.onclick = startNext
  fit.onclick = startNext
  function trace() {
    return { version: 2, region: 'fractured-verge', ticksPerSecond: 30, seed, rig: { ...rig }, tuning: { ...tuning },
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
  Object.assign(window, { gravehookDive: { snapshot: () => run.snapshot(), trace, worldToScreen: renderer.worldToScreen } })
  button('trace').disabled = false

  function steerTick() {
    if (state.phase !== 'steering') return
    let aim: Point | undefined
    if (pointer?.role === 'steer') aim = renderer.screenToWorld(pointer.point)
    else if (guiding) {
      const target = state.targets.find(t => t.id === guiding)
      if (target) aim = guidance(state.hook, target)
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
    renderer.draw(state, motion.checked, rideStarted === undefined ? undefined : bellPosition(performance.now()))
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
    if (landing) {
      const west = state.targets.some(t => t.species === 'wisp') ? 'West leads to the sheltered Drift Wisp.' : 'Follow the western shaft down to the Gutfin pool.'
      const east = state.targets.some(t => t.species === 'shardback') ? 'The eastern shaft holds the armored Shardback.' : 'The eastern shaft descends toward the Chain-Eater.'
      setText(element('mooring'), landing.bank === vergeMooring.id ? 'Chain anchored at Fork Landing. ' + west + ' ' + east :
        landing.nearby ? 'Fork Landing · Dock here to move your chain anchor and bank future hauls.' :
        'Fork Landing · Descend from town to the first fork, then steer right to the landing.')
    }
    const latched = catchActive(state), terminal = ended(state)
    if (state.phase !== 'steering') guiding = ''
    const available = state.phase === 'steering' ? state.targets.filter(t => renderer.visible(t)) : []
    const ids = available.map(t => t.id).join('/')
    if (ids !== lastOptions || guide.options[0]?.text === 'Scanning…') {
      const previous = guide.value
      const options = available.map(t => new Option(hunts[t.species].label, t.id))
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
    const messages: Record<DiveSnapshot['phase'], string> = {
      steering: guiding ? 'Guiding hook. Drag or use arrows to take over.' : 'Drag to steer, or use the arrow keys. Touch a creature to latch.',
      latched: 'Lift, then hold again to reel. Let up to ease tension.',
      reeling: 'Pulling home. Slide sideways or use ← and → to swing.',
      aborted: state.contact ? 'Catch released. The dive has ended.' :
        landing?.bank === vergeMooring.id ? 'Returned to Fork Landing.' : 'Returned to the surface.', escaped: 'The catch slipped away.',
      deflected: 'The hook glanced off armor.', broken: 'Chain integrity depleted.',
      hauled: landing?.bank === vergeMooring.id ? 'Catch hauled to Fork Landing.' : 'Catch hauled to the surface.'
    }
    const capture = state.capture
    setText(hint, riding ? 'The chain will run from the Bell at Fork Landing.' : paused ? 'Dive paused.' : terminal ? messages[state.phase] :
      state.threat?.label ?? (capture?.snagged ? 'Load snagged. Slide sideways while pulling to swing clear.' :
      capture?.scraping ? 'Load scraping. Swing while pulling to ease strain.' :
      capture && state.length < .1 && capture.resistance > 0 ? 'Resistance remains. Keep pulling to secure the catch.' : messages[state.phase]))
  }
  const step = 1000 / 30
  function frame(now: number) {
    if (rideStarted !== undefined) {
      if (motion.checked || now - rideStarted >= 1700) finishRide()
      else {
        const bell = bellPosition(now)
        renderer.draw(state, motion.checked, bell)
        setText(readings.depth, metres(bell.y - verge.origin.y))
      }
    } else if (canPlay() && !paused && !ended(state)) {
      const startTick = state.tick
      const startMooring = state.mooring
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
        before = state
        state = run.advance(step)
        accumulated -= step
      }
      const pose = ended(state) ? state : interpolateDive(before, state, Math.max(0, accumulated / step))
      renderer.draw(pose, motion.checked)
      if (startTick !== state.tick) {
        updateReadings()
        const terminal = ended(state)
        const bankChanged = state.mooring?.bank !== startMooring?.bank
        if (survey && (terminal || bankChanged || state.mooring?.open !== startMooring?.open)) {
          const docked = bankChanged && run.events().some(event => event.tick > startTick && event.type === 'mooring-docked')
          survey.checkpoint(state, terminal, docked, hint.textContent ?? phases[state.phase])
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
        const saved = profile.survey!
        seed = saved.seed
        rig = { ...saved.rig }
        const equipped = profile.rewards.map(r => r.item).filter(item => profile.equipped[item.slot] === item.id)
        tuning = surveyRigTuning(rig, equipped, saved.modifier)
        checkpoint = { capturedIds: saved.captures.map(capture => capture.targetId), integrity: saved.integrity,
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
