import { keyLabel } from './input-settings.js'

const directions = ['Up', 'Down', 'Left', 'Right'] as const
export function controlHints() {
  const keys = directions.map(d => keyLabel(`Arrow${d}`))
  const arrows = keys.every((key, i) => key === 'Arrow' + directions[i])
  const readable = (key:string) => key.replace(/^Arrow(Up|Down|Left|Right)$/, '$1 Arrow')
  return {
    steer: arrows ? 'the arrow keys' : directions.map((d,i)=>d.toLowerCase() + ' ' + readable(keys[i])).join(', '),
    swing: readable(keys[2]) + ' and ' + readable(keys[3]),
    steerKeys: keys.join(' '),
    reel: keyLabel('Space'), chart: keyLabel('KeyM'), lamp: keyLabel('KeyL'),
    primary: keyLabel('Digit1'), second: keyLabel('Digit2'),
  }
}
