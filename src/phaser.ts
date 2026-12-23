import type PhaserAPI from 'phaser'
import type { Snapshot } from './domain.js'
import type { ShaftAssets, ShaftRenderer } from './renderer.js'

declare const Phaser: typeof PhaserAPI

export async function mount(host: HTMLElement, assets: ShaftAssets): Promise<ShaftRenderer> {
  const amber = 0xffbd65
  return new Promise((resolve, reject) => {
    class ShaftScene extends Phaser.Scene {
      create() {
        try {
          this.textures.addImage('shaft', assets.shaft)
          this.textures.addImage('wisp', assets.wisp)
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
              marks.clear().lineStyle(2, amber)
              marks.lineBetween(180, 30, state.hook.x, state.hook.y)
              hook.setPosition(state.hook.x, state.hook.y)
              state.targets.forEach((target, index) => {
                const wisp = wisps[index] ??= this.add.image(0, 0, 'wisp').setDepth(1)
                wisp.setPosition(target.x, target.y).setDisplaySize(2 * target.radius, 2 * target.radius).setVisible(true)
                if (target.id === state.contact?.targetId) {
                  marks.strokeCircle(target.x, target.y, 1.38 * target.radius)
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
      type: Phaser.WEBGL,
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
