import { choosePhaserRenderer } from './phaser-backend.js'
import { whiteEel } from './chase-items.js'
import { oddaRubble } from './town.js'
import type PhaserAPI from 'phaser'
import type { Point } from './domain.js'
import type { DiveSnapshot } from './dive.js'
import { cavernRows, emberWisp, verge, vergeMooring, hollowPassage, jawGrate, weakPassage } from './cavern.js'
import { tracePath } from './phaser.js'
import { waterCurrent } from './hook-physics.js'
import { underwaterPose } from './underwater.js'

declare const Phaser: typeof PhaserAPI
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

interface DiveRenderer {
  draw(state: DiveSnapshot, reducedMotion: boolean, ridingBell?: Point): void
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

function terrain(scene: PhaserAPI.Scene, layoutSeed?: number, grateOpen = false) {
  const ink = scene.make.graphics()
  const rows = cavernRows(layoutSeed, grateOpen)
  const { tileSize: size, width, height, origin } = verge
  ink.fillStyle(0x182929).fillRect(0, 0, width, height)
  for (let row = 0; row < rows.length; row++) {
    for (let col = 0; col < rows[row].length; col++) {
      const x = col * size, y = row * size
      const grain = Math.abs(Math.floor(Math.sin(col * 174.3 + row * 23.1) * 3347)) % 29
      if (rows[row][col] === '.') {
        // Broken masonry joints and sediment marks in the back of the shaft.
        if (grain % 3 === 0) {
          ink.lineStyle(1, 0x60756b, .22).lineBetween(x + grain, y + 9, x + 41, y + 9)
          ink.lineBetween(x + grain, y + 9, x + grain - 2, y + 19)
        }
        ink.fillStyle(0x8da594, .32).fillCircle(x + 8 + grain, y + (grain * 7) % 43, .8)
        continue
      }
      ink.fillStyle(0x202a28).fillRect(x, y, size, size)
      if (grain % 2) {
        const fracture = [{ x: x + 1, y: y + 8 + grain }, { x: x + 11, y: y + 4 + grain },
          { x: x + 18, y: y + 5 + grain }, { x: x + 28 + grain / 2, y: y + grain - 3 }]
        tracePath(ink.lineStyle(1.5, 0x37433c, .8), fracture).strokePath()
      }
      const edge = (x1: number, y1: number, x2: number, y2: number) => {
        const inwardX = Math.sign(x + size / 2 - (x1 + x2) / 2)
        const inwardY = Math.sign(y + size / 2 - (y1 + y2) / 2)
        const ridge = (offset: number) => ({ x: x1 + (x2 - x1) * offset, y: y1 + (y2 - y1) * offset })
        const a = ridge(.22), b = ridge(.63)
        const band = [{ x: x1, y: y1 }, { x: x2, y: y2 },
          { x: x2 + 6 * inwardX, y: y2 + 6 * inwardY },
          { x: b.x + (10 + grain / 2) * inwardX, y: b.y + (10 + grain / 2) * inwardY },
          { x: a.x + (6 + grain / 3) * inwardX, y: a.y + (6 + grain / 3) * inwardY },
          { x: x1 + 6 * inwardX, y: y1 + 6 * inwardY }]
        tracePath(ink.fillStyle(0x34433b), band).closePath().fillPath()
        tracePath(ink.lineStyle(1, 0x64705f), band.slice(2)).strokePath()
        ink.lineStyle(2.4, 0x71816c).lineBetween(x1, y1, x2, y2)
      }
      if (rows[row - 1]?.[col] === '.') edge(x, y, x + size, y)
      if (rows[row + 1]?.[col] === '.') edge(x, y + size, x + size, y + size)
      if (rows[row][col - 1] === '.') edge(x, y, x, y + size)
      if (rows[row][col + 1] === '.') edge(x + size, y, x + size, y + size)
    }
  }
  ink.fillStyle(0x999883).fillRect(origin.x - 66, origin.y - 22, 132, 5)
  ink.lineStyle(3, 0xaaa58a).strokeTriangle(origin.x - 15, origin.y - 18, origin.x + 15, origin.y - 18, origin.x, origin.y)
  ink.fillStyle(0x383f37).fillCircle(origin.x, origin.y - 7, 10)
  ink.lineStyle(2, 0xcaa570).strokeCircle(origin.x, origin.y - 7, 9)
  for (const side of [-1, 1]) {
    const x = origin.x + side * 55
    ink.lineStyle(1, 0x8c8067).lineBetween(x, origin.y - 17, x, origin.y - 4)
    for (let radius = 22; radius >= 6; radius -= 4) ink.fillStyle(0xffc684, .022).fillCircle(x, origin.y, radius)
    ink.fillStyle(0xb9996e).fillRect(x - 3, origin.y - 5, 6, 9)
    ink.fillStyle(0xffdfa2).fillRect(x - 1.7, origin.y - 3, 3.4, 5)
  }
  ink.generateTexture('verge-terrain', width, height)
  ink.destroy()
  const surface = scene.textures.get('verge-terrain') as PhaserAPI.Textures.CanvasTexture
  const ctx = surface.getContext(), shale = scene.textures.get('shale').getSourceImage() as HTMLImageElement
  ctx.save()
  ctx.globalAlpha = .65
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === '#') ctx.drawImage(shale, (x % 4) * 96, (y % 4) * 96, 96, 96, x * size + 2, y * size + 2, size - 4, size - 4)
  }))
  ctx.restore()
  surface.refresh()
  return scene.add.image(0, 0, 'verge-terrain').setOrigin(0).setDepth(-1)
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
      const center = { x: (col + .5) * tileSize + seed % 11 - 5, y: (row + .5) * tileSize + seed % 9 - 4 }
      const flow = waterCurrent(center, reduced ? 0 : tick, layoutSeed)
      const speed = Math.hypot(flow.x, flow.y)
      if (speed < 1) continue
      const dx = flow.x / speed, dy = flow.y / speed
      const progress = reduced ? .5 : (tick + seed) % 90 / 90
      const alpha = Math.min(.52, speed / 60) * Math.sin(progress * Math.PI)
      const x = center.x + (progress - .5) * 14 * dx, y = center.y + (progress - .5) * 14 * dy
      const length = Math.min(10, 3 + speed / 5)
      ink.lineStyle(1.2, 0x91c1ad, alpha).lineBetween(x - length * dx, y - length * dy, x, y)
      ink.lineBetween(x, y, x - 3 * dx - 2 * dy, y - 3 * dy + 2 * dx)
    }
  }
}

function drawBell(ink: PhaserAPI.GameObjects.Graphics, { x, y }: Point) {
  const top = y - 24
  ink.lineStyle(1.6, 0xb8a180).lineBetween(verge.origin.x, verge.origin.y - 6, verge.origin.x, top)
  ink.lineBetween(verge.origin.x, top, x, top)
  if (x !== verge.origin.x) ink.fillStyle(0x8c856c).fillCircle(verge.origin.x, top, 3)
  ink.fillStyle(0x927a54).fillCircle(x, y - 15, 10).fillRect(x - 10, y - 15, 20, 13)
  ink.lineStyle(2, 0x594e3d).lineBetween(x - 8, y - 9, x - 8, y - 4).lineBetween(x + 8, y - 9, x + 8, y - 4)
  ink.lineStyle(2, 0xeac48b).strokeCircle(x, y - 14, 4)
  ink.fillStyle(0x345557).fillCircle(x, y - 14, 3)
  ink.fillStyle(0xcfa66f).fillRect(x - 13, y - 4, 26, 4)
}

// The authored shaft runs beneath the first fork. Only its breakable section
// changes; paint that section above the immutable terrain and beneath the light.
function drawPassage(ink: PhaserAPI.GameObjects.Graphics, open: boolean) {
  const { x, y, width, height } = weakPassage
  ink.clear()
  if (open) {
    ink.fillStyle(0x182929).fillRect(x, y - 2, width, height + 4)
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
  const images = await Promise.all(['hook', 'wisp', 'gutfin', 'shardback', 'chain-eater', 'shale'].map(async id => {
    const image = new Image()
    const art: Record<string, string> = { hook: 'brass-hook.webp', wisp: 'verge-wisp.webp', shale: 'verge-shale.webp' }
    image.src = './' + (art[id] ?? id + '.svg')
    await image.decode()
    return { id, image }
  }))
  return new Promise((resolve, reject) => {
    class Cavern extends Phaser.Scene {
      create() {
        try {
          for (const { id, image } of images) this.textures.addImage(id, image)
          let background = terrain(this), layoutSeed: number | undefined, grateOpen = false
          const passage = this.add.graphics()
          let lastPassage: boolean | undefined
          const currents = this.add.graphics()
          const landing = this.add.graphics()
          const landingLabel = this.add.text(vergeMooring.x, vergeMooring.y + 13, vergeMooring.name, {
            fontFamily: 'Georgia, serif', fontSize: '12px', color: '#f1dfbc', backgroundColor: '#1c2825', padding: { x: 4, y: 1 },
          }).setOrigin(.5, 0)
          const drawLight = makeLanternLight(this)
          const sprites = new Map<string, PhaserAPI.GameObjects.Image>([...verge.creatures, emberWisp, whiteEel].map(target => [
            target.id, this.add.image(target.x, target.y, target.species).setDisplaySize(target.radius * 2, target.radius * 2)
          ]))
          const marks = this.add.graphics()
          const hook = this.add.image(verge.origin.x, verge.origin.y, 'hook').setDisplaySize(15, 21)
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
          resolve({ worldToScreen, screenToWorld, visible, draw: (state, reduced, ridingBell) => {
            if (layoutSeed !== state.layoutSeed || grateOpen !== Boolean(state.chaseItems?.grateOpen)) {
              grateOpen = Boolean(state.chaseItems?.grateOpen)
              layoutSeed = state.layoutSeed
              background.destroy()
              this.textures.remove('verge-terrain')
              background = terrain(this, layoutSeed, grateOpen)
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
            if (lastPassage !== state.passage?.open) {
              lastPassage = state.passage?.open
              if (lastPassage === undefined) passage.clear()
              else drawPassage(passage, lastPassage)
            }
            drawCurrents(currents, origin, w, h, state.tick, reduced, layoutSeed, grateOpen)
            drawLight(focus, state.lantern?.radius, state.lamp)
            landing.clear()
            landingLabel.setVisible(Boolean(state.mooring))
            if (state.mooring) {
              const { x, y } = vergeMooring
              const color = state.mooring.open ? 0xf1bd7d : 0xa99b83
              landing.fillStyle(0x28362d).fillRect(x - 23, y + 3, 46, 6)
              landing.lineStyle(2, color).lineBetween(x - 23, y + 3, x + 23, y + 3)
              landing.lineStyle(2, color).strokeCircle(x, y, 4)
              for (const side of [-1, 1]) {
                landing.fillStyle(color).fillRect(x + 20 * side - 2, y - 4, 4, 7)
              }
              if (ridingBell) drawBell(landing, ridingBell)
              else if (state.mooring.bank === vergeMooring.id) drawBell(landing, vergeMooring)
            }
            const tension = state.capture?.tension ?? 0
            const { chain, angle } = underwaterPose(state, reduced)
            marks.clear()
            if (!ridingBell) {
              tracePath(marks.lineStyle(3, 0x151d1b), chain).strokePath()
              tracePath(marks.lineStyle(1.6, tension > 75 ? 0xf08e66 : 0xd3a776), chain).strokePath()
            }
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
            for (const sprite of sprites.values()) sprite.setVisible(false)
            for (const t of state.targets) {
              if (ridingBell || !inLanternLight(state, t)) continue
              const sprite = sprites.get(t.id)!
              const pulling = state.contact?.targetId === t.id
              const pulse = reduced ? 0 : Math.sin(state.tick / (state.threat ? 3 : 12))
              sprite.setPosition(t.x, t.y).setVisible(true).setRotation(reduced ? 0 : pulse * (pulling ? .09 : .035))
              sprite.setDisplaySize(t.radius * (2 + .04 * pulse), t.radius * (2 - .04 * pulse))
              if (t.id === whiteEel.id) sprite.setTint(0xfff3db).setDisplaySize(35, 12)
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
            hook.setPosition(state.hook.x, state.hook.y).setRotation(angle).setVisible(!ridingBell)
            const { renderer, scene } = this.game
            renderer.preRender()
            scene.render(renderer)
            renderer.postRender()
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
