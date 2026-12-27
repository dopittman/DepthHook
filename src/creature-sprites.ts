import type PhaserAPI from 'phaser'
import type { Point } from './domain.js'

export const vergeModels = ['wisp','ember-wisp','gutfin','shardback','chain-eater','white-eel'] as const
export const regionalModels = ['bell-jellies','mawspawn','salt-witness','ossuary-saint','hollow-leviathan','brood'] as const
export type CreatureModel = typeof vergeModels[number] | typeof regionalModels[number]
export const sheetKey = (id: CreatureModel) => 'creature-' + id
export const swimFrameSize = 128
const strokesPerSecond: Record<CreatureModel,number> = {
  wisp:.74, 'ember-wisp':.95, gutfin:1.35, shardback:.75, 'chain-eater':1.02, 'white-eel':1.27,
  'bell-jellies':.83, mawspawn:.89, 'salt-witness':.6, 'ossuary-saint':.67, 'hollow-leviathan':.77, brood:1.43
}

type SwimmingPoint = Point & { swim?: { heading:number, effort:number, gait:string } }
const phaseOffset = (key:string) => Array.from(key).reduce((n,c)=>(n*31+c.charCodeAt(0))>>>0,0)%97 / 97

export function swimCycle(key:string) {
  let tickBefore = -1, last:Point|undefined, stroke=phaseOffset(key), facing=0, cueBefore:string|undefined, cueTick=0
  return (model:CreatureModel, point:SwimmingPoint, tick:number, reduced:boolean, cue?:'warning'|'active') => {
    if (!last || tick<tickBefore) {
      stroke=phaseOffset(key)
      facing=0
      last=point
      tickBefore=tick
      cueBefore=undefined
    }
    // Old recordings contain positions only. Derive a facing for those poses.
    const dx = point.x-last.x, dy = point.y-last.y
    if (point.swim) facing = point.swim.heading
    else if (dx*dx+dy*dy>.04) facing = (Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8
    const gait = point.swim?.gait
    const effort = Math.min(1, Math.max(0, point.swim?.effort ?? .4))
    const pace = gait==='brace' ? .55 : (gait==='rush' || gait==='struggle') ? 1.65 : .72+effort*.65
    stroke = (stroke + Math.max(0,tick-tickBefore)/30 * strokesPerSecond[model]*pace)%1
    if (cue!==cueBefore || tick<tickBefore) {
      cueBefore = cue
      cueTick = tick
    }
    let phase = reduced ? 2 : Math.floor(stroke*8)
    // Pose two spreads the Gutfin's dorsal rays and opens the Eater's jaw.
    // Drive the closing stroke from the gameplay cue so the warning reads at any FPS.
    if (cue==='warning') phase=2
    if (cue==='active') {
      const age = tick-cueTick
      phase = reduced ? 6 : age<4 ? 2+age : (6+Math.floor((age-4)*.8))%8
    }
    const frame = facing*8 + phase
    tickBefore=tick
    last=point
    return frame
  }
}

/** Row selects a modeled view; columns follow one articulated swimming stroke. */
export function createCreatureSprites(scene:PhaserAPI.Scene, depth:number) {
  const actors = new Map<string,{image:PhaserAPI.GameObjects.Image,cycle:ReturnType<typeof swimCycle>}>()
  function begin() {
    for (const {image} of actors.values()) image.setVisible(false)
  }
  function show(key:string, model:CreatureModel, point:SwimmingPoint, size:number, tick:number, reduced:boolean, tint=0xffffff, cue?:'warning'|'active') {
    let actor=actors.get(key)
    if (!actor) {
      actor={image:scene.add.image(point.x,point.y,sheetKey(model),0).setName(key).setDepth(depth),cycle:swimCycle(key)}
      actors.set(key,actor)
    }
    actor.image.setFrame(actor.cycle(model,point,tick,reduced,cue)).setPosition(point.x,point.y)
      .setDisplaySize(size,size).setVisible(true).setTint(tint)
  }
  function lightingActors() {
    return [...actors].filter(([,actor])=>actor.image.visible).map(([id,{image}])=>({
      id, tint:image.tintTopLeft, x:image.x, y:image.y, radius:image.displayWidth/2, width:image.displayWidth,
      height:image.displayHeight, material:image.texture.key.slice('creature-'.length), frame:Number(image.frame.name)
    }))
  }
  return {begin,show,lightingActors}
}
