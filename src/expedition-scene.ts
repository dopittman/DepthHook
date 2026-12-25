import { createChainPresentation } from './underwater.js'
import { tileSegmentClear } from './cavern.js'
import { waterCurrent } from './hook-physics.js'
import { choosePhaserRenderer } from './phaser-backend.js'
import { fieldRegion, quarryIds, tools, toolPassages, type FieldTool } from './field-kit.js'
import { reduceMotion, gameKey } from './input-settings.js'
import type PhaserAPI from 'phaser'
import type { Point } from './domain.js'
import { regionForOrder, type CampaignRegion } from './campaign-content.js'
import { createExpeditionRun } from './hollow-encounter.js'
import { tracePath } from './phaser.js'
import { drawSteelChain, hookEye, type ChainPose } from './chain-art.js'

declare const Phaser: typeof PhaserAPI
type Run = ReturnType<typeof createExpeditionRun>
export type ExpeditionFrame = ReturnType<Run['snapshot']>
export type ExpeditionStepEvent = ReturnType<Run['events']>[number]
type Options = Parameters<typeof createExpeditionRun>[0]
type Action = Exclude<Parameters<Run['enqueue']>[0]['type'], 'steer'>
type Ink = PhaserAPI.GameObjects.Graphics

function paintCavern(scene: PhaserAPI.Scene, region: CampaignRegion, tool?: FieldTool) {
  const ink = scene.add.graphics(), size = region.tileSize
  const hollow = region.id === 'hollow', chapel = region.id === 'ossuary'
  const rock = hollow ? 0x262332 : chapel ? 0x37302c : 0x1a3039
  const ribColor = hollow ? 0x524457 : chapel ? 0x786854 : 0x3e6268
  ink.fillStyle(hollow ? 0x171824 : chapel ? 0x231e21 : 0x111d29).fillRect(0, 0, region.width, region.height)
  // The dim arches belong to the rear wall. Bright ribs mark the solid edge.
  for (let r = 0; r < region.rows.length; r++) for (let c = 0; c < region.rows[r].length; c++) {
    const x = c * size, y = r * size, grain = (c * 31 + r * 17) % 19
    if (region.rows[r][c] === '.') {
      if ((c + r) % 3 === 0) {
        ink.lineStyle(2, 0x746987, .17).beginPath().arc(x + 34, y + 36, 27, Math.PI * 1.07, Math.PI * 1.85).strokePath()
        ink.fillStyle(0x91b4ac, .42).fillCircle(x + grain, y + 7 + grain, 1.1)
      }
      continue
    }
    ink.fillStyle(rock).fillRect(x, y, size, size)
    ink.lineStyle(1, 0x44404b, .75).lineBetween(x + 2, y + grain, x + 18, y + grain + 9)
    for (const side of [-1, 1]) {
      if (region.rows[r][c + side] !== '.') continue
      const lip = x + (side > 0 ? size : 0)
      const rib = [{ x: lip - side * 12, y }, { x: lip, y: y + 4 }, { x: lip - side * 5, y: y + size * .66 }, { x: lip - side * 14, y: y + size }]
      tracePath(ink.fillStyle(ribColor), rib).closePath().fillPath()
      tracePath(ink.lineStyle(2, 0x9a8596, .86), rib.slice(1)).strokePath()
    }
    if (region.rows[r - 1]?.[c] === '.') ink.lineStyle(3, 0x807086).lineBetween(x, y + 1, x + 48, y + 1)
    if (region.rows[r + 1]?.[c] === '.') ink.lineStyle(2, 0x665976).lineBetween(x, y + 47, x + 48, y + 47)
  }
  const passage = toolPassages[region.id as keyof typeof toolPassages]
  if (passage) {
    const x = (passage.first - .38)*size, y = (passage.row + .5)*size, open = tool === passage.tool
    ink.lineStyle(2, open ? 0xa0e3c3 : 0xe3b16e).strokeCircle(x,y,8)
    if (!open) ink.lineBetween(x-5,y-5,x+5,y+5)
    scene.add.text(x,y+12,passage.name + ' · ' + (open ? 'open' : tools[passage.tool]), {fontFamily:'Georgia, serif',fontSize:'10px',color:'#dfd0ad'}).setOrigin(.5,0)
  }
  const { entry, mooring, pocket } = region
  for (const site of [entry, mooring]) {
    ink.fillStyle(0x70604d).fillRect(site.x - 23, site.y + 5, 46, 8)
    ink.lineStyle(2, 0xe2bd7b).lineBetween(site.x - 22, site.y + 4, site.x + 22, site.y + 4)
    ink.lineStyle(2, 0xc0a177).strokeCircle(site.x, site.y, 5)
  }
  for (const gate of region.sealedGates) {
    ink.lineStyle(3, 0xb79d7b).strokeRoundedRect(gate.x - 15, gate.y - 23, 30, 40, 12)
    ink.lineBetween(gate.x - 11, gate.y - 13, gate.x + 12, gate.y + 12).lineBetween(gate.x + 11, gate.y - 13, gate.x - 12, gate.y + 12)
    scene.add.text(gate.x, gate.y + 20, gate.name, { fontSize: '11px', color: '#cfbd9f' }).setOrigin(.5, 0)
  }
  for (let i = 0; hollow && i < 18; i++) {
    const angle = i * Math.PI / 9
    ink.lineStyle(2, 0x93dfc7, .8).beginPath().arc(pocket.x, pocket.y, pocket.radius, angle, angle + .16).strokePath()
  }
  const labels: [Point, string][] = [[entry, hollow ? 'Verge passage' : chapel ? 'Hollow stair' : 'Ossuary threshold'], [mooring, mooring.name]]
  if (hollow) labels.push([pocket, 'Nursery'])
  for (const [site, label] of labels) {
    scene.add.text(site.x, site.y + (site === pocket ? 46 : 16), label, { fontFamily: 'Georgia, serif', fontSize: '12px', color: '#d9d0b8' }).setOrigin(.5, 0)
  }
}

function jelly(ink: Ink, p: Point, radius: number, wave: number) {
  ink.fillStyle(0x96cdbd, .9).fillEllipse(p.x, p.y - 1, radius * 2, radius * 1.18)
  ink.fillStyle(0xd2f9dd).fillCircle(p.x - radius * .3, p.y - radius * .32, 1.7)
  for (let n = -1; n <= 1; n++) {
    const x = p.x + n * radius * .55
    ink.lineStyle(1.4, 0x94e8d1, .86).lineBetween(x, p.y + 2, x + wave, p.y + radius * 1.35)
  }
}
function paintCatch(ink: Ink, s: ExpeditionFrame, reduced: boolean, pose: ChainPose) {
  ink.clear()
  const wave = reduced ? 0 : Math.sin(s.tick / 13) * 2
  drawSteelChain(ink, pose.chain, s.tension)
  if (s.exit) {
    const {x,y,open} = s.exit
    ink.lineStyle(3,open ? 0xa9d6bb : 0xa78d7d).strokeRoundedRect(x-13,y-20,26,38,11)
    for (let i=0;i<3;i++) ink.lineBetween(x-8+i*2,y+8-i*5,x+9,y+8-i*5)
  }
  for (const target of s.targets) {
    const { x, y } = target
    if (s.quarry?.target === target.id && s.quarry.stage === 'sign') {
      for (let n = 0; n < 3; n++) {
        const u = x - 20 - n * 6, v = y + 10 + n * 3
        ink.lineStyle(1.5,0xc8b680,.85).lineBetween(u-3,v+2,u,v-3).lineBetween(u,v-3,u+1,v+1)
      }
    }
    if (s.quarry?.target === target.id && s.quarry.stage === 'sight' && s.quarry.observed) {
      ink.lineStyle(1.5,0xa7dfd5,.8).strokeEllipse(x+19+wave,y-17,30,11)
      ink.lineBetween(x+34+wave,y-17,x+42+wave,y-23)
    }
    if (s.quarry?.target === target.id && s.quarry.stage === 'hunt') {
      const index = quarryIds.indexOf(s.quarry.id), r = target.radius + 7
      const accent = [0xf4d69b,0x8be1d0,0xe9aacf,0xb4beff][index % 4]
      const spines = 1 + Math.floor(index / 4)
      ink.lineStyle(1.5,accent).strokeCircle(x,y,r)
      for (let n=0;n<spines;n++) {
        const angle = (n - (spines-1)/2) * .42 - Math.PI/2
        const px = x + Math.cos(angle)*r, py = y + Math.sin(angle)*r
        ink.fillStyle(accent).fillTriangle(px-4,py,px+4,py,px+Math.cos(angle)*8,py+Math.sin(angle)*8)
      }
    }
    if (target.id === 'bell-jellies' && s.contact === target.id) {
      jelly(ink, { x: x - 7, y }, 7, wave)
      jelly(ink, { x: x + 5, y: y + 4 }, 8, -wave)
    }
    if (target.id === 'salt-witness') {
      ink.fillStyle(0x9b8174).fillTriangle(x - 13, y + 17, x + 13, y + 17, x, y - 7)
      ink.fillStyle(0xe4d7b7).fillEllipse(x, y - 7, 14, 17)
      ink.lineStyle(2, 0x785655).lineBetween(x - 5, y - 7, x + 4, y - 5)
      ink.lineStyle(1, 0xc4d9d5).strokeCircle(x, y - 6, 15 + wave)
    } else if (target.id === 'ossuary-saint') {
      ink.fillStyle(0x51404b).fillEllipse(x, y, 70, 55)
      for (let plate = -2; plate <= 2; plate++) {
        const offset = plate * 12
        ink.fillStyle(plate % 2 ? 0xb3a289 : 0xd5c4a2).fillEllipse(x + offset, y - 7 + Math.abs(plate) * 3, 18, 35)
      }
      ink.lineStyle(3, 0xd3b671).beginPath().arc(x, y - 15, 24, Math.PI, Math.PI * 2).strokePath()
      ink.fillStyle(s.armor?.open ? 0x88efe2 : 0x87675d).fillEllipse(x, y + 17, s.armor?.open ? 28 : 16, s.armor?.open ? 10 : 5)
    } else if (target.id === 'hollow-leviathan') {
      const phase = s.bossPhase ?? 1
      for (let rib = 6; rib >= 0; rib--) {
        const cx = x + rib * 9, cy = y + Math.sin(rib * .75) * (6 + wave) + rib * 2
        ink.fillStyle(0x254f5c).fillEllipse(cx, cy, 35 - rib * 3, 42 - rib * 4)
        ink.lineStyle(1.5, 0x9bc8c7).beginPath().arc(cx, cy, 15 - rib * 1.4, Math.PI * .65, Math.PI * 1.5).strokePath()
      }
      for (let eye = 0; eye < phase; eye++) ink.fillStyle(s.cue.startsWith('Lunge!') ? 0xff9868 : 0xe1eeca).fillCircle(x - 8 + eye * 7, y - 6, 2.6)
    } else if (target.id === 'reliquary' || target.id === 'cursed-reliquary') {
      ink.fillStyle(target.id === 'cursed-reliquary' ? 0x865965 : 0x397370).fillRoundedRect(x - 13, y - 10, 26, 22, 3)
      ink.lineStyle(2, 0xf0c885).strokeRoundedRect(x - 13, y - 10, 26, 22, 3)
      ink.lineStyle(2, 0xe0b275).lineBetween(x - 11, y - 8, x + 11, y + 10).lineBetween(x - 11, y + 10, x + 11, y - 8)
      ink.fillStyle(0xdcecae).fillCircle(x, y, 3)
    } else if (target.id === 'mawspawn') {
      ink.fillStyle(0x6c547f).fillEllipse(x, y, 74, 53)
      ink.lineStyle(2.5, 0xc7acde).strokeEllipse(x, y, 72, 51)
      for (const side of [-1, 1]) {
        ink.fillStyle(0xa88eae).fillTriangle(x + side * 14, y + 7, x + side * 33, y + 8, x + side * (39 + wave), y + 29)
        ink.lineStyle(2, 0x9a82bb).lineBetween(x + side * 24, y - 18, x + side * 47, y - 29 + wave)
      }
      ink.fillStyle(0x261c3a).fillEllipse(x, y + 4, 28, 22)
      const warning = s.cue.startsWith('Lunge!'), stunned = s.cue.startsWith('Mantle exposed')
      ink.fillStyle(stunned ? 0xb3f6e0 : warning ? 0xff825b : 0xf4c79e).fillEllipse(x, y - 12, stunned ? 30 : 14, stunned ? 12 : 7)
      if (warning) ink.lineStyle(2, 0xfdb38f).strokeTriangle(x, y - 39, x - 6, y - 29, x + 6, y - 29)
    }
  }
  for (const p of s.school) jelly(ink, p, 8, wave)
  for (const p of s.adds) jelly(ink, p, 5.5, -wave)
}

export function mountExpeditionScene(host: HTMLElement, options: Options,
    onStep: (state: ExpeditionFrame, events: ExpeditionStepEvent[]) => void, onPause: (paused: boolean) => void, onChart: () => void) {
  const region = fieldRegion(regionForOrder(options.order, options.seed),options.kit?.tool)
  const run = createExpeditionRun(options), step = 1000 / 30
  let state = run.snapshot(), eventCount = 0, accumulator = 0, blocked = false, paused = false, disposed = false
  let lastState = state
  const chain = createChainPresentation()
  function advanceChain() {
    return chain.advance({ tick: state.tick, route: state.route, reducedMotion: reduceMotion(),
      pulling: state.phase === 'reeling', tension: state.tension,
      current: (p,t) => waterCurrent(p,t,options.seed),
      clear: (a,b) => tileSegmentClear(region.rows,region.tileSize,a,b,2.6) })
  }
  advanceChain()
  let axis = { x: 0, y: 0 }, pointer: { id: number, x: number, y: number } | undefined, spaceHeld = false
  const keys = new Set<string>(), subscriptions = new AbortController()
  const opts = { signal: subscriptions.signal }
  let cameraX = 0, cameraY = 0, zoom = 1
  function screenPoint(p: Point) {
    const rect = host.getBoundingClientRect()
    return { x: rect.left + (p.x - cameraX) * zoom, y: rect.top + (p.y - cameraY) * zoom }
  }
  function worldPoint(client: Point) {
    const rect = host.getBoundingClientRect()
    return { x: cameraX + (client.x - rect.left) / zoom, y: cameraY + (client.y - rect.top) / zoom }
  }
  function canAct() { return !disposed && !blocked && !paused && !['hauled', 'broken', 'aborted', 'crossed'].includes(state.phase) }
  function command(type: Action) { if (canAct()) run.enqueue({ type, tick: state.tick + 1 }) }
  function applySteer() {
    let x = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), y = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
    if (pointer) {
      const aim = worldPoint(pointer)
      x = aim.x - state.hook.x
      y = aim.y - state.hook.y
      const distance = Math.max(18, Math.hypot(x, y))
      x /= distance
      y /= distance
    }
    const d = Math.max(1, Math.hypot(x, y))
    x = Math.round(1000 * x / d) / 1000
    y = Math.round(1000 * y / d) / 1000
    if (x === axis.x && y === axis.y) return
    axis = { x, y }
    run.enqueue({ type: 'steer', tick: state.tick + 1, ...axis })
  }
  function releaseSpace() {
    if (spaceHeld && !disposed && !['hauled','broken','aborted','crossed'].includes(state.phase)) run.enqueue({ tick: state.tick + 1, type: 'reel-stop' })
    spaceHeld = false
  }
  function clearInputs() {
    keys.clear()
    if (pointer && host.hasPointerCapture(pointer.id)) host.releasePointerCapture(pointer.id)
    pointer = undefined
    releaseSpace()
  }
  function setPaused(next: boolean) {
    if (disposed || next === paused) return
    clearInputs()
    accumulator = 0
    paused = next
    onPause(paused)
  }
  host.addEventListener('pointerdown', e => {
    if (!canAct() || !e.isPrimary || e.button !== 0) return
    host.focus({ preventScroll: true })
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY }
    host.setPointerCapture(e.pointerId)
    e.preventDefault()
  }, opts)
  host.addEventListener('pointermove', e => {
    if (pointer?.id === e.pointerId) { pointer.x = e.clientX; pointer.y = e.clientY }
  }, opts)
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    host.addEventListener(event, e => { if (pointer?.id === (e as PointerEvent).pointerId) pointer = undefined }, opts)
  }
  host.addEventListener('keydown', e => {
    const code = gameKey(e.code)
    if (code === 'Escape') { e.preventDefault(); if (!e.repeat) setPaused(!paused); return }
    if (code === 'KeyM' && !e.repeat) { e.preventDefault(); onChart(); return }
    if (!canAct()) return
    if (code.startsWith('Arrow')) { e.preventDefault(); keys.add(code) }
    if ((code === 'Digit1' || code === 'Numpad1') && !e.repeat) { e.preventDefault(); command('utility') }
    if ((code === 'Digit2' || code === 'Numpad2') && !e.repeat && state.second?.eligible) { e.preventDefault(); command('utility-two') }
    if (code === 'Space') {
      e.preventDefault()
      if (!e.repeat && state.phase === 'latched') { command('reel-start'); spaceHeld = true }
    }
  }, opts)
  host.addEventListener('keyup', e => {
    const code = gameKey(e.code)
    keys.delete(code)
    if (code === 'Space') releaseSpace()
  }, opts)
  host.addEventListener('blur', clearInputs, opts)
  window.addEventListener('blur', () => setPaused(true), opts)
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true) }, opts)

  class HollowScene extends Phaser.Scene {
    private marks?: Ink
    private nameplate?: PhaserAPI.GameObjects.Text
    private hook?: PhaserAPI.GameObjects.Image
    preload() { this.load.image('hollow-hook', './brass-hook.webp') }
    create() {
      paintCavern(this, region, options.kit?.tool)
      this.marks = this.add.graphics()
      this.nameplate = this.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'12px',color:'#f2e7c9',backgroundColor:'#211f27',padding:{x:3,y:1}}).setOrigin(.5,1).setVisible(false)
      this.hook = this.add.image(0, 0, 'hollow-hook').setOrigin(hookEye.x, hookEye.y).setDisplaySize(17, 23)
      this.cameras.main.setOrigin(0, 0)
    }
    update(_now: number, elapsed: number) {
      if (disposed || !this.marks || !this.hook) return
      if (!blocked && !paused && !document.hidden && !['hauled', 'broken', 'aborted', 'crossed'].includes(state.phase)) accumulator += Math.min(elapsed, 250)
      while (accumulator + 1e-7 >= step && !blocked && !paused && !disposed) {
        applySteer()
        lastState = state
        state = run.advance(step)
        advanceChain()
        accumulator -= step
        const events = run.events()
        const next = events.slice(eventCount)
        eventCount = events.length
        onStep(state, next)
        if (['hauled','broken','aborted','crossed'].includes(state.phase)) { accumulator = 0; break }
      }
      if (disposed) return
      const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight)
      if (this.scale.width !== w || this.scale.height !== h) this.scale.resize(w, h)
      zoom = Math.max(.75, Math.min(1.65, w / 440))
      cameraX = Math.max(0, Math.min(region.width - w / zoom, state.hook.x - w / zoom / 2))
      cameraY = Math.max(0, Math.min(region.height - h / zoom, state.hook.y - h / zoom * .44))
      this.cameras.main.setScroll(cameraX, cameraY).setZoom(zoom)
      const blend = !blocked && !paused && lastState.phase === state.phase && state.tick === lastState.tick+1 &&
        state.route.length === lastState.route.length && state.route.slice(0,-1).every((p,i) =>
          p.x === lastState.route[i].x && p.y === lastState.route[i].y) ? Math.max(0,accumulator/step) : 1
      const interpolatedEye = {x:lastState.hook.x+(state.hook.x-lastState.hook.x)*blend,
        y:lastState.hook.y+(state.hook.y-lastState.hook.y)*blend}
      const chainPose = chain.frame(interpolatedEye,blend)
      paintCatch(this.marks, state, reduceMotion(), chainPose)
      const named = state.quarry
      const marked = named && (named.stage === 'hunt' || (named.stage === 'sight' && named.observed)) ?
        state.targets.find(t=>t.id === named.target) : undefined
      this.nameplate?.setVisible(Boolean(marked))
      if (named && marked) this.nameplate?.setText(named.name).setPosition(marked.x,marked.y-marked.radius-17)
      const eye = chainPose.chain.at(-1) ?? state.hook
      this.hook.setPosition(eye.x, eye.y).setRotation(chainPose.angle)
    }
  }
  const game = new Phaser.Game({ parent: host, type: choosePhaserRenderer(Phaser), width: host.clientWidth || 360, height: host.clientHeight || 400,
    scene: HollowScene, backgroundColor: '#171824', banner: false, input: { keyboard: false, mouse: false, touch: false, gamepad: false }, audio: { noAudio: true } })
  return {
    command, worldToScreen: screenPoint, snapshot: () => run.snapshot(),
    trace: () => ({ version: 1, options: structuredClone(options), commands: run.commands(), events: run.events(), snapshot: run.snapshot(), endTick: state.tick }),
    setBlocked(next: boolean) {
      if (next === blocked) return
      // A disk checkpoint briefly suspends stepping. Keep tracking the player's
      // held arrows or finger so crossing a new landing doesn't cancel steering.
      blocked = next
      accumulator = 0
    },
    pause() { setPaused(!paused) },
    dispose() { disposed = true; subscriptions.abort(); run.dispose(); game.destroy(true) }
  }
}
