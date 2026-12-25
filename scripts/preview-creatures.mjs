import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'

const roster = [
  ['wisp','Drift Wisp'],['ember-wisp','Ember Wisp'],['gutfin','Gutfin'],['white-eel','White Eel'],
  ['shardback','Shardback'],['chain-eater','Chain-Eater'],['bell-jellies','Bell Jelly'],['brood','Mawspawn Brood'],
  ['mawspawn','Abyssal Mawspawn'],['salt-witness','Salt Witness'],['ossuary-saint','Ossuary Saint'],['hollow-leviathan','Hollow Leviathan']
]
const server=await serve()
let browser, encoder
try {
  browser=await chromium.launch()
  const page=await browser.newPage()
  await page.route('**/turntable.html',route=>route.fulfill({contentType:'text/html',body:'<canvas width="1024" height="672"></canvas>'}))
  await page.goto('http://127.0.0.1:'+server.address().port+'/turntable.html')
  await page.evaluate(async roster=>{
    const models=await Promise.all(roster.map(async ([id,name])=>{
      const image=new Image(); image.src='./creature-'+id+'.webp';await image.decode();return {image,name}
    }))
    const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d')
    const speeds=[.76,1.1,1.4,1.25,.7,1.05,.86,1.45,.92,.58,.65,.8]
    window.paint = frame=>{
      const time=frame/24
      ctx.fillStyle='#132525';ctx.fillRect(0,0,1024,672)
      for(let i=0;i<models.length;i++){
        const {image,name}=models[i], col=i%4,row=Math.floor(i/4)
        const x=col*256+128, y=row*224+99
        const heading=Math.floor(time)%8, phase=Math.floor(time*8*speeds[i]+i*1.35)%8
        const shade=ctx.createRadialGradient(x,y,8,x,y,142)
        shade.addColorStop(0,'#334843');shade.addColorStop(1,'#172929')
        ctx.fillStyle=shade;ctx.fillRect(col*256+2,row*224+2,252,220)
        const size=158
        ctx.drawImage(image,phase*128,heading*128,128,128,x-size/2,y-size/2,size,size)
        ctx.fillStyle='#e4d7bb';ctx.font='22px Georgia';ctx.textAlign='center';ctx.fillText(name,x,row*224+197)
      }
      return canvas.toDataURL('image/png').split(',')[1]
    }
  },roster)
  await mkdir('packages/media',{recursive:true})
  encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-i','pipe:0','-c:v','libx264',
    '-preset','fast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','packages/media/creature-swims.mp4'],{stdio:['pipe','ignore','inherit']})
  const finished=once(encoder,'close')
  for(let frame=0;frame<192;frame++){
    const bytes=Buffer.from(await page.evaluate(i=>window.paint(i),frame),'base64')
    if(!encoder.stdin.write(bytes)) await once(encoder.stdin,'drain')
  }
  encoder.stdin.end()
  if((await finished)[0]!==0) throw new Error('Unable to encode turntable')
  encoder=undefined
}finally{
  encoder?.kill()
  await browser?.close()
  await new Promise(resolve=>server.close(resolve))
}
