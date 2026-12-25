import { tileGuidePath } from './cavern.js'
import { allOrders, type CampaignRegion } from './campaign-content.js'
import type { chartBranches } from './abyssal-chart.js'
import type { Point } from './domain.js'

type Branch = typeof chartBranches[number]
export function drawAnomalies(canvas: HTMLCanvasElement, region: CampaignRegion, known: readonly Branch[], selected: Branch,
  pinned: Branch | undefined, moored: boolean, select: (id: Branch) => void) {
  const ink = canvas.getContext('2d')!, pad = 18
  const scale = Math.min((canvas.width - pad * 2) / region.width, (canvas.height - pad * 2) / region.height)
  const left = (canvas.width - region.width * scale) / 2, top = (canvas.height - region.height * scale) / 2
  const both = (p: Point) => ({ x: left + p.x * scale, y: top + p.y * scale })
  const nodes = known.flatMap(id => {
    const target = region.targets.find(t => t.id === allOrders[id].targets[0])
    return target ? [{id, target, point: both(target)}] : []
  })
  ink.fillStyle = '#15232a'
  ink.fillRect(0,0,canvas.width,canvas.height)
  const size = region.tileSize * scale
  ink.fillStyle = region.id === 'ossuary' ? '#695c58' : region.id === 'veil' ? '#405d6b' : '#554b62'
  region.rows.forEach((row,y) => [...row].forEach((cell,x) => {
    if (cell === '.') ink.fillRect(left+x*size,top+y*size,size+.4,size+.4)
  }))
  const anchor = moored ? region.mooring : region.entry
  for(const n of nodes) {
    const route = tileGuidePath(region.rows,region.tileSize,anchor,n.target)
    ink.beginPath()
    const a = both(anchor)
    ink.moveTo(a.x,a.y)
    for(const step of route) { const p = both(step); ink.lineTo(p.x,p.y) }
    ink.strokeStyle = n.id === selected ? '#e0bf83' : '#8f9ea7'
    ink.lineWidth = n.id === selected ? 1.8 : 1
    ink.stroke()
  }
  const bell = both(region.mooring)
  ink.strokeStyle = '#bccdbf'
  ink.strokeRect(bell.x-4,bell.y-4,8,8)
  if (moored) { ink.fillStyle = '#b5d4c9'; ink.fillRect(bell.x-2,bell.y-2,4,4) }
  for (const gate of region.sealedGates) {
    const p=both(gate)
    ink.strokeStyle='#b49588'
    ink.strokeRect(p.x-4,p.y-5,8,10)
    ink.beginPath(); ink.moveTo(p.x-4,p.y-5); ink.lineTo(p.x+4,p.y+5); ink.stroke()
  }
  for (const n of nodes) {
    const {x,y}=n.point
    ink.fillStyle=n.id===selected?'#ffe1a5':'#b8b1da'
    ink.beginPath(); ink.moveTo(x,y-6); ink.lineTo(x+6,y); ink.lineTo(x,y+6); ink.lineTo(x-6,y); ink.closePath(); ink.fill()
    if(n.id===pinned){
      ink.strokeStyle='#a7f5d6'; ink.lineWidth=2
      ink.beginPath(); ink.moveTo(x+7,y+3); ink.lineTo(x+7,y-13); ink.lineTo(x+14,y-9); ink.lineTo(x+7,y-6); ink.stroke()
    }
  }
  canvas.setAttribute('aria-label',region.name+' chart. '+nodes.map(n => n.target.name+(n.id===selected?' selected':'')+(n.id===pinned?' pinned':'')).join(', ')+'. '+region.mooring.name+(moored?' discovered.':' unknown.')+
    region.sealedGates.map(g=>' '+g.name+' sealed.').join(''))
  canvas.onclick = event => {
    const bounds=canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const x=(event.clientX-bounds.left)*canvas.width/bounds.width, y=(event.clientY-bounds.top)*canvas.height/bounds.height
    const near = nodes.map(n=>({id:n.id,gap:Math.hypot(x-n.point.x,y-n.point.y)})).sort((a,b)=>a.gap-b.gap)[0]
    if(near && near.gap<=20)select(near.id)
  }
}
