import { moveWithinWalls } from './cavern.js'
import type { Point } from './domain.js'

export type SwimGait = 'cruise' | 'flee' | 'stalk' | 'rush' | 'brace' | 'struggle'
export type SwimPose = { heading: number, gait: SwimGait, effort: number }
export type Swimmer = Point & { swim?: SwimPose }
type Temperament = 'gentle' | 'shy' | 'guard' | 'hunter' | 'ambush' | 'curious'
interface Habitat { width:number, height:number, period:number, speed:number, response:number, sense:number, nature:Temperament }
const habitats: Record<string,Habitat> = {
  wisp: {width:16,height:6,period:202,speed:16,response:5,sense:52,nature:'gentle'},
  'ember-wisp': {width:12,height:10,period:168,speed:25,response:13,sense:62,nature:'shy'},
  gutfin: {width:22,height:12,period:146,speed:39,response:34,sense:82,nature:'ambush'},
  shardback: {width:12,height:4,period:182,speed:14,response:4,sense:65,nature:'guard'},
  'chain-eater': {width:19,height:13,period:216,speed:36,response:23,sense:80,nature:'hunter'},
  'white-eel': {width:8,height:21,period:120,speed:38,response:12,sense:60,nature:'shy'},
  'salt-witness': {width:14,height:9,period:228,speed:20,response:7,sense:60,nature:'curious'},
  'ossuary-saint': {width:8,height:5,period:232,speed:12,response:3,sense:75,nature:'guard'},
  mawspawn: {width:23,height:15,period:166,speed:42,response:34,sense:92,nature:'ambush'},
  'hollow-leviathan': {width:30,height:14,period:245,speed:34,response:28,sense:100,nature:'hunter'},
}
// Quantize thrust before sweeping walls. Trig implementations may differ by an
// ulp between browser and Node; those differences must never enter replay state.
export const strokeStep = (value:number) => Math.round(value*65536)/65536

type Clear = (a:Point,b:Point,radius:number)=>boolean
export function swimHeading(dx:number,dy:number,previous=0) {
  return Math.hypot(dx,dy)<.015 ? previous : (Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8
}
export function swimPose(dx:number,dy:number,previous:number,gait:SwimGait,effort:number): SwimPose {
  return {heading:swimHeading(dx,dy,previous),gait,effort:strokeStep(Math.max(.12, Math.min(1,effort)))}
}

// A swimmer has an authored home range, a stroke/glide cycle and a reaction to
// a visible rig. Integrate once per fixed gameplay tick; snapshots only read it.
export function createSwimmer(id:string, seed:number, home:Point, radius:number) {
  const habitat = habitats[id]
  if (!habitat) throw new Error('Unknown swimming creature '+id)
  let salt=seed>>>0
  for (const c of id) salt=Math.imul(salt ^ c.charCodeAt(0),16777619)>>>0
  const offset = salt % habitat.period
  let position = {x:home.x,y:home.y}, vx=0, vy=0
  let pose:SwimPose={ heading:salt % 8,gait:'cruise',effort:.25 }
  function advance(tick:number,hook:Point,clear:Clear) {
    const phase = 2*Math.PI*(tick+offset)/habitat.period
    const dx=hook.x-position.x,dy=hook.y-position.y,d=Math.hypot(dx,dy)
    const detects=d<habitat.sense && clear(position,hook,0)
    let gait:SwimGait='cruise', response=0, orbit=1
    if (detects) {
      switch (habitat.nature) {
        case 'gentle': case 'shy': gait='flee'; response=-1; break
        case 'guard': gait='brace'; orbit=.28; response=-.4; break
        case 'curious': gait='stalk'; response=.55; break
        case 'ambush': gait=Math.sin(phase*2)>.18 ? 'rush' : 'stalk'; response=gait==='rush'?1:.28; break
        case 'hunter': gait='rush'; response=1; break
      }
    }
    const reach = response*habitat.response*(1-d/habitat.sense)/Math.max(1,d)
    const aimX=home.x+orbit*habitat.width*Math.sin(phase)+dx*reach
    const aimY=home.y+orbit*habitat.height*Math.sin(phase*2+.65)+dy*reach
    const thrust = (.78+.22*Math.cos(phase*4)) * (gait==='rush'||gait==='flee'?1.7:1)
    const ax=aimX-position.x,ay=aimY-position.y
    const factor=Math.min(2.9*thrust,habitat.speed*thrust/Math.max(.01,Math.hypot(ax,ay)))
    vx+=(ax*factor-vx)*.2
    vy+=(ay*factor-vy)*.2
    const next=moveWithinWalls(position,{x:strokeStep(vx/30),y:strokeStep(vy/30)},(a,b)=>clear(a,b,radius))
    const movedX=next.x-position.x,movedY=next.y-position.y
    pose=swimPose(movedX,movedY,pose.heading,gait,.22+Math.hypot(movedX,movedY)*30/habitat.speed*.64)
    vx=movedX*30; vy=movedY*30; position=next
  }
  return {advance, read:()=>({...position,swim:{...pose}})}
}
