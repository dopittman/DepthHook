import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { diveDriver } from './dive-driver.mjs';
import { replayDive } from './dive-replay.mjs';

const server = await serve();
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({ hasTouch: touch, reducedMotion: 'reduce',
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const { state, waitLive, press, steerTo, saved } = await diveDriver(page, touch);
    await page.clock.install();
    await page.goto(url);
    await page.locator('#survey-action:enabled').waitFor();
    await page.evaluate(async () => {
      const model = await import('./contract.js');
      const store = (await import('./profile-store.js')).createProfileStore();
      const current = (await store.load()).profile;
      let p = current;
      for (let i = 0; i < 5; i++) {
        p = model.beginSurvey(p, 100 + i, undefined, 'standard', 'town', 'quick');
        p = model.settleSurvey(p, p.survey.attemptId, 'hauled', 'wisp', 100);
      }
      await store.save(current, model.beginSurvey(p, 42, undefined, 'standard', 'town', 'quick'));
    });
    await page.reload();
    await waitLive();
    assert.ok(!await page.locator('#dive-assist').isVisible());
    await page.clock.runFor(150);
    assert.equal((await state()).length, 0);
    await steerTo({ x: 408, y: 235 }, s => s.hook.y > 218);
    await steerTo({ x: 312, y: 216 }, s => s.phase === 'latched');
    const traces = () => page.evaluate(() => window.gravehookDive.trace());
    assert.ok((await traces()).commands.every(c => c.type === 'steer'));
    await page.clock.runFor(150);
    assert.equal((await state()).phase, 'latched');
    await press('dive-assist');
    await page.clock.runFor(300);
    assert.equal((await state()).phase, 'reeling');
    const stage = page.locator('#dive-stage');
    if (touch) { await stage.tap(); }
    else { await stage.focus(); await page.keyboard.down('Space'); await page.clock.runFor(80); await page.keyboard.up('Space'); }
    assert.equal(await page.locator('#dive-assist').getAttribute('aria-pressed'), 'false');
    await page.clock.runFor(200);
    assert.equal((await state()).phase, 'latched');
    await press('dive-assist');
    let relieved = false;
    for (let i = 0; i < 160 && (await state()).phase !== 'hauled'; i++) {
      await page.clock.runFor(100);
      if ((await page.locator('#dive-assist-status').textContent()).includes('Relieving tension')) relieved = true;
    }
    assert.ok(relieved);
    assert.equal((await state()).phase, 'hauled');
    await page.locator('#survey-panel[data-view="breach"]').waitFor();
    const trace = await traces();
    for (const fps of [30, 60]) assert.deepEqual(replayDive({ ...trace, expectedEvents: trace.events }, fps), trace.snapshot);
    const p = await saved();
    assert.equal(p.rewards.length, 6);
    assert.equal(p.survey.captures.length, 1);
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' manually latched a mastered Wisp, overrode assist, saw tension relief and banked one replayable haul.');
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
