import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'
import { vergeModels, regionalModels } from '../dist/creature-sprites.js'

const server = await serve()
let browser
try {
  browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'no-preference'})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    window.sceneGames = []
    let lib
    Object.defineProperty(window,'Phaser',{configurable:true,get:()=>lib,set(value) {
      if (value===lib) return
      lib = value
      const Original = lib.Game
      lib.Game = class extends Original { constructor(config) { super(config); window.sceneGames.push(this) } }
    }})
  })
  await page.clock.install()
  await page.goto('http://127.0.0.1:'+server.address().port+'/?mode=practice&seed=42')
  await page.waitForFunction(()=>window.gravehookDive?.snapshot().targets.some(t=>t.swim))
  await page.clock.pauseAt(await page.evaluate(()=>new Date(Date.now()+1200).toISOString()))
  async function seen(key, region=false) {
    return page.evaluate(({key,region})=>{
      const game = region ? sceneGames.at(-1) : sceneGames[0]
      const image = game?.scene.scenes[0]?.children.getByName(key)
      const snapshot = region ? window.regionTest.snapshot() : gravehookDive.snapshot()
      const body = key.startsWith('school-') ? snapshot.school[Number(key.slice(7))] : snapshot.targets.find(t=>t.id===key)
      return image && body ? {frame:Number(image.frame.name),model:image.texture.key,visible:image.visible,
        gap:Math.hypot(image.x-body.x,image.y-body.y),heading:body.swim?.heading,x:body.x,y:body.y} : null
    },{key,region})
  }
  for (const target of ['wisp','gutfin','shardback','chain-eater']) {
    const displayed = await seen(target)
    assert.equal(displayed.model,'creature-'+target)
    assert.equal(Math.floor(displayed.frame/8),displayed.heading)
    assert.ok(displayed.gap<6)
  }
  const frames = new Set(), headings = new Set()
  const start = await seen('wisp')
  for(let i=0;i<48;i++) {
    await page.clock.runFor(120)
    const row = await seen('wisp')
    frames.add(row.frame%8); headings.add(row.heading)
  }
  const end = await seen('wisp')
  assert.ok(frames.size>=6 && headings.size>=2,'live Wisp animates and turns')
  assert.ok(Math.hypot(start.x-end.x,start.y-end.y)>1,'live Wisp swims')
  for(const [order,key] of [['herd','school-0'],['mawspawn','mawspawn'],['ossuary-bargain','salt-witness'],
    ['ossuary-saint','ossuary-saint'],['veil-leviathan','hollow-leviathan']]) {
    await page.evaluate(async order=>{
      window.regionTest?.dispose()
      const host = document.querySelector('#region-test') ?? document.body.appendChild(document.createElement('div'))
      host.id='region-test'; host.style.cssText='position:fixed;inset:0;width:390px;height:600px;z-index:999'
      const {mountExpeditionScene} = await import('./expedition-scene.js')
      window.regionTest=mountExpeditionScene(host,{seed:42,order},()=>{},()=>{},()=>{})
    },order)
    for(let i=0;i<80 && !(await seen(key,true));i++) await page.clock.runFor(50)
    const before = await seen(key,true)
    assert.ok(before?.visible,order+' creature mounted')
    assert.equal(before.model,'creature-'+(order==='herd'?'bell-jellies':key))
    const strokes = new Set()
    for(let i=0;i<22;i++) {
      await page.clock.runFor(150)
      const row = await seen(key,true)
      assert.equal(Math.floor(row.frame/8),row.heading,order+' atlas heading')
      assert.ok(row.gap<8,order+' sprite stays on the simulation body')
      strokes.add(row.frame%8)
    }
    assert.ok(strokes.size>=4,order+' animated body')
  }
  const ids=[...vergeModels,...regionalModels]
  const inspected = await page.evaluate(async ids=>{
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const results=[]
    for(const id of ids){
      const image=new Image()
      image.src='./creature-'+id+'.webp'; await image.decode()
      const hashes=new Set(), coverage=[]
      for(let i=0;i<64;i++){
        ctx.clearRect(0,0,128,128)
        ctx.drawImage(image,(i%8)*128,Math.floor(i/8)*128,128,128,0,0,128,128)
        const {data}=ctx.getImageData(0,0,128,128)
        let solid=0, hash=2166136261
        for(let p=0;p<data.length;p+=4) {
          if(data[p+3]>96) solid++
          hash=Math.imul(hash^(data[p]+data[p+1]*3+data[p+2]*7+data[p+3]*11),16777619)
        }
        hashes.add(hash);coverage.push(solid)
      }
      results.push({id,w:image.width,h:image.height,unique:hashes.size,min:Math.min(...coverage),max:Math.max(...coverage)})
    }
    return results
  },ids)
  for(const row of inspected){
    assert.equal(row.w,1024);assert.equal(row.h,1024)
    assert.equal(row.unique,64,row.id+' distinct poses')
    assert.ok(row.min>80 && row.max<128*128*.85,row.id+' transparent modeled silhouette')
  }
  assert.deepEqual(errors,[])
  console.log(ids.length+' modeled actors × 8 headings × 8 stroke poses. Live portrait Phaser verified movement, facing and articulation in the Verge and five regional encounters.')
} finally {
  await browser?.close()
  await new Promise(resolve=>server.close(resolve))
}
