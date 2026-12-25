import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { emberWisp, verge, vergeMooring } from '../dist/cavern.js';
import { replayDive } from './dive-replay.mjs';
import { diveDriver } from './dive-driver.mjs';
import { serve } from './serve.mjs';

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.clock.install();
    const { state, saved, view, press, waitLive, steerTo } = await diveDriver(page, touch);

    async function haulToLanding(testWear = false) {
      let pulling = false;
      for (let i = 0; i < 130; i++) {
        const s = await state();
        if (s.phase === 'hauled') break;
        assert.ok(['latched', 'reeling'].includes(s.phase), s.phase);
        const shouldPull = (testWear && s.integrity > 88) || (pulling ? s.capture.tension < 65 : s.capture.tension < 18);
        if (pulling !== shouldPull) { await press('dive-reel'); pulling = shouldPull; }
        await page.clock.runFor(400);
      }
      await view('breach');
    }

    await page.goto('http://127.0.0.1:' + server.address().port + '/?seed=42');
    await press('survey-action');
    await view('preview');
    const start = page.locator('#survey-start');
    assert.ok(await start.isDisabled() || !await start.isVisible(), 'the Bell is unavailable before discovery');
    await page.locator('#dive-loadout summary').click();
    await page.locator('#dive-hook').selectOption('piercing-hook');
    await press('survey-action');
    await waitLive();
    await steerTo({ x: verge.origin.x, y: 243 }, s => s.hook.y > 225);
    if (touch) {
      await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function(value, key) {
          if (key === 'backup') {
            IDBObjectStore.prototype.put = put;
            throw new DOMException('Interrupted landing checkpoint', 'QuotaExceededError');
          }
          return put.call(this, value, key);
        };
      });
    }
    await steerTo(vergeMooring, s => s.mooring.nearby);
    if (touch) {
      await page.getByRole('button', { name: 'Retry', exact: true }).waitFor();
      assert.deepEqual((await saved()).openMoorings ?? [], []);
      assert.ok(await page.locator('#dive-dock').isDisabled());
      await press('survey-action');
    }
    await press('dive-dock');
    await page.clock.runFor(200);
    const landing = { x: vergeMooring.x, y: vergeMooring.y };
    assert.deepEqual((await saved()).survey.origin, landing);
    assert.deepEqual((await state()).route[0], landing);
    await page.reload();
    await waitLive();
    assert.deepEqual((await state()).hook, landing);
    await press('survey-retreat');
    await view('workshop');
    // Fixed-route mooring regression uses distinct seeds with the same corridor pieces.
    await page.goto(new URL('/?seed=0', page.url()).href);
    await page.locator('#survey-action:enabled').waitFor();
    await press('survey-action');
    await view('preview');
    await start.selectOption('fork-landing');
    if (!touch) await page.evaluate(() => {
      const overlay = document.querySelector('#survey-ride')
      new MutationObserver(() => {
        if (!overlay.hidden) window.bellDepartureTick = window.gravehookDive.snapshot().tick
      }).observe(overlay, { attributes:true, attributeFilter:['hidden'] })
    })
    await press('survey-action');
    if (!touch) {
      await page.waitForFunction(() => window.bellDepartureTick !== undefined)
      assert.equal(await page.evaluate(() => window.bellDepartureTick), 0, 'the ride spends no steering or encounter ticks');
    }
    await page.clock.runFor(2800);
    await waitLive();
    assert.deepEqual((await state()).route, [landing]);
    assert.deepEqual((await saved()).openMoorings, ['fork-landing']);
    assert.equal((await state()).contact, null);

    // Take the right-hand passage and haul an optional armored catch to the Bell.
    await steerTo(verge.creatures.find(t => t.id === 'shardback'), s => s.phase === 'latched');
    assert.equal((await state()).contact.targetId, 'shardback');
    const settings = page.locator('details:has(#dive-toggle)');
    if (!await page.locator('#dive-toggle').isVisible()) await settings.locator('summary').click();
    await page.locator('#dive-toggle').check();
    await page.waitForFunction(() => !document.querySelector('#dive-toggle').disabled);
    await haulToLanding(true);
    const banked = await saved();
    assert.deepEqual(banked.survey.origin, landing);
    assert.equal(banked.survey.captures[0].bank, 'fork-landing');
    assert.equal(banked.rewards.length, 1);
    const trace = await page.evaluate(() => window.gravehookDive.trace());
    for (const fps of [30, 60]) assert.deepEqual(replayDive({ ...trace, expectedEvents: trace.events }, fps), trace.snapshot);
    await press('survey-continue');
    await waitLive();
    await page.reload();
    await waitLive();
    assert.deepEqual((await state()).route[0], landing);
    assert.ok(!(await state()).targets.some(t => t.id === 'shardback'));
    assert.deepEqual((await saved()).banked, banked.banked);
    assert.ok(banked.survey.integrity < 90 && banked.survey.lantern.fuel < 99);
    await press('dive-service');
    await page.clock.runFor(150);
    const serviced = await saved();
    assert.equal(serviced.survey.integrity, 100);
    assert.equal(serviced.survey.lantern.fuel, 100);
    assert.equal(serviced.survey.lantern.serviceUsed, true);
    await page.reload();
    await waitLive();
    assert.equal((await state()).lantern.serviceUsed, true);
    assert.ok(!await page.locator('#dive-service').isVisible() || await page.locator('#dive-service').isDisabled());
    const wisp = verge.creatures.find(t => t.id === 'wisp');
    await steerTo({ x: 400, y: 233 }, s => s.hook.x < 416);
    await steerTo(wisp, s => s.phase === 'latched');
    assert.equal((await state()).contact.targetId, 'wisp');
    await haulToLanding();
    const twice = await saved();
    assert.equal(twice.survey.id, banked.survey.id);
    assert.deepEqual(twice.survey.captures.map(c => [c.targetId, c.bank]),
      [['shardback', 'fork-landing'], ['wisp', 'fork-landing']]);
    assert.equal(new Set(twice.banked).size, 2);
    await press('survey-continue');
    await waitLive();
    // With the normal Wisp banked, explore the western pocket. The bonus
    // specimen is absent in bright light, even when the hook is close to it.
    await steerTo({ x: 200, y: 242 }, s => s.hook.x < 213);
    await steerTo({ x: 177, y: 362 }, s => s.hook.y > 350);
    assert.ok(!(await state()).targets.some(t => t.id === emberWisp.id));
    if (touch) await press('dive-lantern');
    else { await page.locator('#dive-stage').focus(); await page.keyboard.press('l'); }
    await page.clock.runFor(100);
    assert.ok((await state()).lantern.dimmed);
    await page.locator('#dive-creep').check();
    await page.locator('#dive-guide').selectOption(emberWisp.id);
    await press('dive-travel');
    await page.clock.runFor(4000);
    assert.equal((await state()).contact.targetId, emberWisp.id);
    await haulToLanding();
    const last = await saved();
    assert.equal(last.rewards.at(-1).xp, 16);
    assert.equal(last.survey.captures.at(-1).targetId, emberWisp.id);
    assert.equal(last.survey.lantern.serviceUsed, true);
    assert.match(await page.locator('#survey-catch').innerText(), /Ember Wisp/i);
    const rareTrace = await page.evaluate(() => window.gravehookDive.trace());
    for (const fps of [30, 60]) assert.deepEqual(replayDive({ ...rareTrace, expectedEvents: rareTrace.events }, fps), rareTrace.snapshot);

    // Resume a near-empty banked lantern and observe the warning crossing zero.
    await page.evaluate(async () => {
      const store = (await import('./profile-store.js')).createProfileStore();
      const current = (await store.load()).profile;
      await store.save(current, { ...current, survey: { ...current.survey, equipmentLocked: true,
        lantern: { ...current.survey.lantern, dimmed: false, fuel: 1.5 } } });
    });
    await page.reload();
    await waitLive();
    assert.match(await page.locator('#dive-warning').innerText(), /light|lantern|fuel/i);
    await page.clock.runFor(3500);
    const empty = await state();
    assert.equal(empty.lantern.fuel, 0);
    assert.equal(empty.phase, 'steering');
    assert.equal((await saved()).rewards.length, 3);
    await steerTo({ x: 557, y: 565 }, s => s.hook.y > 550);
    await steerTo({ x: 407, y: 564 }, s => Math.abs(s.hook.x - 407) < 9);
    await steerTo({ x: 407, y: 799 }, s => s.lantern.biteWarning);
    assert.match(await page.locator('#dive-warning').innerText(), /bite/i);
    await page.clock.runFor(6000);
    const broken = await state();
    assert.equal(broken.phase, 'broken');
    assert.equal(broken.contact, null);
    await view('workshop');
    const closed = await saved();
    assert.equal(closed.survey.status, 'severed');
    assert.equal(closed.survey.failures, last.survey.failures + 1);
    assert.deepEqual(closed.banked, last.banked);
    assert.deepEqual(closed.rewards, last.rewards);
    await page.reload();
    await view('workshop');
    await page.locator('#survey-action:enabled').waitFor();
    assert.match(await page.locator('#survey-notice').innerText(), /empty line/i);

    // A town departure can see its dwindling chain before reaching the stop.
    await page.goto(new URL('/?seed=233', page.url()).href);
    await page.locator('#survey-action:enabled').waitFor();
    await press('survey-action');
    await view('preview');
    await press('survey-action');
    await waitLive();
    await steerTo({ x: 408, y: 245 }, s => s.hook.y > 231);
    await steerTo({ x: 601, y: 251 }, s => s.hook.x > 593);
    await steerTo({ x: 600, y: 566 }, s => s.hook.y > 552);
    await steerTo({ x: 407, y: 566 }, s => Math.abs(s.hook.x - 407) < 8);
    await steerTo({ x: 407, y: 875 }, s => s.length >= s.reach * .9);
    assert.match(await page.locator('#dive-warning').innerText(), /nearly out of chain/i);
    // The attempted payout produces a warning while the input is down. The hook
    // may drift back inside the limit after the driver releases the controls.
    await page.evaluate(() => {
      const label = document.querySelector('#dive-warning');
      window.fullReachShown = /full reach/i.test(label.textContent);
      new MutationObserver(() => { if (/full reach/i.test(label.textContent)) window.fullReachShown = true; })
        .observe(label, {childList:true,subtree:true,characterData:true});
    });
    await steerTo({ x: 407, y: 875 }, s => s.lantern.reachLimited);
    assert.ok((await state()).length <= 800);
    assert.ok(await page.evaluate(() => window.fullReachShown), 'full reach warning was shown during the attempted payout');
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') +
      ' opened Fork Landing by hand, docked, reloaded, rode the Bell on a later survey and banked Shardback, Wisp and Ember Wisp. One service persisted after reload; the lantern ran dry without ending play. Traces match 30/60 fps.');
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
