import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { mkdir, readFile, writeFile, mkdtemp, unlink, rmdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { serve } from './serve.mjs'
import assert from 'node:assert/strict'

const label = process.argv[2] ?? 'after'
const out='packages/render-review'
const baseline='Docs/Rendering'
await mkdir(out,{recursive:true})
const server=await serve(), base='http://127.0.0.1:'+server.address().port
const metal=process.env.GRAVEHOOK_METAL==='1'
const browser=await chromium.launch({channel:metal?'chrome':undefined,headless:!metal,args:[metal?'--use-angle=metal':'--enable-unsafe-swiftshader']})
const movie=process.env.GRAVEHOOK_REVIEW_MOTION==='1'
const videoDir=movie?await mkdtemp(join(tmpdir(),'gravehook-film-')):undefined
const errors=[]
try {
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true,
    recordVideo:movie?{dir:videoDir,size:{width:390,height:844}}:undefined})
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/review.html*',r=>r.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="./dive.css"><script type="importmap">{"imports":{"@dimforge/rapier2d-compat":"./rapier-vendor.js"}}</script><div id="dive-stage" style="width:370px;height:430px;position:relative;margin:10px"></div>`}))
  await page.goto(base+'/review.html?'+(process.env.GRAVEHOOK_REVIEW_QUERY??''))
  await page.evaluate(async()=>{
    const {mountDive,interpolateDive}=await import('./dive-renderer.js')
    const {createDiveRun}=await import('./dive.js')
    const {diveRecordings}=await import('./dive-fixture.js')
    const {createDiveChain}=await import('./underwater.js')
    const renderer=await mountDive(document.querySelector('#dive-stage'))
    window.swim=async(fps,id,from)=>{
      const rec=diveRecordings.find(r=>r.id===id)
      const run=createDiveRun(rec.seed,rec.commands,rec.tuning,rec.version),chain=createDiveChain()
      let state=run.snapshot(),previous=state
      chain.advance(state,false)
      while(state.tick<from){previous=state;state=run.advance(1000/30);chain.advance(state,false)}
      const start=performance.now()
      for(let count=1;count<=(rec.endTick-from)*fps/30;count++){
        while(performance.now()<start+count*1000/fps-2)await new Promise(requestAnimationFrame)
        const tick=from+count*30/fps
        while(state.tick<Math.floor(tick)){
          previous=state;state=run.advance(1000/30);chain.advance(state,false)
        }
        const alpha=tick%1
        const pose=state.phase==='hauled'?state:interpolateDive(previous,state,alpha)
        renderer.draw(pose,false,undefined,chain.frame(pose.hook,previous.phase!==state.phase?1:alpha))
      }
      const result={snapshot:state,events:run.events()}
      run.dispose()
      return result
    }
    window.pose=async(id,tick)=>{
      const rec=diveRecordings.find(r=>r.id===id),run=createDiveRun(rec.seed,rec.commands,rec.tuning,rec.version)
      const chain=createDiveChain()
      let s=run.snapshot(),p=chain.advance(s,false)
      for (let i=0;i<tick;i++) {s=run.advance(1000/30);p=chain.advance(s,false)}
      renderer.draw(s,false,undefined,p)
      const canvas=document.querySelector('#dive-stage canvas')
      if(canvas.dataset.lighting==='webgl2-hdr'){
        for(let i=0;i<180 && (!canvas.dataset.lightingReady||Number(canvas.dataset.lightingPending)>0);i++)await new Promise(requestAnimationFrame)
        if(!canvas.dataset.lightingReady||Number(canvas.dataset.lightingPending)>0)throw Error('Environment failed to load: '+canvas.dataset.lightingAssetError)
      }
      for(let i=0;i<8;i++){renderer.draw(s,false,undefined,p);await new Promise(requestAnimationFrame)}
      if(canvas.dataset.lightingAssetError||canvas.dataset.lightingError)throw Error(canvas.dataset.lightingAssetError||canvas.dataset.lightingError)
      run.dispose()
      return {tick:s.tick,hook:s.hook,phase:s.phase,targets:s.targets.map(t=>({id:t.id,x:t.x,y:t.y})),
        center:renderer.worldToScreen(s.hook)}
    }
  })
  const stage=page.locator('#dive-stage'), meta={}
  for(const [name,id,tick] of [['wisp','verge-swimming-wisp-v3',39],['gutfin','verge-left-fork-v2',95],['maw','verge-deep-room-v2',212]]){
    meta[name]=await page.evaluate(([id,t])=>window.pose(id,t),[id,tick])
    await stage.screenshot({path:out+'/'+label+'-'+name+'.png'})
  }
  if(label!=='before')assert.deepEqual(meta,JSON.parse(await readFile(baseline+'/before.json','utf8')))
  await writeFile(out+'/'+label+'.json',JSON.stringify(meta,null,2))
  const info=await stage.locator('canvas').first().evaluate(canvas=>({...canvas.dataset}))
  await writeFile(out+'/'+label+'-renderer.json',JSON.stringify(info,null,2))
  if(label!=='before'){
    const args=['-hide_banner','-loglevel','error','-y']
    for(const version of ['before',label])for(const name of ['wisp','gutfin','maw'])args.push('-i',(version==='before'?baseline:out)+'/'+version+'-'+name+'.png')
    const scaled=Array.from({length:6},(_,i)=>'['+i+':v]scale=370:430:flags=lanczos[c'+i+']')
    const stack='[c0][c1][c2][c3][c4][c5]xstack=inputs=6:layout=0_0|370_0|740_0|0_430|370_430|740_430'
    execFileSync('ffmpeg',[...args,'-filter_complex',[...scaled,stack].join(';'),'-frames:v','1',out+'/'+label+'-comparison.png'])
  }
  if(movie){
    let seconds=0
    for(const [id,from,expectedPhase] of [['verge-swimming-wisp-v3',0,'hauled'],['verge-left-fork-v2',35,'latched'],['verge-deep-room-v2',146,'latched']]){
      const before=await page.evaluate(([id,from])=>window.swim(30,id,from),[id,from])
      const after=await page.evaluate(([id,from])=>window.swim(60,id,from),[id,from])
      assert.deepEqual(after,before)
      assert.equal(after.snapshot.phase,expectedPhase)
      seconds+=2*(after.snapshot.tick-from)/30
      console.log(id,'30/60 schedules matched at tick',after.snapshot.tick)
    }
    const recording=page.video()
    await page.close()
    const raw=await recording.path()
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-sseof',String(-seconds),'-i',raw,'-vf','crop=370:430:10:10',
      '-pix_fmt','yuv420p','-movflags','+faststart',out+'/'+label+'-30-60.mp4'])
    await unlink(raw);await rmdir(videoDir)
  }
  console.log(label,info,JSON.stringify(meta.wisp),errors)
  assert.deepEqual(errors,[])
}finally{await browser.close();await new Promise(r=>server.close(r))}
