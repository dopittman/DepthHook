import { cavernRows, verge, vergeMooring } from './cavern.js'
import type { Point } from './domain.js'

// The contract board shows the surveyed terrain outline. Live creature positions
// and uncharted lantern finds are discovered at depth.
export function drawContractChart(canvas: HTMLCanvasElement, seed: number | undefined, bell: boolean, fromBell: boolean) {
  const ctx = canvas.getContext('2d')!
  const rows = cavernRows(seed), unit = canvas.height / rows.length
  const left = Math.round((canvas.width - unit * rows[0].length) / 2)
  ctx.fillStyle = '#14241f'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#5e7061'
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === '.') ctx.fillRect(left + x * unit, y * unit, unit + .4, unit + .4)
  }))
  function station(point: Point, name: string, chosen: boolean) {
    const x = left + point.x / verge.tileSize * unit, y = point.y / verge.tileSize * unit
    ctx.fillStyle = chosen ? '#ffd39a' : '#b9d7ca'
    ctx.beginPath(); ctx.arc(x, y, chosen ? 4 : 3, 0, Math.PI * 2); ctx.fill()
    ctx.font = '12px system-ui'
    ctx.fillText(name, x + 10, Math.max(13, y + 4))
  }
  station(verge.origin, 'Town winch', !fromBell)
  if (bell) station(vergeMooring, 'Fork Landing', fromBell)
}
