import type { Snapshot } from './domain.js'

export interface ShaftAssets {
  shaft: HTMLImageElement
  wisp: HTMLImageElement
  hook: HTMLImageElement
}
export interface ShaftRenderer { draw(state: Snapshot): void }

async function image(name: string) {
  const asset = new Image()
  asset.src = './' + name + '.svg'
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
  const [shaft, wisp, hook, adapter] = await Promise.all([
    image('shaft'), image('wisp'), image('hook'),
    name === 'pixi' ? import('./pixi.js') : import('./phaser.js'), vendor
  ])
  return adapter.mount(host, { shaft, wisp, hook })
}
