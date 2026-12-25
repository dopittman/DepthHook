import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { oddaRubble } from '../dist/town.js'
import { diveDriver } from './dive-driver.mjs'
import { replayDive } from './dive-replay.mjs'
import { serve } from './serve.mjs'

const server = await serve()
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  for (const touch of [false, true]) {
    const page = await browser.newPage({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(8000)
    await page.clock.install()
    const { state, saved, view, press, waitLive, steerTo } = await diveDriver(page, touch)
    const click = locator => touch ? locator.tap() : locator.press('Enter')
    const waitSave = () => page.locator('#survey-action:enabled').waitFor({state:'attached'})
    await page.goto('http://127.0.0.1:' + server.address().port + '/?seed=42')
    await page.locator('#build-preset:enabled').waitFor()
    assert.ok(await page.locator('#craft-panel').isHidden())
    assert.ok(await page.locator('#town-rubble').isVisible())
    await click(page.getByText('Repeat catches', { exact: true }))
    await page.locator('#town-preference').selectOption('nessa')
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek())?.town?.preference === 'nessa')
    await waitSave()
    await page.locator('#build-preset').selectOption('titan')
    await waitSave()
    await press('survey-action')
    await view('preview')
    await page.locator('#survey-order').selectOption('quick')
    await press('survey-action')
    await waitLive()

    assert.ok(!(await saved()).town.rescuedOn)
    // Aim at the center so the hook stays in range while it coasts to a stop.
    await steerTo(oddaRubble, s => s.rescue?.nearby && Math.hypot(s.hook.x - oddaRubble.x, s.hook.y - oddaRubble.y) < oddaRubble.radius / 2)
    await page.clock.runFor(150)
    assert.ok((await state()).rescue?.nearby, 'hook settled beside Odda')
    await press('dive-rescue')
    for (let frame = 0; frame < 30 && !(await state()).rescue?.carrying; frame++) await page.clock.runFor(40)
    const pickup = await page.evaluate(() => window.gravehookDive.trace())
    assert.ok(pickup.snapshot.rescue?.carrying, 'Missing rescue pickup: ' + JSON.stringify({
      hook: pickup.snapshot.hook, tick: pickup.endTick, inputs: pickup.commands.slice(-3), events: pickup.events.slice(-3),
    }))
    assert.equal(pickup.events.filter(event => event.type === 'rescue-started').length, 1)
    await steerTo({ x:408, y:72 }, s => s.rescue?.arrived)
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek())?.town?.rescuedOn)
    const trace = await page.evaluate(() => window.gravehookDive.trace())
    for (const fps of [30, 60]) assert.deepEqual(replayDive({ ...trace, expectedEvents: trace.events }, fps), trace.snapshot)
    await page.reload()
    await waitLive()
    assert.equal((await state()).rescue, undefined)
    await press('dive-release')
    await page.clock.runFor(150)
    await view('failure')
    assert.match(await page.locator('#town-return').innerText(), /Return 1.*Empty hook/)
    await press('survey-action')
    await waitLive()

    async function bankWisp() {
      await page.locator('#dive-guide').selectOption('wisp')
      await press('dive-travel')
      await page.clock.runFor(4200)
      assert.equal((await state()).contact?.targetId, 'wisp')
      if (!await page.locator('#dive-toggle').isChecked()) {
        const settings = page.locator('details:has(#dive-toggle)').last()
        if (!await page.locator('#dive-toggle').isVisible()) await click(settings.locator(':scope > summary'))
        await page.locator('#dive-toggle').check()
        await waitSave()
      }
      await press('dive-reel')
      await page.clock.runFor(7500)
      await view('breach')
    }
    await bankWisp()
    assert.equal((await saved()).town.gifts.length, 0)
    await page.locator('#town-recipient').selectOption('ree')
    await press('town-give')
    await page.waitForFunction(() => document.querySelector('#town-choice').hidden)
    const gift = await saved()
    assert.equal(gift.town.gifts[0].to, 'ree')
    assert.deepEqual(gift.banked, gift.town.gifts.map(g => g.transactionId))
    await press('survey-workshop')
    await view('workshop')
    assert.ok(await page.locator('#craft-panel').isVisible())
    assert.ok(await page.locator('#town-odda').isVisible())
    await click(page.locator('#town-ree > summary'))
    assert.match(await page.locator('#town-ree').innerText(), /first fork/)
    await page.reload()
    await view('workshop')
    await page.locator('#survey-action:enabled').waitFor()
    assert.equal((await saved()).rewards[0].item.id, gift.rewards[0].item.id)
    await press('survey-action')
    await view('preview')
    await page.locator('#survey-order').selectOption('quick')
    await press('survey-action')
    await waitLive()
    await bankWisp()
    const repeat = await saved()
    assert.deepEqual(repeat.town.gifts.map(g => g.to), ['ree','nessa'])
    assert.equal(repeat.rewards.length, 2)
    assert.ok(await page.locator('#town-choice').isHidden())
    assert.deepEqual(errors, [])
    console.log((touch ? 'Portrait touch' : 'Keyboard') + ' · escorted Odda, opened forge, returned empty, assigned first Wisp, then sold repeat on standing order.')
    await page.close()
  }
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
