import type { CastCommand } from './domain.js'

const commands: CastCommand[] = [{ tick: 1, type: 'cast', aim: { x: 180, y: 500 } }]

export const fixture = {
  id: 'verge-first-cast',
  contentVersion: 1,
  seed: 42,
  commands,
}
export const expectedContact = { targetId: 'wisp-shallow', tick: 12 }
