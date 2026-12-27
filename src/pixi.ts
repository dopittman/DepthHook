import { createCinematicRenderer, type CinematicActor } from './cinematic-renderer.js'
import { swimCycle, swimFrameSize } from './creature-sprites.js'
import { chainPoints, chainColor, spoolSpoke, creatureArt, contactHalo } from './chain.js'
import type { Snapshot } from './domain.js'
import { shaftWinch, type ShaftAssets, type ShaftRenderer } from './renderer.js'

declare const PIXI: typeof import('pixi.js')

export async function mount(host: HTMLElement, assets: ShaftAssets): Promise<ShaftRenderer> {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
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
  shaft.width=360;shaft.height=560
  const optics=createCinematicRenderer(canvas)
  const wisps = new PIXI.Container()
  const lines = new PIXI.Graphics()
  const hook = PIXI.Sprite.from(assets.hook)
  hook.anchor.set(0.5)
  hook.width=19;hook.height=23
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

  const textures = Object.fromEntries(Object.entries(assets.creatures).map(([id,img])=>{
    const source=PIXI.Texture.from(img).source
    return [id,Array.from({length:64},(_,i)=>new PIXI.Texture({source,frame:new PIXI.Rectangle(
      (i%8)*swimFrameSize, Math.floor(i/8)*swimFrameSize, swimFrameSize,swimFrameSize)}))]
  }))
  const sprites = new Map<string,{image: InstanceType<typeof PIXI.Sprite>,cycle:ReturnType<typeof swimCycle>}>()
  return {
    draw(state: Snapshot) {
      const actors:CinematicActor[]=[]
      lines.clear()
      const halo = contactHalo(state)
      const [first, ...rest] = chainPoints(state, motion.matches)
      lines.moveTo(first.x, first.y)
      for (const point of rest) lines.lineTo(point.x, point.y)
      lines.stroke({ color: chainColor(state), width: 2 })
      const spoke = spoolSpoke(state)
      lines.moveTo(180, 22).lineTo(spoke.x, spoke.y).stroke({ color: 0xeed6a1, width: 2 })
      for (const [id, sprite] of sprites) {
        if (!state.targets.some(target => target.id === id)) {
          sprite.image.destroy()
          sprites.delete(id)
        }
      }
      for (const target of state.targets) {
        const model = creatureArt(target.id)
        let actor = sprites.get(target.id)
        if (!actor) {
          const image = new PIXI.Sprite(textures[model][0])
          image.anchor.set(.5)
          wisps.addChild(image)
          actor={image,cycle:swimCycle(target.id)}
          sprites.set(target.id,actor)
        }
        const cue = target.id===state.contact?.targetId ? state.threat?.stage : undefined
        const frame=actor.cycle(model,target,state.tick,motion.matches,cue)
        actor.image.texture = textures[model][frame]
        actors.push({id:target.id,x:target.x,y:target.y,material:model,radius:target.radius*1.325,frame})
        actor.image.position.set(target.x,target.y)
        actor.image.width = actor.image.height = target.radius*2.65
        if (halo && target.id === state.contact?.targetId) {
          lines.circle(target.x, target.y, target.radius * halo.scale).stroke({ color: halo.color, width: 2 })
        }
      }
      hook.position.set(state.hook.x, state.hook.y)
      app.render()
      actors.push(shaftWinch,{id:'hook',...state.hook,radius:10,width:19,height:23})
      optics.render({tick:state.tick,reducedMotion:motion.matches,origin:{x:0,y:0},view:{width:360,height:560},
        region:'shaft',light:state.hook,chain:chainPoints(state,motion.matches),actors})
    }
  }
}
