import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'
import { hookFits } from '../dist/submerged-chain.js'
import { clearSegment } from '../dist/cavern.js'

const server = await serve()
let browser, encoder
try {
  browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
  const page = await browser.newPage({viewport:{width:1040,height:900}, reducedMotion:'no-preference'})
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.clock.install()
  await page.goto('http://127.0.0.1:' + server.address().port + '/?mode=practice&seed=42')
  const stage = page.locator('#dive-stage')
  await page.waitForFunction(() => window.gravehookDive?.chainPose())
  await stage.focus()
  await page.clock.pauseAt(await page.evaluate(() => new Date(Date.now()+1000).toISOString()))
  const artifact = process.env.GRAVEHOOK_CHAIN_PREVIEW
  if (artifact) {
    encoder = spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','15','-i','pipe:0',
      '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',artifact],{stdio:['pipe','ignore','inherit']})
  }
  async function motion(key, frames) {
    if (key) await page.keyboard.down(key)
    const samples = []
    for (let i=0;i<frames;i++) {
      await page.clock.runFor(67)
      const {state,pose} = await page.evaluate(() => ({
        state:window.gravehookDive.snapshot(),pose:window.gravehookDive.chainPose()
      }))
      const {chain} = pose
      const end = chain.at(-1)
      assert.deepEqual(chain[0],state.route[0])
      assert.ok(Math.hypot(end.x-state.hook.x,end.y-state.hook.y)<8,'eye tracks the moving hook')
      const clear = (a,b) => clearSegment(a,b,2.6,state.passage?.open,state.layoutSeed,state.chaseItems?.grateOpen)
      assert.ok(hookFits(end,pose.angle,clear),'brass hook crosses rock')
      let length = 0
      for (let j=1;j<chain.length;j++) {
        assert.ok(clearSegment(chain[j-1],chain[j],2.6,state.passage?.open,state.layoutSeed,state.chaseItems?.grateOpen),'material crosses rock')
        length += Math.hypot(chain[j].x-chain[j-1].x,chain[j].y-chain[j-1].y)
      }
      samples.push({chain,angle:pose.angle,length,slack:length-Math.hypot(end.x-chain[0].x,end.y-chain[0].y),state})
      if (encoder && !encoder.stdin.write(await stage.screenshot())) await once(encoder.stdin,'drain')
    }
    if (key) await page.keyboard.up(key)
    return samples
  }
  const down = await motion('ArrowDown',15)
  const stop = await motion(undefined,34)
  const up = await motion('ArrowUp',8)
  const settle = await motion(undefined,22)
  await motion('ArrowDown',10)
  await motion('ArrowRight',12)
  await motion('ArrowDown',15)
  assert.deepEqual(stop.at(-1).state.hook,stop.at(-8).state.hook,'stationary braked hook')
  assert.notDeepEqual(stop.at(-1).chain,stop.at(-8).chain,'stationary submerged links continue moving')
  assert.ok(up.at(-1).state.hook.y < stop.at(-1).state.hook.y-25,'unloaded hook retraces its descent')
  const paidSlack = down.at(-1).slack
  const reverseSlack = Math.max(...up.map(f=>f.slack),...settle.slice(0,5).map(f=>f.slack))
  assert.ok(reverseSlack>paidSlack+1,'coming back creates visible excess line: '+JSON.stringify({reverseSlack,paidSlack}))
  await page.reload()
  await page.waitForFunction(() => window.gravehookDive?.chainPose())
  await stage.focus()
  const floor = (await motion('ArrowDown',40)).at(-1)
  assert.ok(floor.state.hook.y > 282 && floor.state.hook.y < 284,'reached the central island floor')
  assert.ok(Math.abs(floor.angle)>1,'hook pivots to rest on the floor')
  await page.locator('#dive-guide').selectOption('wisp')
  await page.locator('#dive-travel').press('Enter')
  const latch = (await motion(undefined,40)).at(-1)
  assert.equal(latch.state.phase,'latched')
  await stage.focus()
  const haul = await motion('Space',25)
  assert.ok(haul.some(f=>f.state.phase==='reeling'),'reeled a hooked Wisp')
  const retrieving = haul.filter(f=>f.state.phase==='reeling').at(-1)
  assert.ok(retrieving.length < latch.length-5,'loaded chain came back up')
  assert.ok(retrieving.length < retrieving.state.length+7,'loaded chain took up slack')
  if (encoder) {
    const finished = once(encoder,'close')
    encoder.stdin.end()
    assert.equal((await finished)[0],0)
    encoder = undefined
  }
  assert.deepEqual(errors,[])
  console.log('In Phaser, straight descent had '+paidSlack.toFixed(1)+' units of excess line. Reversing in the same viewport produced '+reverseSlack.toFixed(1)+'. Idle links moved around a stationary eye and every sampled link cleared rock.')
} finally {
  encoder?.kill()
  await browser?.close()
  await new Promise(resolve=>server.close(resolve))
}
