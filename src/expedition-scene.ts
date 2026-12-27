import { createCinematicRenderer, type CinematicActor, type CinematicFrame } from './cinematic-renderer.js'
import { cavernSurface, ledgeMaterials } from './cavern-surface.js'
import { createChainPresentation } from './underwater.js'
import { tileSegmentClear } from './cavern.js'
import { waterCurrent } from './hook-physics.js'
import { choosePhaserRenderer } from './phaser-backend.js'
import { fieldRegion, quarryIds, tools, toolPassages, type FieldTool } from './field-kit.js'
import { reduceMotion, gameKey } from './input-settings.js'
import type PhaserAPI from 'phaser'
import type { Point } from './domain.js'
import { allOrders, regionForOrder, type CampaignRegion } from './campaign-content.js'
import { createExpeditionRun, currentExpeditionVersion } from './hollow-encounter.js'
import { tracePath } from './phaser.js'
import { createCreatureSprites, regionalModels, sheetKey, swimFrameSize } from './creature-sprites.js'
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
  const surface=cavernSurface(scene,'regional-stone',region.rows,size,hollow ? 'hollow' : chapel ? 'ossuary' : 'veil')
  const passage = toolPassages[region.id as keyof typeof toolPassages]
  if (passage) {
    const x = (passage.first - .38)*size, y = (passage.row + .5)*size, open = tool === passage.tool
    ink.lineStyle(2, open ? 0xa0e3c3 : 0xe3b16e).strokeCircle(x,y,8)
    if (!open) ink.lineBetween(x-5,y-5,x+5,y+5)
    scene.add.text(x,y+12,passage.name + ' · ' + (open ? 'open' : tools[passage.tool]), {fontFamily:'Georgia, serif',fontSize:'10px',color:'#dfd0ad'}).setOrigin(.5,0)
  }
  const { entry, mooring, pocket } = region
  const landings=[entry,mooring].map(site=>{
    const image=scene.add.image(site.x,site.y+4,'prop-landing')
    return image.setDisplaySize(58,58*image.height/image.width)
  })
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
  return {landings,surface}
}

const quarryTint = {
  'glass-chorister':0xc1fff0, 'needle-bell':0x92ffa4, 'widow-mantle':0xd1abda, 'cold-cantor':0xaee2ff,
  'chalk-pilgrim':0xffedcf, 'brass-widow':0xf9c67b, 'blind-sacristan':0xd4ccff, 'ink-witness':0xada0e6,
  'keel-shadow':0x9cb9d7, 'vesper-eater':0xf5c6ee, dawnless:0xb8b4d9
} as const
type Shoal = ReturnType<typeof createCreatureSprites>
function paintSwimmers(shoal:Shoal, s:ExpeditionFrame, previous:ExpeditionFrame, blend:number, reduced:boolean) {
  shoal.begin()
  const pose = <T extends Point>(p:T, old:Point|undefined) => blend>=1 || !old ? p :
    {...p,x:old.x+(p.x-old.x)*blend,y:old.y+(p.y-old.y)*blend}
  for (const target of s.targets) {
    if (target.id==='reliquary' || target.id==='cursed-reliquary') continue
    const point = pose(target,previous.targets.find(t=>t.id===target.id))
    const tint = s.quarry?.stage==='hunt' && s.quarry.target===target.id ? quarryTint[s.quarry.id] : 0xffffff
    if (target.id === 'bell-jellies') {
      if (s.contact === target.id) {
        for (const [i,x,y] of [[0,-6,0],[1,5,4],[2,2,-5]]) {
          shoal.show('school-'+i,'bell-jellies',{...point,x:point.x+x,y:point.y+y},18,s.tick,reduced,tint)
        }
      } else s.school.forEach((j,i)=>shoal.show('school-'+i,'bell-jellies',pose(j,previous.school[i]),23,s.tick,reduced,tint))
    } else {
      shoal.show(target.id,target.id,point,target.radius*2.85,s.tick,reduced,tint)
    }
  }
  const shade = s.contact === 'hollow-leviathan' ? 0xcfd9ff : s.contact === 'ossuary-saint' ? 0xf1d4ad : 0xffffff
  s.adds.forEach((p,i)=>shoal.show('brood-'+i,'brood',pose(p,previous.adds[i]),18,s.tick,reduced,shade))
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
    if (target.id === 'ossuary-saint' && s.armor) {
      ink.lineStyle(2, s.armor.open ? 0x98ffe6 : 0x946f66).beginPath()
        .arc(x,y,target.radius*.85,.32*Math.PI,.68*Math.PI).strokePath()
    }
    if (target.id === 'hollow-leviathan' && (s.bossPhase ?? 1)>1) {
      for (let i=0;i<(s.bossPhase ?? 1);i++) ink.fillStyle(0xf1e7ad).fillCircle(x-4+i*4,y-target.radius-4,1.5)
    }
    if (target.id === 'mawspawn' || target.id === 'hollow-leviathan') {
      if (s.cue.startsWith('Lunge!')) ink.lineStyle(2,0xfdb38f)
        .strokeTriangle(x,y-target.radius-10,x-6,y-target.radius,x+6,y-target.radius)
      if (s.cue.startsWith('Mantle exposed')) ink.lineStyle(2,0x9af2df).strokeEllipse(x,y,target.radius*1.75,target.radius*1.4)
    }
  }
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
    private shoal?: Shoal
    private cavern!:ReturnType<typeof paintCavern>
    private cargo?: PhaserAPI.GameObjects.Image
    private lightingFrame?: CinematicFrame
    preload() {
      this.load.image('cinematic-backdrop','./'+region.id+'-backdrop.webp')
      for(const key of ['shale-albedo','prop-landing','prop-reliquary',...ledgeMaterials])this.load.image(key,'./'+key+'.webp')
      this.load.image('hollow-hook','./brass-hook.webp')
      const eligible: readonly string[] = allOrders[options.order].targets
      const sheets = regionalModels.filter(id => eligible.includes(id) ||
        (id==='brood' && eligible.some(t=>['mawspawn','hollow-leviathan','ossuary-saint'].includes(t))))
      for (const model of sheets) this.load.spritesheet(sheetKey(model),'./'+sheetKey(model)+'.webp',
        {frameWidth:swimFrameSize,frameHeight:swimFrameSize})
    }
    create() {
      this.cavern=paintCavern(this, region, options.kit?.tool)
      this.cargo=this.add.image(0,0,'prop-reliquary').setVisible(false).setDepth(1)
      this.cargo.setDisplaySize(43,43*this.cargo.height/this.cargo.width)
      const lighting=createCinematicRenderer(this.game.canvas)
      const afterRender=()=>{if(this.lightingFrame)lighting.render(this.lightingFrame)}
      this.game.events.on('postrender',afterRender)
      const releaseLighting=()=>{
        this.events.off('shutdown',releaseLighting)
        this.events.off('destroy',releaseLighting)
        this.game.events.off('postrender',afterRender)
        lighting.dispose()
      }
      this.events.once('shutdown',releaseLighting)
      this.events.once('destroy',releaseLighting)
      this.shoal = createCreatureSprites(this,1)
      this.marks = this.add.graphics().setDepth(2)
      this.nameplate = this.add.text(0,0,'',{fontFamily:'Georgia, serif',fontSize:'12px',color:'#f2e7c9',backgroundColor:'#211f27',padding:{x:3,y:1}}).setOrigin(.5,1).setVisible(false).setDepth(3)
      this.hook = this.add.image(0, 0, 'hollow-hook').setOrigin(hookEye.x, hookEye.y).setDisplaySize(17, 23).setDepth(4)
      this.cameras.main.setOrigin(0, 0)
    }
    update(_now: number, elapsed: number) {
      if (disposed || !this.marks || !this.hook || !this.shoal) return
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
      const density=Math.min(2,window.devicePixelRatio)
      const width=Math.round(w*density),height=Math.round(h*density)
      if (this.scale.width !== width || this.scale.height !== height) {
        this.scale.resize(width,height)
        this.game.canvas.style.width='100%'
        this.game.canvas.style.height='100%'
      }
      zoom = Math.max(.75, Math.min(1.65, w / 440))
      cameraX = Math.max(0, Math.min(region.width - w / zoom, state.hook.x - w / zoom / 2))
      cameraY = Math.max(0, Math.min(region.height - h / zoom, state.hook.y - h / zoom * .44))
      this.cavern.surface.track(reduceMotion())
      this.cameras.main.setScroll(cameraX, cameraY).setZoom(zoom*density)
      const blend = !blocked && !paused && lastState.phase === state.phase && state.tick === lastState.tick+1 &&
        state.route.length === lastState.route.length && state.route.slice(0,-1).every((p,i) =>
          p.x === lastState.route[i].x && p.y === lastState.route[i].y) ? Math.max(0,accumulator/step) : 1
      const interpolatedEye = {x:lastState.hook.x+(state.hook.x-lastState.hook.x)*blend,
        y:lastState.hook.y+(state.hook.y-lastState.hook.y)*blend}
      const chainPose = chain.frame(interpolatedEye,blend)
      paintSwimmers(this.shoal,state,lastState,blend,reduceMotion())
      paintCatch(this.marks, state, reduceMotion(), chainPose)
      const named = state.quarry
      const marked = named && (named.stage === 'hunt' || (named.stage === 'sight' && named.observed)) ?
        state.targets.find(t=>t.id === named.target) : undefined
      this.nameplate?.setVisible(Boolean(marked))
      if (named && marked) this.nameplate?.setText(named.name).setPosition(marked.x,marked.y-marked.radius-17)
      const eye = chainPose.chain.at(-1) ?? state.hook
      this.hook.setPosition(eye.x, eye.y).setRotation(chainPose.angle)
      const target=state.targets.find(t=>t.id==='reliquary'||t.id==='cursed-reliquary')
      this.cargo?.setVisible(Boolean(target))
      if(target)this.cargo?.setPosition(target.x,target.y).setTint(target.id==='cursed-reliquary'?0xf4aac1:0xffffff)
      const actors:CinematicActor[]=[...this.cavern.surface.growth,...this.shoal.lightingActors()]
      for(const [index,image] of [...this.cavern.landings,this.cargo,this.hook].entries()){
        if(!image?.visible)continue
        actors.push({id:'regional-prop-'+index,material:image===this.hook?'hook':image.texture.key,
          x:image.x,y:image.y,radius:image.displayWidth/2,width:image.displayWidth,height:image.displayHeight,
          pivotX:image.originX,pivotY:image.originY,rotation:image.rotation})
      }
      this.lightingFrame={tick:state.tick,reducedMotion:reduceMotion(),origin:{x:cameraX,y:cameraY},
        view:{width:w/zoom,height:h/zoom},light:eye,opening:region.entry,
        region:region.id==='hollow'?'hollow':region.id==='ossuary'?'ossuary':'veil',
        actors,chain:chainPose.chain,terrain:{rows:region.rows,tileSize:region.tileSize}}
    }
  }
  const game = new Phaser.Game({ parent: host, type: choosePhaserRenderer(Phaser), width: host.clientWidth || 360, height: host.clientHeight || 400,
    scene: HollowScene, backgroundColor: '#171824', banner: false, input: { keyboard: false, mouse: false, touch: false, gamepad: false }, audio: { noAudio: true } })
  return {
    command, worldToScreen: screenPoint, snapshot: () => run.snapshot(),
    trace: () => ({ version: currentExpeditionVersion, options: structuredClone(options), commands: run.commands(), events: run.events(), snapshot: run.snapshot(), endTick: state.tick }),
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
