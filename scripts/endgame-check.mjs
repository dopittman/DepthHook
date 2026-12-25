import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'

const server = await serve()
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  for (const portrait of [false, true]) {
    const page = await browser.newPage({ viewport: portrait ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: portrait })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.clock.install({ time: new Date('2025-01-01T00:00:00Z') })
    await page.goto('http://127.0.0.1:' + server.address().port + '/?seed=42')
    await page.locator('#survey-action:enabled').waitFor({ state: 'attached' })
    await page.evaluate(async () => {
      const domain = await import('./contract.js'), campaign = await import('./expedition-profile.js')
      const store = (await import('./profile-store.js')).createProfileStore()
      let p = (await store.load()).profile
      for (let i = 0; i < 5; i++) {
        p = domain.beginSurvey(p, 42 + i, undefined, 'standard', 'town', 'quick')
        p = domain.lockSurveyEquipment(p)
        p = domain.discoverMooring(p, p.survey.attemptId)
        p = domain.settleSurvey(p, p.survey.attemptId, 'hauled', 'wisp', 100)
      }
      p = domain.beginSurvey(p, 99)
      p = domain.endSurvey(domain.settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 96))
      p = campaign.startExpedition(p, 'carry', 42)
      p = campaign.settleExpeditionEvent(p, p.campaign.active.id, { type: 'banked', targetId: 'reliquary' })
      p = campaign.startExpedition(p, 'herd', 43)
      p = campaign.settleExpeditionEvent(p, p.campaign.active.id, { type: 'mooring-reached' })
      p = campaign.settleExpeditionEvent(p, p.campaign.active.id, { type: 'banked', targetId: 'bell-jellies' })
      await store.importFile(p, await store.currentRevision())
    })
    await page.reload()
    const click = async selector => {
      const loc = page.locator(selector)
      if (portrait) await loc.tap()
      else await loc.press('Enter')
    }
    const saved = () => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().peek()))
    await click('#mooring-watch > summary')
    await page.locator('#line-count').fill('1')
    await click('#line-start')
    await page.waitForFunction(() => !document.querySelector('#line-map').hidden)
    for (let i = 0; i < 18 && !(await saved()).endgame?.jobs?.[0]?.stopped; i++) await page.clock.runFor(2500)
    const repeat = (await saved()).endgame.jobs[0]
    assert.equal(repeat.stopped?.reason, 'count', JSON.stringify({ repeat, status: await page.locator('#line-status').textContent(), errors }))
    await page.locator('#line-count').fill('8')
    await click('#line-offline')
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).endgame.jobs.at(-1).mode === 'offline')
    await page.clock.fastForward(21 * 60000)
    await page.evaluate(async () => { window.staleClaim = (await (await import('./profile-store.js')).createProfileStore().peek()) })
    await click('#line-claim')
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).endgame.jobs.at(-1).claimed)
    assert.equal(await page.evaluate(async () => {
      const d = await import('./mooring-jobs.js'), store = (await import('./profile-store.js')).createProfileStore()
      const p = window.staleClaim
      try { await store.save(p, d.claimMooringJob(p, p.endgame.jobs.at(-1).id)); return 'paid twice' } catch (e) { return e.constructor.name }
    }), 'StaleProfileError')
    assert.match(await page.locator('#line-status').innerText(), /2 Wisp filament.*6 XP/)
    await click('#abyssal-chart > summary')
    const map = page.locator('#anomaly-map')
    await map.scrollIntoViewIfNeeded()
    const bell = await map.evaluate(canvas => {
      const bounds = canvas.getBoundingClientRect(), scale = Math.min((canvas.width-36)/816,(canvas.height-36)/960)
      return {x: (canvas.width/2 + (552-408)*scale)*bounds.width/canvas.width, y: (canvas.height/2+(504-480)*scale)*bounds.height/canvas.height}
    })
    if (portrait) await map.tap({position:bell})
    else await map.click({position:bell})
    assert.equal(await page.locator('#chart-branch').inputValue(),'herd')
    assert.match(await map.getAttribute('aria-label'),/Bell Jellies selected.*Rib Landing discovered/)
    await page.locator('#chart-branch').selectOption('carry')
    await page.locator('#chart-rules input[value="brittle"]').check()
    await click('#chart-pin')
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).endgame.pin === 'carry')
    await click('#chart-launch')
    await page.locator('#hollow-stage').waitFor()
    const active = (await saved()).campaign.active
    assert.deepEqual(active.chart, ['brittle'])
    await page.reload()
    await page.locator('#hollow-stage').waitFor()
    assert.deepEqual((await saved()).campaign.active, active)
    await click('#hollow-retreat')
    await page.clock.runFor(400)
    await page.waitForFunction(async () => !(await (await import('./profile-store.js')).createProfileStore().peek()).campaign.active)
    assert.deepEqual(errors, [])
    console.log((portrait ? 'Portrait touch' : 'Keyboard') + ' · banked live repeat, claimed two measured catches once across stale writes, pinned and resumed a Brittle Relics order.')
    await page.close()
  }
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
