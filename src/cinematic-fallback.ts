import { alignCinematicOverlay, type CinematicFrame, type CinematicRenderer } from './cinematic-renderer.js'

// Relight only the transparent material surfaces. The color buffer and baked
// indirect-light artwork stay in Phaser, avoiding a second full-frame copy.
export function createCinematicFallback(source:HTMLCanvasElement):CinematicRenderer {
  const parent=source.parentElement
  if(parent && getComputedStyle(parent).position==='static')parent.style.position='relative'
  const shell=document.createElement('div')
  shell.dataset.cinematic='canvas'
  shell.setAttribute('aria-hidden','true')
  shell.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden'
  const canvas=document.createElement('canvas')
  canvas.style.cssText='width:100%;height:100%;display:block'
  shell.attachShadow({mode:'closed'}).append(canvas)
  source.after(shell)
  const disconnect=alignCinematicOverlay(source,shell)
  const ctx=canvas.getContext('2d')!
  const maps=new Map<string,HTMLCanvasElement|null>()
  let disposed=false
  function highlights(material:string) {
    if(maps.has(material))return maps.get(material)
    maps.set(material,null)
    const img=new Image()
    img.onload=()=>{
      if(disposed)return
      const sheet=document.createElement('canvas')
      const scale=Math.min(1,512/img.width)
      sheet.width=Math.round(img.width*scale);sheet.height=Math.round(img.height*scale)
      const c=sheet.getContext('2d')!
      c.drawImage(img,0,0,sheet.width,sheet.height)
      const pixels=c.getImageData(0,0,sheet.width,sheet.height),p=pixels.data
      for(let i=0;i<p.length;i+=4){
        const nx=p[i]/127.5-1,ny=p[i+1]/127.5-1
        const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny)),rough=p[i+2]/255
        const sheen=Math.pow(Math.max(0,nx*-.52+ny*.55+nz*.65),4+8*(1-rough))
        p[i]=219;p[i+1]=237;p[i+2]=212;p[i+3]*=.38*sheen
      }
      c.putImageData(pixels,0,0);maps.set(material,sheet)
    }
    img.src='./'+material+'-material.webp'
  }
  const pool=document.createElement('canvas')
  pool.width=pool.height=160
  const pc=pool.getContext('2d')!,g=pc.createRadialGradient(80,80,0,80,80,80)
  g.addColorStop(0,'rgba(255,218,147,.13)');g.addColorStop(.29,'rgba(226,193,129,.07)');g.addColorStop(1,'rgba(173,217,196,0)')
  pc.fillStyle=g;pc.fillRect(0,0,160,160)
  source.dataset.lightingReady='true'
  function render(f:CinematicFrame){
    const w=Math.max(1,source.clientWidth),h=Math.max(1,source.clientHeight)
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h)
    const sx=w/f.view.width,sy=h/f.view.height
    ctx.setTransform(sx,0,0,sy,-f.origin.x*sx,-f.origin.y*sy)
    ctx.drawImage(pool,f.light.x-72,f.light.y-72,144,144)
    for(const a of f.actors??[]){
      const material=a.material??a.id
      if(a.x+a.radius<f.origin.x||a.x-a.radius>f.origin.x+f.view.width||a.y+a.radius<f.origin.y||a.y-a.radius>f.origin.y+f.view.height)continue
      if(material==='bell'||material==='metal'||material==='stone')continue
      const map=highlights(material)
      if(!map)continue
      const atlas=material!=='hook'&&!material.startsWith('prop-'),side=atlas?8:1,index=a.frame??0
      const width=a.width??a.radius*2,height=a.height??width
      ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.rotation??0)
      ctx.drawImage(map,(index%side)*map.width/side,Math.floor(index/side)*map.height/side,map.width/side,map.height/side,
        -width*(a.pivotX??.5),-height*(a.pivotY??.5),width,height);ctx.restore()
    }
  }
  return {render,dispose(){disposed=true;disconnect();maps.clear();shell.remove()}}
}
