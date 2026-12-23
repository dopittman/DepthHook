import type { Snapshot } from './domain.js'
import type { ShaftAssets, ShaftRenderer } from './renderer.js'

declare const PIXI: typeof import('pixi.js')

export async function mount(host: HTMLElement, assets: ShaftAssets): Promise<ShaftRenderer> {
  const app = new PIXI.Application()
  await app.init({
    preference: 'webgl',
    width: 360,
    height: 560,
    resolution: window.devicePixelRatio || 1,
    autoStart: false,
    antialias: true
  })
  const canvas = app.canvas
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.display = 'block'
  host.append(canvas)

  const shaft = PIXI.Sprite.from(assets.shaft)
  const wisps = new PIXI.Container()
  const wispTexture = PIXI.Texture.from(assets.wisp)
  const lines = new PIXI.Graphics()
  const hook = PIXI.Sprite.from(assets.hook)
  hook.anchor.set(0.5)
  app.stage.addChild(shaft, wisps, lines, hook)

  function resize() {
    const { width, height } = host.getBoundingClientRect()
    if (!width || !height) return
    app.renderer.resize(width, height, window.devicePixelRatio || 1)
    app.stage.scale.set(width / 360, height / 560)
    app.render()
  }
  resize()
  new ResizeObserver(resize).observe(host)

  const sprites = new Map<string, InstanceType<typeof PIXI.Sprite>>()
  return {
    draw(state: Snapshot) {
      lines.clear()
      lines.moveTo(180, 30).lineTo(state.hook.x, state.hook.y).stroke({ color: 0xffbd65, width: 2 })
      for (const [id, sprite] of sprites) {
        if (!state.targets.some(target => target.id === id)) {
          sprite.destroy()
          sprites.delete(id)
        }
      }
      for (const target of state.targets) {
        let sprite = sprites.get(target.id)
        if (!sprite) {
          sprite = new PIXI.Sprite(wispTexture)
          sprite.anchor.set(0.5)
          wisps.addChild(sprite)
          sprites.set(target.id, sprite)
        }
        sprite.position.set(target.x, target.y)
        sprite.width = sprite.height = target.radius * 2
        if (target.id === state.contact?.targetId) {
          lines.circle(target.x, target.y, target.radius * 1.38).stroke({ color: 0xffbd65, width: 2 })
        }
      }
      hook.position.set(state.hook.x, state.hook.y)
      app.render()
    }
  }
}
