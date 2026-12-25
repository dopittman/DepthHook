import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { replayDive } from './dive-replay.mjs';
import { serve } from './serve.mjs';

const server = await serve();
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch,
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    const at = view => page.locator('#survey-panel[data-view="' + view + '"]').waitFor();
    const press = async id => {
      const control = page.locator('#' + id);
      if (touch) await control.tap();
      else { await control.focus(); await page.keyboard.press('Enter'); }
    };
    const profile = () => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);
    const state = () => page.evaluate(() => window.gravehookDive.snapshot());
    const waitScene = () => page.waitForFunction(() => window.gravehookDive?.snapshot().phase === 'steering' &&
      document.querySelector('#survey-panel').dataset.view === 'dive');
    await page.goto(origin + (touch ? '/cast.html?mode=contract&seed=42' : '/?seed=42'));
    await at('workshop');
    await page.locator('#survey-action:enabled').waitFor();
    await press('survey-action');
    await at('preview');
    await press('survey-action');
    await waitScene();
    const initial = await profile();
    const snapshotOrigin = initial.survey.origin;
    const guideWisp = async () => {
      await page.locator('#dive-guide').selectOption('wisp');
      await press('dive-travel');
    };
    const waitForWisp = async () => {
      const startTick = (await state()).tick;
      for (let frame=0; frame<40; frame++) {
        const s = await state();
        if (s.phase !== 'steering' || s.tick-startTick > 120) break;
        await page.clock.runFor(200);
      }
      const s = await state();
      assert.equal(s.contact?.targetId,'wisp',JSON.stringify({touch,errors,tick:s.tick,phase:s.phase,hook:s.hook,prey:s.targets[0]}));
    };
    await guideWisp();
    await page.clock.runFor(350);
    assert.ok((await state()).length > 0, 'moving away from the winch');
    await page.reload();
    await waitScene();
    assert.deepEqual((await state()).hook, snapshotOrigin);
    assert.deepEqual(await profile(), initial);
    await guideWisp();
    await waitForWisp();
    const discovered = await profile();
    assert.deepEqual(discovered.banked, initial.banked);
    assert.deepEqual(discovered.survey, initial.survey);
    await page.reload();
    await waitScene();
    assert.deepEqual((await state()).hook, snapshotOrigin);
    assert.deepEqual(await profile(), discovered);
    await guideWisp();
    await waitForWisp();
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(...args) {
        if (args[1] === 'backup') {
          IDBObjectStore.prototype.put = put;
          throw new DOMException('Simulated interrupted write', 'QuotaExceededError');
        }
        return put.apply(this, args);
      };
    });
    if (touch) {
      const reel = page.locator('#dive-reel');
      await reel.scrollIntoViewIfNeeded();
      const box = await reel.boundingBox();
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{ x:box.x + box.width/2, y:box.y + box.height/2 }] });
      await page.clock.runFor(6500);
      await session.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
    } else {
      await page.locator('#dive-stage').focus();
      await page.keyboard.down('Space');
      await page.clock.runFor(6500);
      await page.keyboard.up('Space');
    }
    assert.equal((await state()).phase, 'hauled');
    await page.getByRole('button', { name: /retry/i }).waitFor();
    assert.deepEqual(await profile(), discovered, 'failed backup write rolls back the haul');
    const retry = page.getByRole('button', { name: /retry/i });
    if (touch) await retry.tap(); else await retry.press('Enter');
    await at('breach');
    const banked = await profile();
    assert.equal(banked.banked.length, 1);
    assert.equal(banked.rewards[0].xp, 10);
    assert.equal(banked.survey.captures[0].targetId, 'wisp');
    await press('survey-action');
    await at('inspector');
    await press('survey-equip');
    await page.waitForFunction(() => document.querySelector('#survey-equip').textContent.startsWith('Unequip'));
    assert.equal((await profile()).equipped.winch, banked.rewards[0].item.id);
    await page.reload();
    await at('workshop');
    await page.locator('#survey-action:enabled').waitFor();
    assert.equal((await profile()).rewards.length, 1);
    await press('survey-action');
    await at('preview');
    await press('survey-action');
    await waitScene();
    const trace = await page.evaluate(() => window.gravehookDive.trace());
    assert.equal(trace.tuning.reelSpeed, 124);
    assert.deepEqual(trace.checkpoint.capturedIds, ['wisp']);
    assert.equal(trace.snapshot.integrity, banked.survey.integrity);
    assert.ok(trace.snapshot.targets.every(target => target.id !== 'wisp'));
    for (const fps of [30, 60]) assert.deepEqual(replayDive({ ...trace, expectedEvents: trace.events }, fps), trace.snapshot);
    // Reopen a late survey with the Wisp still outstanding. Play the final capture
    // through normal controls and follow the post-haul route to a fresh survey.
    const lastObjective = await page.evaluate(async () => {
      const model = await import('./contract.js');
      const store = (await import('./profile-store.js')).createProfileStore();
      const current = (await store.load()).profile;
      let next = model.beginSurvey(model.endSurvey(current), 31415);
      for (const target of ['gutfin', 'chain-eater']) {
        next = model.lockSurveyEquipment(next);
        next = model.settleSurvey(next, next.survey.attemptId, 'hauled', target, 96);
      }
      return store.save(current, model.lockSurveyEquipment(next));
    });
    await page.reload();
    await waitScene();
    await guideWisp();
    await waitForWisp();
    // Toggle is the hands-free input path for this last haul.
    const settings = page.locator('details:has(#dive-toggle)');
    if (!await page.locator('#dive-toggle').isVisible()) await settings.locator('summary').click();
    await page.locator('#dive-toggle').check();
    await page.waitForFunction(() => !document.querySelector('#dive-toggle').disabled);
    await press('dive-reel');
    await page.clock.runFor(6500);
    await at('breach');
    const completed = await profile();
    assert.equal(completed.survey.status, 'completed');
    assert.equal(completed.banked.length, lastObjective.banked.length + 1);
    await press('survey-continue');
    await at('preview');
    await press('survey-action');
    await waitScene();
    const repeated = await profile();
    assert.notEqual(repeated.survey.seed, completed.survey.seed);
    assert.deepEqual(repeated.survey.captures, []);
    assert.deepEqual(repeated.equipped, completed.equipped);
    assert.deepEqual(repeated.banked, completed.banked);
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') +
      ' resumed steering and latch interruptions, retried the bank, equipped the Quickspool, finished a Wisp-last survey and started a fresh one.');
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
