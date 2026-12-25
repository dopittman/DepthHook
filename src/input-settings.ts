import { record, requireField } from './profile-definitions.js'
import type { Profile } from './contract.js'

const actions = {ArrowUp:'Steer up',ArrowDown:'Steer down',ArrowLeft:'Steer left',ArrowRight:'Steer right',Space:'Reel',KeyL:'Lantern',KeyM:'Chart',Digit1:'First utility',Digit2:'Second utility'} as const
type Action = keyof typeof actions
type Bindings = Partial<Record<Action,string>>
const defaults = Object.keys(actions) as Action[]
const choices = [...new Set([...defaults,...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=>'Key'+letter),...['3','4','5','6','7','8','9','0'].map(n=>'Digit'+n)])]
export interface InputSettings { bindings?: Bindings, mirror?: boolean, volume?: number, motion?: 'system'|'reduce'|'full' }
let current: InputSettings = {}
export function useInputSettings(settings:InputSettings) {
  current=settings
  if(typeof document!=='undefined') {
    document.body.classList.toggle('mirror-controls',Boolean(settings.mirror))
    const reduced = reduceMotion()
    document.documentElement.classList.toggle('reduced-motion',reduced)
    const control = document.querySelector<HTMLInputElement>('#dive-motion')
    if(control) control.checked=reduced
  }
}
export function reduceMotion() {
  return current.motion==='reduce' || (current.motion!=='full' && typeof matchMedia!=='undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
}
export function keyLabel(action:Action) {
  return (current.bindings?.[action] ?? action).replace(/^Key|^Digit/,'')
}
export function gameKey(physical: string) {
  return defaults.find(key=>(current.bindings?.[key] ?? key) === physical) ?? (defaults.includes(physical as Action) ? '' : physical)
}
export const sfxVolume = () => (current.volume ?? 70) / 100
export function validateInputSettings(settings: InputSettings) {
  requireField(settings.motion === undefined || ['system','reduce','full'].includes(settings.motion), 'Invalid motion setting')
  requireField(settings.mirror === undefined || typeof settings.mirror === 'boolean', 'Invalid thumb layout')
  requireField(settings.volume === undefined || (Number.isInteger(settings.volume) && settings.volume >= 0 && settings.volume <= 100), 'Invalid effects volume')
  if (settings.bindings === undefined) return
  requireField(record(settings.bindings) && Object.keys(settings.bindings).every(k=>Object.hasOwn(actions,k)), 'Invalid controls')
  const bound = defaults.map(k=>settings.bindings![k] ?? k)
  requireField(new Set(bound).size === defaults.length && bound.every(k=>choices.includes(k)), 'Conflicting controls')
}
export function mountInputSettings(host: HTMLElement, save: (next:InputSettings)=>void) {
  const add = (text:string,control:HTMLElement) => {
    const label=document.createElement('label')
    label.append(text,control)
    host.append(label)
  }
  const mirror = document.createElement('input'), volume=document.createElement('input')
  mirror.type='checkbox'
  volume.type='range'; volume.min='0'; volume.max='100'
  add('Mirror thumb controls',mirror)
  add('Effects volume',volume)
  const motion = document.createElement('select')
  motion.replaceChildren(new Option('Use device setting','system'),new Option('Reduced movement','reduce'),new Option('Full movement','full'))
  add('Camera and water motion',motion)
  motion.onchange=()=>save({motion:motion.value as InputSettings['motion']})
  mirror.onchange=()=>save({mirror:mirror.checked})
  volume.onchange=()=>save({volume:Number(volume.value)})
  const controls = defaults.map(action=>{
    const select=document.createElement('select')
    select.replaceChildren(...choices.map(k=>new Option(k.replace(/^Key|^Digit/,''),k)))
    add(actions[action],select)
    select.onchange=()=>{
      const bindings={...current.bindings}
      const other=defaults.find(a=>a!==action && (bindings[a]??a)===select.value)
      if(other) bindings[other]=bindings[action]??action
      bindings[action]=select.value
      save({bindings})
    }
    return select
  })
  return (profile:Profile|undefined,blocked:boolean)=>{
    useInputSettings(profile?.settings??{})
    motion.value=current.motion??'system'
    motion.disabled=blocked
    mirror.checked=current.mirror??false
    volume.value=String(current.volume??70)
    controls.forEach((control,i)=>{control.disabled=blocked;control.value=current.bindings?.[defaults[i]]??defaults[i]})
    mirror.disabled=volume.disabled=blocked
  }
}
