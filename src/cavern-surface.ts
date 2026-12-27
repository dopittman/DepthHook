import type PhaserAPI from 'phaser'
import type { CinematicActor } from './cinematic-renderer.js'
import type { Point } from './domain.js'

type Context = CanvasRenderingContext2D
type Region = 'verge'|'hollow'|'ossuary'|'veil'
const palettes={
  verge:{water:'#073a40',rock:'#1a251e'},
  hollow:{water:'#193545',rock:'#251d2d'},
  ossuary:{water:'#243a3c',rock:'#40352e'},
  veil:{water:'#102c40',rock:'#141f31'}
}
function noise(x:number,y:number,k:number) {
  let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(k|0,1442695041)
  n=Math.imul(n^(n>>>13),1274126177)
  return ((n^(n>>>16))>>>0)/4294967296
}
function stroke(ctx:Context,points:Point[],color:string,weight:number) {
  ctx.beginPath()
  points.forEach((p,i)=>{if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y)})
  ctx.strokeStyle=color;ctx.lineWidth=weight;ctx.stroke()
}
interface ReliefField {
  width:number
  height:number
  bytes:Uint8Array
  shelf:Uint8Array
}
const reliefFields=new WeakMap<readonly string[],{size:number,field:ReliefField}>()
/** Signed distance to the visible stone surface. One texel spans three world
 * units. The encoded zero is 128 and each world unit is eight levels. */
export function cavernRelief(rows:readonly string[],size:number):ReliefField {
  const cached=reliefFields.get(rows)
  if(cached?.size===size)return cached.field
  const width=Math.ceil(rows[0].length*size/3),height=Math.ceil(rows.length*size/3)
  const field={width,height,bytes:new Uint8Array(width*height),shelf:new Uint8Array(width*height)}
  const solid=(c:number,r:number)=>rows[r]?.[c]!=='.'
  const spacingX=rows[0].length*size/width,spacingY=rows.length*size/height
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=(i+.5)*spacingX,y=(j+.5)*spacingY,c=Math.floor(x/size),r=Math.floor(y/size)
    const u=x-c*size,v=y-r*size,inside=solid(c,r)
    let distance=size
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(solid(c+dx,r+dy)===inside)continue
      const a=Math.max(0,dx*size-u,u-(dx+1)*size),b=Math.max(0,dy*size-v,v-(dy+1)*size)
      distance=Math.min(distance,Math.hypot(a,b))
    }
    const collisionDistance=inside?distance:-distance
    // At exposed corners the bedding breaks into rounded boulder noses.
    // Concave coves receive a smaller fillet on the water side.
    const sx=u<size*.5?-1:1,sy=v<size*.5?-1:1
    if(solid(c+sx,r)!==inside && solid(c,r+sy)!==inside){
      const reach=(inside ? .43 : .19)*size*(.73+.27*noise(c,r,21))
      const a=Math.min(u,size-u),b=Math.min(v,size-v)
      if(a<reach && b<reach)distance=reach-Math.hypot(reach-a,reach-b)
    }
    const erode=1.6+2.5*Math.sin(x*.075+y*.118)+1.7*Math.sin(x*.189-y*.067)+
      1.2*Math.sin(x*.243+y*.324)+.75*Math.sin(x*.623-y*.43)+1.2*Math.sin(x*.042+y*.037)
    const chipped=(inside?distance:-distance)-erode
    // Exposed strata can vary within the hook eye's width. Never carve a
    // visually navigable pocket deep inside a solid collision corner.
    const signed=Math.max(collisionDistance-2.2,Math.min(collisionDistance+2.2,chipped))
    // Bedding fractures along broad diagonal planes. The submerged foot
    // retains the collision silhouette under the receding raised stratum.
    const bed=Math.abs(Math.sin(x*.023+y*.041+.58*Math.sin(y*.047)))
    const offset=2+8*bed*bed+3*Math.sin(x*.062-y*.026)
    field.shelf[j*width+i]=Math.round(Math.max(0,Math.min(255,128+8*(chipped-offset))))
    field.bytes[j*width+i]=Math.round(Math.max(0,Math.min(255,128+8*signed)))
  }
  reliefFields.set(rows,{size,field})
  return field
}
function geologicalMask(field:ReliefField){
  const {width,height,bytes}=field
  const canvas=document.createElement('canvas'),bevel=document.createElement('canvas')
  canvas.width=bevel.width=width;canvas.height=bevel.height=height
  const maskCtx=canvas.getContext('2d')!,bevelCtx=bevel.getContext('2d')!
  const mask=maskCtx.createImageData(width,height),edge=bevelCtx.createImageData(width,height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const index=y*width+x,distance=(bytes[index]-128)/8
    const fracture=(field.shelf[index]-128)/8
    mask.data[index*4+3]=Math.min(255,Math.max(0,(distance/2.8+.5)*255))
    if(distance<0 || fracture>14)continue
    const left=y*width+Math.max(0,x-1),right=y*width+Math.min(width-1,x+1)
    const top=Math.max(0,y-1)*width+x,bottom=Math.min(height-1,y+1)*width+x
    const dx=(field.shelf[right]-field.shelf[left])/48
    const dy=(field.shelf[bottom]-field.shelf[top])/48
    const exposed=Math.max(-1,Math.min(1,dy*.83+dx*.53))
    const grain=.78+.22*Math.sin(.43*x-.69*y+Math.sin(x*.62))
    if(fracture<0){
      // The flooded bench has a faint outer catch, then a crevice where
      // the higher broken face overhangs it.
      const crevice=Math.exp(fracture*.39)
      edge.data.set([12,22,24],index*4)
      edge.data[index*4+3]=26+74*crevice
    }else{
      const width=3+4*grain
      const ridge=Math.exp(-fracture/width)
      edge.data.set(exposed>0?[146,173,163]:[2,13,23],index*4)
      edge.data[index*4+3]=Math.min(198,ridge*(.2+.8*Math.abs(exposed))*grain*(exposed>0?139:220))
    }
  }
  maskCtx.putImageData(mask,0,0);bevelCtx.putImageData(edge,0,0)
  return {mask:canvas,bevel}
}

export const ledgeMaterials=['prop-mussels','prop-anchor','prop-hydroids'] as const

function dressLedges(ctx:Context,scene:PhaserAPI.Scene,rows:readonly string[],tile:number){
  const actors:CinematicActor[]=[]
  const cutouts=new Map<string,HTMLCanvasElement>()
  for(let row=1;row<rows.length;row++){
    for(let col=0;col<rows[row].length;col++){
      if(rows[row][col]!=='#'||rows[row-1][col]!=='.')continue
      const chance=noise(col,row,73)
      if(chance>.38)continue
      const material=ledgeMaterials[Math.floor(noise(col,row,16)*3)]
      if(!scene.textures.exists(material))continue
      const image=scene.textures.get(material).getSourceImage() as HTMLImageElement
      let cutout=cutouts.get(material)
      if(!cutout){
        cutout=document.createElement('canvas')
        cutout.width=image.width;cutout.height=image.height
        const brush=cutout.getContext('2d')!
        brush.drawImage(image,0,0)
        brush.globalCompositeOperation='source-atop';brush.fillStyle='rgba(19,58,59,.34)'
        brush.fillRect(0,0,image.width,image.height)
        brush.globalCompositeOperation='destination-in'
        const fade=brush.createLinearGradient(0,0,0,image.height)
        fade.addColorStop(0,'#000');fade.addColorStop(.58,'#000');fade.addColorStop(.93,'transparent')
        brush.fillStyle=fade;brush.fillRect(0,0,image.width,image.height)
        cutouts.set(material,cutout)
      }
      const width=tile*(.55+chance*1.1),height=width*image.height/image.width
      const x=(col+.5)*tile,y=row*tile+height*.35+1
      ctx.save()
      ctx.shadowColor='rgba(6,16,20,.30)';ctx.shadowOffsetY=1;ctx.shadowBlur=1.5
      ctx.drawImage(cutout,x-width/2,y-height/2,width,height)
      ctx.restore()
      actors.push({id:'ledge-'+col+'-'+row,material,x,y,radius:width/2,width,height})
    }
  }
  return actors
}

/** Paint distant architecture and continuous near rock once per terrain change.
 * Color and packed relief maps use the same 768-world-unit repeat. */
export function cavernSurface(scene:PhaserAPI.Scene,key:string,rows:readonly string[],size:number,
  region:Region,origin?:Point){
  const width=rows[0].length*size,height=rows.length*size,palette=palettes[region]
  const texture=scene.textures.createCanvas(key,width,height)!
  // The distant flooded mine moves behind the collision plane as the camera
  // tracks the hook. The atmospheric grade separates the old mine from the near walls.
  const backKey=key+'-distance'
  const distant=scene.textures.createCanvas(backKey,width,height)!
  let ctx=distant.getContext()
  ctx.setTransform(distant.width/width,0,0,distant.height/height,0,0)
  ctx.fillStyle=palette.water;ctx.fillRect(0,0,width,height)
  const picture=scene.textures.exists('cinematic-backdrop') ? scene.textures.get('cinematic-backdrop').getSourceImage() : undefined
  if(picture){
    // An unbroken image plane across the chart maintains the same distant
    // vanishing points as the camera passes through branch openings.
    ctx.drawImage(picture as CanvasImageSource,-2,-2,width+4,height+4)
    ctx.fillStyle='rgba(6,30,34,.21)';ctx.fillRect(0,0,width,height)
  }
  const shade=ctx.createLinearGradient(0,0,0,height)
  shade.addColorStop(0,'rgba(7,40,40,.02)');shade.addColorStop(.65,'rgba(4,23,35,.12)');shade.addColorStop(1,'rgba(5,15,26,.32)')
  ctx.fillStyle=shade;ctx.fillRect(0,0,width,height)
  // Water attenuates fine contrast at the rear of the mine.
  ctx.fillStyle=({verge:'rgba(26,64,68,.11)',hollow:'rgba(42,52,72,.10)',ossuary:'rgba(59,69,69,.12)',veil:'rgba(29,51,73,.13)'})[region]
  ctx.fillRect(0,0,width,height)
  const silt=ctx.createLinearGradient(0,height*.56,0,height*.98)
  silt.addColorStop(0,'rgba(23,63,68,0)');silt.addColorStop(.72,'rgba(35,80,80,.21)')
  silt.addColorStop(1,'rgba(38,78,81,.36)')
  ctx.fillStyle=silt;ctx.fillRect(0,0,width,height)
  distant.refresh()
  const far=scene.add.image(0,0,backKey).setOrigin(0).setDisplaySize(width,height).setDepth(-2)
  const field=cavernRelief(rows,size)
  const {mask,bevel}=geologicalMask(field)
  const foreground=document.createElement('canvas')
  foreground.width=width;foreground.height=height
  ctx=foreground.getContext('2d')!
  ctx.fillStyle=palette.rock;ctx.fillRect(0,0,width,height)
  const stone=scene.textures.exists('shale-albedo') ? scene.textures.get('shale-albedo').getSourceImage() : undefined
  if(stone){
    const pattern=ctx.createPattern(stone as CanvasImageSource,'repeat')
    if(pattern){pattern.setTransform(new DOMMatrix().scale(768/(stone as HTMLImageElement).width))
      ctx.fillStyle=pattern;ctx.fillRect(0,0,width,height)}
  }
  ctx.globalCompositeOperation='multiply'
  ctx.fillStyle=({verge:'#b1bdb3',hollow:'#b1a6bb',ossuary:'#cec8b4',veil:'#94b0c2'})[region]
  ctx.fillRect(0,0,width,height)
  ctx.globalCompositeOperation='source-over'
  const attenuation=ctx.createLinearGradient(0,0,width,height)
  attenuation.addColorStop(0,'rgba(8,23,25,.20)');attenuation.addColorStop(.54,'rgba(5,18,22,.34)')
  attenuation.addColorStop(1,'rgba(8,20,28,.39)')
  ctx.fillStyle=attenuation;ctx.fillRect(0,0,width,height)
  ctx.drawImage(bevel,0,0,width,height)
  ctx.globalCompositeOperation='destination-in'
  ctx.drawImage(mask,0,0,width,height)
  ctx=texture.getContext()
  // Fine silt hangs above the deepest upward-facing ledges. Its irregular
  // thickness separates distant masonry from the solid foreground floor.
  const siltLayer=document.createElement('canvas')
  siltLayer.width=field.width;siltLayer.height=field.height
  const haze=siltLayer.getContext('2d')!,color=haze.createImageData(field.width,field.height)
  for(let x=0;x<field.width;x++){
    let floor=Infinity
    for(let y=field.height-1;y>field.height*.7;y--){
      const i=y*field.width+x
      if(field.bytes[i]>=128){floor=y;continue}
      const thickness=4+1.4*Math.sin(x*.063)+Math.sin(x*.15+y*.095)
      const amount=Math.exp(-(floor-y)/thickness)
      if(amount<.02)continue
      color.data.set([72,126,122,Math.round(125*amount)],i*4)
    }
  }
  haze.putImageData(color,0,0);ctx.drawImage(siltLayer,0,0,width,height)
  ctx.save()
  ctx.shadowColor='rgba(5,29,34,.40)';ctx.shadowBlur=12;ctx.shadowOffsetX=3;ctx.shadowOffsetY=5
  ctx.drawImage(foreground,0,0)
  ctx.restore()
  if(origin && scene.textures.exists('prop-winch')){
    const art=scene.textures.get('prop-winch').getSourceImage() as HTMLImageElement
    const w=146,h=w*art.height/art.width
    // The spool sits directly above the simulated chain's winch position.
    const left=origin.x-w/2,top=origin.y-h*.72
    ctx.save();ctx.shadowColor='rgba(3,11,14,.82)';ctx.shadowBlur=4;ctx.shadowOffsetY=2
    ctx.drawImage(art,left,top,w,h);ctx.restore()
    stroke(ctx,[{x:origin.x,y:top+h*.60},{x:origin.x,y:origin.y+1}],'#968771',1.35)
  }
  const growth=dressLedges(ctx,scene,rows,size)
  texture.refresh()
  const stonePlane=scene.add.image(0,0,key).setOrigin(0).setDepth(-1)
  return {
    growth,track(reduced:boolean){far.setScrollFactor(reduced?1:.94)},
    destroy(){stonePlane.destroy();far.destroy();scene.textures.remove(backKey)}
  }
}
