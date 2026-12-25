import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { diveDriver } from './dive-driver.mjs';
import { replayDive } from './dive-replay.mjs';

const server = await serve(), url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({ hasTouch: touch, reducedMotion: 'reduce',
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const { state, waitLive, saved, press, steerTo, view } = await diveDriver(page, touch);
    await page.clock.install();
    await page.goto(url);
    await page.locator('#survey-action:enabled').waitFor();
    // Start with the boss receipt. The remaining actions run through the normal controls.
    await page.evaluate(async () => {
      const m = await import('./contract.js'), store = (await import('./profile-store.js')).createProfileStore();
      const current = (await store.load()).profile;
      let next = m.beginSurvey(current, 42);
      next = m.settleSurvey(next, next.survey.attemptId, 'hauled', 'chain-eater', 100);
      await store.save(current, m.lockSurveyEquipment(next));
    });
    await page.reload();
    await waitLive();
    async function enterFork() {
      await steerTo({ x: 408, y: 248 }, s => s.hook.y > 230);
      await steerTo({ x: 360, y: 267 }, s => Math.abs(s.hook.x - 360) < 8 && s.hook.y > 256);
    }
    await enterFork();
    await press('dive-jaw');
    await page.clock.runFor(180);
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).chase?.grateAfterHauls === 1);
    const glimpse = await saved();
    assert.deepEqual(glimpse.chase.sighting, { surveyId: glimpse.survey.id, attempt: 2 });
    assert.equal(glimpse.rewards.length, 1);
    await page.reload();
    await waitLive();
    assert.equal((await state()).chaseItems.eel, 'sighted');
    assert.equal((await state()).chaseItems.grateOpen, true);
    assert.ok(!(await state()).targets.some(t => t.id === 'white-eel'));
    await press('dive-release');
    await page.clock.runFor(150);
    await view('failure');
    await press('survey-action');
    await waitLive();
    assert.equal((await state()).chaseItems.eel, 'returning');
    await enterFork();
    await steerTo({ x: 360, y: 409 }, s => s.phase === 'latched');
    assert.equal((await state()).contact.targetId, 'white-eel');
    const toggle = page.locator('#dive-toggle');
    if (!await toggle.isVisible()) await page.locator('details:has(#dive-toggle) > summary').click();
    await toggle.check();
    let pulling = false;
    for (let i = 0; i < 300 && (await state()).phase !== 'hauled'; i++) {
      const s = await state();
      assert.ok(s.phase === 'latched' || s.phase === 'reeling');
      const hold = !s.threat && s.capture.tension < (pulling ? 66 : 20);
      if (hold !== pulling) {
        await press('dive-reel');
        pulling = hold;
      }
      await page.clock.runFor(150);
    }
    await view('breach');
    const trace = await page.evaluate(() => window.gravehookDive.trace());
    for (const fps of [30, 60]) assert.deepEqual(replayDive({ ...trace, expectedEvents: trace.events }, fps), trace.snapshot);
    const banked = await saved();
    assert.equal(banked.rewards.filter(r => r.item.provenance.targetId === 'white-eel').length, 1);
    await press('survey-retreat');
    await view('workshop');
    const candle = page.locator('#fit-candle');
    if (touch) await candle.tap(); else await candle.press('Space');
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).chase.candleFitted);
    await page.reload();
    await view('workshop');
    await page.locator('#fit-candle:enabled:visible').waitFor();
    assert.ok(await candle.isChecked());
    assert.deepEqual((await saved()).rewards, banked.rewards);
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' opened the fork grate, persisted a sighting, hauled the White Eel on a later excursion, fitted its candle and reloaded the same rewards.');
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
