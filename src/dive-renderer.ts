import { createCinematicRenderer, type CinematicActor } from './cinematic-renderer.js'
import { cavernSurface, ledgeMaterials } from './cavern-surface.js'
import { choosePhaserRenderer } from './phaser-backend.js'
import { createCreatureSprites, sheetKey, swimFrameSize, vergeModels } from './creature-sprites.js'
import { whiteEel } from './chase-items.js'
import { oddaRubble } from './town.js'
import type PhaserAPI from 'phaser'
import type { Point } from './domain.js'
import type { DiveSnapshot } from './dive.js'
import { cavernRows, emberWisp, verge, vergeMooring, hollowPassage, jawGrate, weakPassage } from './cavern.js'
import { tracePath } from './phaser.js'
import { waterCurrent } from './hook-physics.js'
import { drawSteelChain, hookEye, type ChainPose } from './chain-art.js'

declare const Phaser: typeof PhaserAPI
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

interface DiveRenderer {
  draw(state: DiveSnapshot, reducedMotion: boolean, ridingBell?: Point, pose?: ChainPose): void
  screenToWorld(point: Point): Point
  worldToScreen(point: Point): Point
  visible(point: Point): boolean
}

export function inLanternLight(state: DiveSnapshot, point: Point) {
  return !state.lantern || Math.hypot(point.x - state.hook.x, point.y - state.hook.y) <= state.lantern.radius
}

function makeLanternLight(scene: PhaserAPI.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const falloff = ctx.createRadialGradient(256, 256, 0, 256, 256, 256)
  falloff.addColorStop(0, 'rgba(255, 200, 109, .17)')
  falloff.addColorStop(.55, 'rgba(222, 186, 118, .03)')
  falloff.addColorStop(.83, 'rgba(7, 16, 19, .22)')
  falloff.addColorStop(1, 'rgba(7, 16, 19, .86)')
  ctx.fillStyle = falloff
  ctx.fillRect(0, 0, 512, 512)
  scene.textures.addCanvas('lantern-falloff', canvas)
  const glow = scene.add.image(0, 0, 'lantern-falloff')
  const dark = scene.add.graphics()
  return (hook: Point, radius?: number, lamp?: DiveSnapshot['lamp']) => {
    dark.clear()
    glow.setVisible(radius !== undefined)
    if (radius === undefined) return
    glow.setTint(lamp === 'brine' ? 0x91e7d5 : lamp === 'choir' ? 0xefc3e0 : lamp === 'wake' ? 0xb4d8ff : 0xffffff)
    glow.setPosition(hook.x, hook.y).setDisplaySize(radius * 2, radius * 2)
    const x = hook.x - radius, y = hook.y - radius, right = hook.x + radius, bottom = hook.y + radius
    dark.fillStyle(0x071013, .86)
    if (y > 0) dark.fillRect(0, 0, verge.width, y)
    if (bottom < verge.height) dark.fillRect(0, bottom, verge.width, verge.height - bottom)
    if (x > 0) dark.fillRect(0, y, x, radius * 2)
    if (right < verge.width) dark.fillRect(right, y, verge.width - right, radius * 2)
  }
}

function visibleRows(seed?:number,grateOpen=false,passageOpen=false) {
  const rows=cavernRows(seed,grateOpen)
  if(!passageOpen)return rows
  const col=weakPassage.x/verge.tileSize
  return rows.map((row,i)=>i*verge.tileSize>=weakPassage.y && i*verge.tileSize<weakPassage.y+weakPassage.height ?
    row.slice(0,col)+'.'+row.slice(col+1):row)
}

function drawCurrents(ink: PhaserAPI.GameObjects.Graphics, origin: Point, width: number, height: number, tick: number, reduced: boolean, layoutSeed?: number, grateOpen = false) {
  ink.clear()
  const { tileSize } = verge
  const rows = cavernRows(layoutSeed, grateOpen)
  const endRow = Math.min(rows.length, Math.ceil((origin.y + height) / tileSize))
  const endCol = Math.min(rows[0].length, Math.ceil((origin.x + width) / tileSize))
  for (let row = Math.floor(origin.y / tileSize); row < endRow; row++) {
    for (let col = Math.floor(origin.x / tileSize); col < endCol; col++) {
      if (rows[row][col] !== '.') continue
      const seed = 31 * row + 17 * col
      const variation=((seed*2654435761)>>>0)/4294967296
      const center={x:(col+.18+.65*variation)*tileSize,y:(row+.15+.68*((variation*13)%1))*tileSize}
      const flow = waterCurrent(center, reduced ? 0 : tick, layoutSeed)
      const speed = Math.hypot(flow.x, flow.y)
      if (speed < 1) continue
      const dx = flow.x / speed, dy = flow.y / speed
      const life=80+Math.floor(variation*44)
      const progress=reduced?.55:(tick+seed)%life/life
      const alpha = Math.min(.34, speed / 85) * Math.sin(progress * Math.PI)
      const x = center.x + (progress - .5) * 24 * dx, y = center.y + (progress - .5) * 24 * dy
      const length = Math.min(10, 3 + speed / 5)
      // Waterborne flecks have a bright leading edge and a tapered wake.
      ink.lineStyle(.75,0x9bbfb5,alpha*.55).lineBetween(x-length*dx,y-length*dy,x,y)
      ink.fillStyle(0xb8d3c0,alpha).fillEllipse(x,y,1+variation,1.2)
      if(speed>15 && variation>.72)ink.lineStyle(1,0xb3c9ba,alpha*.82).lineBetween(x,y,x-2.4*dx-dy,y-2.4*dy+dx)
    }
  }
}

// The authored shaft runs beneath the first fork. Only its breakable section
// changes; paint that section above the immutable terrain and beneath the light.
function drawPassage(ink: PhaserAPI.GameObjects.Graphics, open: boolean) {
  const { x, y, width, height } = weakPassage
  ink.clear()
  if (open) {
    ink.lineStyle(2, 0x698273).lineBetween(x, y, x, y + height)
    ink.lineBetween(x + width, y, x + width, y + height)
  } else {
    for (let i = 0; i < 5; i++) {
      const left = x + 3 + i * 8
      ink.lineStyle(2, 0xccaa78).lineBetween(left, y + 2, left + 7, y + 8)
      ink.lineBetween(left + 7, y + 8, left + 3, y + 15)
    }
  }
}

export async function mountDive(host: HTMLElement): Promise<DiveRenderer> {
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = './phaser-vendor.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Phaser could not load'))
    document.head.append(script)
  })
  const images = await Promise.all(['hook','shale','cinematic-backdrop','prop-bell','prop-winch','prop-landing',...ledgeMaterials,'shale-albedo',...vergeModels.map(sheetKey)].map(async id => {
    const image = new Image()
    const art: Record<string, string> = { hook: 'brass-hook.webp', shale: 'verge-shale.webp' }
    image.src = './' + (art[id] ?? id + '.webp')
    await image.decode()
    return { id, image }
  }))
  return new Promise((resolve, reject) => {
    class Cavern extends Phaser.Scene {
      create() {
        try {
          for (const { id, image } of images) {
            if (id.startsWith('creature-')) this.textures.addSpriteSheet(id,image,{frameWidth:swimFrameSize,frameHeight:swimFrameSize})
            else this.textures.addImage(id,image)
          }
          let layoutSeed:number|undefined,grateOpen=false,passageOpen=false
          let rows=visibleRows(),background=cavernSurface(this,'verge-terrain',rows,verge.tileSize,'verge',verge.origin)
          const optics=createCinematicRenderer(this.game.canvas)
          this.events.once('shutdown',()=>optics.dispose())
          const passage = this.add.graphics()
          let lastPassage: boolean | undefined
          const currents = this.add.graphics()
          const landing = this.add.graphics()
          const dock=this.add.image(vergeMooring.x,vergeMooring.y+3,'prop-landing')
          dock.setDisplaySize(52,52*dock.height/dock.width)
          const bell=this.add.image(0,0,'prop-bell').setOrigin(.5,.90)
          bell.setDisplaySize(29,29*bell.height/bell.width)
          const landingLabel = this.add.text(vergeMooring.x, vergeMooring.y + 13, vergeMooring.name, {
            fontFamily: 'Georgia, serif', fontSize: '12px', color: '#f1dfbc', backgroundColor: '#1c2825', padding: { x: 4, y: 1 },
          }).setOrigin(.5, 0)
          const drawLight = makeLanternLight(this)
          const sprites = createCreatureSprites(this,1)
          const marks = this.add.graphics().setDepth(2)
          const hook = this.add.image(verge.origin.x, verge.origin.y, 'hook').setOrigin(hookEye.x, hookEye.y).setDisplaySize(16, 21).setDepth(3)
          const camera = this.cameras.main.setOrigin(0, 0)
          let origin = { x: 0, y: 0 }, zoom = 1, width = 0, height = 0
          let previousHook: Point | undefined
          function screenToWorld(point: Point) {
            const rect = host.getBoundingClientRect()
            return { x: origin.x + (point.x - rect.left) / zoom, y: origin.y + (point.y - rect.top) / zoom }
          }
          function worldToScreen(point: Point) {
            const rect = host.getBoundingClientRect()
            return { x: rect.left + (point.x - origin.x) * zoom, y: rect.top + (point.y - origin.y) * zoom }
          }
          function visible(point: Point) {
            return point.x >= origin.x && point.x <= origin.x + width / zoom &&
              point.y >= origin.y && point.y <= origin.y + height / zoom
          }
          queueMicrotask(() => this.game.loop.sleep())
          resolve({ worldToScreen, screenToWorld, visible, draw: (state, reduced, ridingBell, pose) => {
            if (layoutSeed !== state.layoutSeed || passageOpen !== Boolean(state.passage?.open) || grateOpen !== Boolean(state.chaseItems?.grateOpen)) {
              grateOpen = Boolean(state.chaseItems?.grateOpen)
              layoutSeed = state.layoutSeed
              background.destroy()
              this.textures.remove('verge-terrain')
              passageOpen=Boolean(state.passage?.open)
              rows=visibleRows(layoutSeed,grateOpen,passageOpen)
              background=cavernSurface(this,'verge-terrain',rows,verge.tileSize,'verge',verge.origin)
            }
            const resized = width !== host.clientWidth || height !== host.clientHeight
            if (resized) {
              width = Math.max(1, host.clientWidth)
              height = Math.max(1, host.clientHeight)
              const density = Math.min(2, window.devicePixelRatio)
              this.scale.resize(Math.round(width * density), Math.round(height * density))
              this.game.canvas.style.width = '100%'
              this.game.canvas.style.height = '100%'
              zoom = Math.min(width / 340, height / 285)
              camera.setZoom(zoom * density)
            }
            const w = width / zoom, h = height / zoom
            const focus = ridingBell ?? state.hook
            const recenter = !previousHook || resized || Math.hypot(previousHook.x - focus.x, previousHook.y - focus.y) > 100
            previousHook = focus
            if (recenter || !reduced) {
              origin = { x: focus.x - w * .5, y: focus.y - h * .35 }
            } else {
              // A wide stationary window avoids continuous tracking while keeping the hook in view.
              origin.x = clamp(origin.x, state.hook.x - w * .78, state.hook.x - w * .22)
              origin.y = clamp(origin.y, state.hook.y - h * .76, state.hook.y - h * .2)
            }
            origin.x = clamp(origin.x, 0, Math.max(0, verge.width - w))
            origin.y = clamp(origin.y, 0, Math.max(0, verge.height - h))
            camera.setScroll(origin.x, origin.y)
            background.track(reduced)
            if (lastPassage !== state.passage?.open) {
              lastPassage = state.passage?.open
              if (lastPassage === undefined) passage.clear()
              else drawPassage(passage, lastPassage)
            }
            drawCurrents(currents, origin, w, h, state.tick, reduced, layoutSeed, grateOpen)
            drawLight(focus, state.lantern?.radius, state.lamp)
            landing.clear()
            landingLabel.setVisible(Boolean(state.mooring))
            dock.setVisible(Boolean(state.mooring))
            const vehicle = ridingBell ?? (state.mooring?.bank===vergeMooring.id ? vergeMooring : undefined)
            bell.setVisible(Boolean(vehicle))
            if (vehicle) {
              bell.setPosition(vehicle.x,vehicle.y)
              landing.lineStyle(1.2,0xb39671).lineBetween(verge.origin.x,verge.origin.y-6,verge.origin.x,vehicle.y-bell.displayHeight*.85)
              landing.lineBetween(verge.origin.x,vehicle.y-bell.displayHeight*.85,vehicle.x,vehicle.y-bell.displayHeight*.85)
            }
            const tension = state.capture?.tension ?? 0
            const { chain, angle } = pose ?? { chain: state.route, angle: 0 }
            marks.clear()
            if (!ridingBell) drawSteelChain(marks, chain, tension)
            if (state.chaseItems?.jaw && inLanternLight(state, hollowPassage)) {
              const { x, y } = hollowPassage
              marks.lineStyle(3, 0x86cec3).strokeRoundedRect(x - 13, y - 20, 26, 38, 7)
              marks.lineBetween(x - 7, y + 3, x, y + 9).lineBetween(x, y + 9, x + 7, y + 3)
            }
            if (state.chaseItems && !grateOpen) {
              marks.lineStyle(2, 0x9a8f70)
              for (let i = 5; i < jawGrate.width; i += 8) marks.lineBetween(jawGrate.x + i, jawGrate.y, jawGrate.x + i, jawGrate.y + 12)

            }
            if (state.rescue && !state.rescue.arrived && !ridingBell) {
              const site = state.rescue.carrying ? state.hook : oddaRubble
              if (inLanternLight(state, site)) {
                const { x, y } = site
                marks.fillStyle(0xdec097).fillCircle(x - 6, y - 8, 3)
                marks.lineStyle(2, 0xe7ad6d).lineBetween(x - 6, y - 4, x - 5, y + 4)
                if (!state.rescue.carrying) {
                  marks.fillStyle(0x6f7468).fillTriangle(x - 20, y + 7, x - 10, y - 5, x, y + 7)
                  marks.fillTriangle(x - 2, y + 7, x + 6, y - 3, x + 18, y + 7)
                }
              }
            }
            sprites.begin()
            for (const t of state.targets) {
              if (ridingBell || !inLanternLight(state, t)) continue
              const model = t.id === whiteEel.id ? 'white-eel' : t.id === emberWisp.id ? 'ember-wisp' : t.species
              const danger = state.contact?.targetId===t.id ? state.threat?.stage : undefined
              // The Wisp's tendrils and Gutfin's fork occupy much of their atlas
              // cells. Keep the visible bodies close to their contact diameters.
              const bodySize=t.radius*(t.species==='wisp'?3.55:t.species==='gutfin'?3.65:2.95)
              sprites.show(t.id,model,t,bodySize,state.tick,reduced, danger==='active' ? 0xffccb0 : 0xffffff,danger)
              if (t.id === emberWisp.id) {
                marks.lineStyle(1, 0xffb365, .8).strokeCircle(t.x, t.y, t.radius + 2)
                marks.fillStyle(0xffb365).fillCircle(t.x, t.y - t.radius - 6, 2)
              }
              if (state.utility?.echoTargetId === t.id) {
                marks.lineStyle(1.8, 0xc7b1ff).lineBetween(state.hook.x, state.hook.y, t.x, t.y)
                marks.strokeCircle(t.x, t.y, t.radius + 4)
              }
              if (state.contact?.targetId === t.id) marks.lineStyle(1.4, 0xd2c39c).strokeCircle(t.x, t.y, t.radius + 3)
            }
            const eye = chain.at(-1) ?? state.hook
            hook.setPosition(eye.x, eye.y).setRotation(angle).setVisible(!ridingBell)
            const { renderer, scene } = this.game
            renderer.preRender()
            scene.render(renderer)
            renderer.postRender()
            const actors:CinematicActor[]=[...background.growth,...sprites.lightingActors()]
            const winch=this.textures.get('prop-winch').getSourceImage() as HTMLImageElement
            const winchHeight=146*winch.height/winch.width
            actors.unshift({id:'winch',material:'prop-winch',x:verge.origin.x,y:verge.origin.y-.22*winchHeight,radius:73,width:146,height:winchHeight})
            for(const image of [dock,bell,hook]) if(image.visible) actors.push({
              id:image.texture.key,material:image.texture.key,x:image.x,y:image.y,radius:image.displayWidth/2,
              width:image.displayWidth,height:image.displayHeight,rotation:image.rotation,pivotX:image.originX,pivotY:image.originY
            })
            optics.render({tick:state.tick,reducedMotion:reduced,origin,view:{width:w,height:h},light:focus,
              region:'verge',opening:verge.origin,actors,chain:ridingBell?undefined:chain,terrain:{rows,tileSize:verge.tileSize}})
          } })
        } catch (error) { reject(error) }
      }
    }
    new Phaser.Game({
      parent: host, type: choosePhaserRenderer(Phaser), width: 360, height: 480, scene: Cavern,
      input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      audio: { noAudio: true }, backgroundColor: '#182929', banner: false
    })
  })
}

export function makeChart(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')!
  const { tileSize, origin } = verge
  let layoutSeed: number | undefined, grateOpen = false
  const explored = new Set<number>()
  let lastKey = ''
  return {
    reset() { explored.clear(); lastKey = '' },
    draw(state: DiveSnapshot) {
      if (layoutSeed !== state.layoutSeed) { explored.clear(); lastKey = ''; layoutSeed = state.layoutSeed }
      grateOpen = Boolean(state.chaseItems?.grateOpen)
      const rows = cavernRows(layoutSeed, grateOpen)
      const col = Math.floor(state.hook.x / tileSize), row = Math.floor(state.hook.y / tileSize)
      const key = [Math.round(state.hook.x), Math.round(state.hook.y), state.phase, state.route.length, state.mooring?.open, state.lantern?.radius, state.passage?.open, grateOpen].join('/')
      if (key === lastKey) return
      lastKey = key
      const cols = rows[0].length
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const tile = { x: (col + dx + .5) * tileSize, y: (row + dy + .5) * tileSize }
        const inPassage = state.passage?.open && tile.x >= weakPassage.x && tile.x < weakPassage.x + weakPassage.width &&
          tile.y >= weakPassage.y && tile.y < weakPassage.y + weakPassage.height
        if ((inPassage || rows[row + dy]?.[col + dx] === '.') && inLanternLight(state, tile)) explored.add((row + dy) * cols + col + dx)
      }
      const { width, height } = canvas
      const discovered = [...explored]
      const xs = discovered.map(id => id % cols), ys = discovered.map(id => Math.floor(id / cols))
      if (state.mooring?.open) {
        xs.push(Math.floor(vergeMooring.x / tileSize), Math.floor(origin.x / tileSize))
        ys.push(Math.floor(vergeMooring.y / tileSize), Math.floor(origin.y / tileSize))
      }
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
      const unit = Math.min(30, width / (maxX - minX + 3), height / (maxY - minY + 3))
      const left = (width - (minX + maxX + 1) * unit) / 2
      const top = (height - (minY + maxY + 1) * unit) / 2
      const project = (p: Point) => ({ x: left + p.x * unit / tileSize, y: top + p.y * unit / tileSize })
      context.clearRect(0, 0, width, height)
      context.fillStyle = '#45574e'
      for (const id of explored) context.fillRect(left + (id % cols) * unit, top + Math.floor(id / cols) * unit, unit + .3, unit + .3)
      context.strokeStyle = '#c99763'
      context.lineWidth = 2
      context.beginPath()
      state.route.forEach((point, i) => {
        const p = project(point)
        if (i === 0) context.moveTo(p.x, p.y)
        else context.lineTo(p.x, p.y)
      })
      context.stroke()
      const home = project(origin), hook = project(state.hook)
      context.fillStyle = '#f0dfad'
      context.fillRect(home.x - 3, home.y - 3, 6, 6)
      if (state.mooring && (state.mooring.open || explored.has(Math.floor(vergeMooring.y / tileSize) * cols + Math.floor(vergeMooring.x / tileSize)))) {
        const pad = project(vergeMooring)
        context.save()
        context.translate(pad.x, pad.y)
        context.rotate(Math.PI / 4)
        context.strokeStyle = '#e6b06f'
        context.strokeRect(-5.5, -5.5, 11, 11)
        context.restore()
      }
      context.beginPath()
      context.strokeStyle = '#a6e3cf'
      context.arc(hook.x, hook.y, 4.5, 0, Math.PI * 2)
      context.stroke()
    }
  }
}

// Interpolation is cosmetic and never feeds positions back to the simulation.
export function interpolateDive(before: DiveSnapshot, now: DiveSnapshot, fraction: number): DiveSnapshot {
  if (before.phase !== now.phase || before.tick + 1 !== now.tick) return now
  const blend = (a: Point, b: Point) => ({
    x: a.x + (b.x - a.x) * fraction, y: a.y + (b.y - a.y) * fraction
  })
  // A turn can add or retract a corner. Keep the domain polyline on those frames.
  const sameCorners = before.route.length === now.route.length &&
    now.route.slice(0, -1).every((p, i) => p.x === before.route[i].x && p.y === before.route[i].y)
  const hook = sameCorners ? blend(before.hook, now.hook) : now.hook
  return { ...now, hook, route: [...now.route.slice(0, -1), hook], targets: now.targets.map(target => {
    const previous = before.targets.find(t => t.id === target.id)
    return previous ? { ...target, ...blend(previous, target) } : target
  }) }
}
