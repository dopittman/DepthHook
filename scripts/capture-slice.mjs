import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { serve } from './serve.mjs'

const output=path.resolve('packages/media')
await mkdir(output,{recursive:true})
const server=await serve()
let browser
try {
  browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
  const context=await browser.newContext({viewport:{width:1280,height:720},recordVideo:{dir:output,size:{width:1280,height:720}}})
  const page=await context.newPage(), video=page.video()
  await page.goto('http://127.0.0.1:'+server.address().port+'/?seed=42')
  const enabled=id=>page.locator('#'+id+':enabled')
  await page.locator('#survey-action:enabled').waitFor()
  await page.screenshot({path:path.join(output,'surface.png')})
  await enabled('survey-action').click()
  await page.locator('#survey-panel[data-view="preview"]').waitFor()
  await page.screenshot({path:path.join(output,'contract.png')})
  await enabled('survey-action').click()
  await page.locator('#dive-guide:enabled').selectOption('wisp')
  await enabled('dive-travel').click()
  await page.waitForFunction(()=>window.gravehookDive?.snapshot().phase==='latched')
  await page.locator('#dive-stage').scrollIntoViewIfNeeded()
  await page.screenshot({path:path.join(output,'verge-latch.png')})
  await page.locator('#dive-stage').focus()
  await page.keyboard.down('Space')
  await page.locator('#survey-panel[data-view="breach"]').waitFor()
  await page.keyboard.up('Space')
  await page.screenshot({path:path.join(output,'breach.png')})
  await enabled('survey-action').click()
  await enabled('survey-equip').click()
  await page.waitForFunction(()=>document.querySelector('#survey-equip').textContent.startsWith('Unequip'))
  await page.screenshot({path:path.join(output,'fitted-winch.png')})
  const trace=await page.evaluate(()=>window.gravehookDive.trace())
  await writeFile(path.join(output,'first-haul.json'),JSON.stringify(trace))
  await context.close()
  await video.saveAs(path.join(output,'verge-first-haul.webm'))
  await video.delete()
  console.log('Recorded a live descent, bank and fitted first upgrade at '+output)
} finally {await browser?.close(); await new Promise(resolve=>server.close(resolve))}
