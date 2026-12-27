import type { Snapshot } from './domain.js'

// Matches the winch built into the 720 × 1120 historical shaft plate.
export const shaftWinch={id:'winch',material:'prop-winch',x:180,y:19.7,radius:47.5,width:95,height:34.5}

export interface ShaftAssets {
  shaft: HTMLImageElement
  creatures: Record<string, HTMLImageElement>
  hook: HTMLImageElement
}
export interface ShaftRenderer { draw(state: Snapshot): void }

async function image(name: string, extension='svg') {
  const asset = new Image()
  asset.src = './' + name + '.' + extension
  await asset.decode()
  return asset
}

export async function mountRenderer(name: 'pixi' | 'phaser', host: HTMLElement) {
  const vendor = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = './' + name + '-vendor.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load ' + name))
    document.head.append(script)
  })
  const [shaft, wisp, gutfin, shardback, boss, hook, adapter] = await Promise.all([
    image('shaft-cinematic','webp'), image('creature-wisp','webp'), image('creature-gutfin','webp'), image('creature-shardback','webp'), image('creature-chain-eater','webp'), image('brass-hook','webp'),
    name === 'pixi' ? import('./pixi.js') : import('./phaser.js'), vendor
  ])
  return adapter.mount(host, { shaft, creatures: { wisp, gutfin, shardback, 'chain-eater': boss }, hook })
}

// Smooth moving sprites between completed ticks. Show phase changes and idle poses immediately.
export function renderPose(state: Snapshot, previous: Snapshot, fraction: number): Snapshot {
  if (previous.phase !== state.phase || previous.tick + 1 !== state.tick ||
      (state.phase !== 'casting' && state.phase !== 'reeling')) return state
  const blend = (a: number, b: number) => a + (b - a) * fraction
  return {
    ...state,
    hook: { x: blend(previous.hook.x, state.hook.x), y: blend(previous.hook.y, state.hook.y) },
    targets: state.targets.map(target => {
      const last = previous.targets.find(other => other.id === target.id)
      return last ? { ...target, x: blend(last.x, target.x), y: blend(last.y, target.y) } : target
    }),
  }
}
