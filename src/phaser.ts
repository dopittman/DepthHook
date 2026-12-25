import { choosePhaserRenderer } from './phaser-backend.js'
import type PhaserAPI from 'phaser'
import { chainPoints, chainColor, spoolSpoke, creatureArt, contactHalo } from './chain.js'
import type { Point, Snapshot } from './domain.js'
import type { ShaftAssets, ShaftRenderer } from './renderer.js'

declare const Phaser: typeof PhaserAPI

export function tracePath(graphics: PhaserAPI.GameObjects.Graphics, points: readonly Point[]) {
  graphics.beginPath()
  if (points.length) graphics.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) graphics.lineTo(points[i].x, points[i].y)
  return graphics
}

export async function mount(host: HTMLElement, assets: ShaftAssets): Promise<ShaftRenderer> {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const amber = 0xffbd65
  return new Promise((resolve, reject) => {
    class ShaftScene extends Phaser.Scene {
      create() {
        try {
          this.textures.addImage('shaft', assets.shaft)
          for (const [id, image] of Object.entries(assets.creatures)) this.textures.addImage(id, image)
          this.textures.addImage('hook', assets.hook)
          this.add.image(0, 0, 'shaft').setOrigin(0)
          const marks = this.add.graphics().setDepth(2)
          const wisps: PhaserAPI.GameObjects.Image[] = []
          const hook = this.add.image(180, 30, 'hook').setDepth(3)
          const render = () => {
            const { renderer, scene } = this.game
            renderer.preRender()
            scene.render(renderer)
            renderer.postRender()
          }
          const resize = () => {
            const width = Math.max(1, Math.round(host.clientWidth * window.devicePixelRatio))
            const height = Math.max(1, Math.round(host.clientHeight * window.devicePixelRatio))
            this.scale.resize(width, height)
            this.game.canvas.style.display = 'block'
            this.game.canvas.style.width = '100%'
            this.game.canvas.style.height = '100%'
            this.cameras.main.setOrigin(0, 0).setZoom(width / 360, height / 560)
          }
          resize()
          queueMicrotask(() => this.game.loop.sleep())
          const observer = new ResizeObserver(() => {
            resize()
            render()
          })
          observer.observe(host)
          this.events.once('shutdown', () => observer.disconnect())
          resolve({
            draw: (state: Snapshot) => {
              const halo = contactHalo(state)
              marks.clear().lineStyle(2, chainColor(state))
              tracePath(marks, chainPoints(state, motion.matches)).strokePath()
              const spoke = spoolSpoke(state)
              marks.lineStyle(2, 0xeed6a1).lineBetween(180, 22, spoke.x, spoke.y)
              marks.lineStyle(2, amber)
              hook.setPosition(state.hook.x, state.hook.y)
              state.targets.forEach((target, index) => {
                const art = creatureArt(target.id)
                const wisp = wisps[index] ??= this.add.image(0, 0, art).setDepth(1)
                if (wisp.texture.key !== art) wisp.setTexture(art)
                wisp.setPosition(target.x, target.y).setDisplaySize(2 * target.radius, 2 * target.radius).setVisible(true)
                if (halo && target.id === state.contact?.targetId) {
                  marks.lineStyle(2, halo.color).strokeCircle(target.x, target.y, halo.scale * target.radius)
                }
              })
              for (let i = state.targets.length; i < wisps.length; i++) wisps[i].setVisible(false)
              render()
            }
          })
        } catch (error) {
          reject(error)
        }
      }
    }

    new Phaser.Game({
      type: choosePhaserRenderer(Phaser),
      parent: host,
      width: 360,
      height: 560,
      scene: ShaftScene,
      input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      audio: { noAudio: true },
      banner: false
    })
  })
}
