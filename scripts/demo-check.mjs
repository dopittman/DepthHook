import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {serve} from './serve.mjs'

const server=await serve()
let browser
try {
  browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true})
  const page=await context.newPage(), origin='http://127.0.0.1:'+server.address().port
  await page.goto(origin+'/demo.html?seed=42')
  await page.locator('#survey-action:enabled').click()
  await page.locator('#survey-panel[data-view="preview"]').waitFor()
  assert.equal(await page.locator('#survey-order').inputValue(),'quick')
  await page.locator('#survey-action:enabled').click()
  await page.locator('#dive-guide:enabled').selectOption('wisp')
  await page.locator('#dive-travel').click()
  await page.waitForFunction(()=>window.gravehookDive?.snapshot().phase==='latched')
  await page.locator('#dive-stage').focus()
  await page.keyboard.down('Space')
  await page.locator('#survey-panel[data-view="breach"]').waitFor()
  await page.keyboard.up('Space')
  await page.locator('#survey-action:enabled').click()
  await page.locator('#survey-equip:enabled').click()
  await page.waitForFunction(()=>document.querySelector('#survey-equip').textContent.startsWith('Unequip'))
  await page.locator('#survey-action:enabled').click()
  await page.locator('#survey-panel[data-view="workshop"]').waitFor()
  assert.equal(await page.locator('#survey-action').isHidden(),true)
  const demo=await page.evaluate(async()=>await (await import('./profile-store.js')).createProfileStore().exportFile())
  assert.equal(demo.rewards.length,1)
  await page.goto(origin+'/')
  await page.locator('#survey-action:enabled').waitFor()
  const full=await page.evaluate(async()=>await (await import('./profile-store.js')).createProfileStore().exportFile())
  assert.equal(full.rewards.length,0)
  await page.locator('#save-files summary').click()
  await page.locator('#save-files input[type=file]').setInputFiles({name:'demo.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(demo))})
  await page.locator('#save-files [data-apply]').click()
  await page.waitForFunction(async()=> (await (await import('./profile-store.js')).createProfileStore().peek())?.rewards.length===1)
  console.log('Demo ended after a Wisp haul, kept its first upgrade and transferred progress only after explicit import into the full game.')
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve))}
