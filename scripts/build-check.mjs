import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { diveDriver } from './dive-driver.mjs';
import { replayDive } from './dive-replay.mjs';
import { serve } from './serve.mjs';

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const [preset, touch] of [['titan', false], ['storm', true], ['thousand', true]]) {
    const mediaDir=process.env.GRAVEHOOK_MEDIA_DIR;
    const page = await browser.newPage({
      ...(mediaDir && {recordVideo:{dir:mediaDir}}),
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch,
    });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    const { state, saved, view, press, waitLive, steerTo } = await diveDriver(page, touch);
    await page.goto('http://127.0.0.1:' + server.address().port + '/?seed=42');
    await page.locator('#build-preset').selectOption(preset);
    await page.waitForFunction(() => !document.querySelector('#survey-action').disabled);
    await page.reload();
    await page.locator('#build-preset:enabled').waitFor();
    assert.equal(await page.locator('#build-preset').inputValue(), preset);
    assert.equal(await page.locator('#build-slots select').count(), 5);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await press('survey-action');
    await view('preview');
    await press('survey-action');
    await waitLive();
    assert.ok(await page.locator('#build-bench').isHidden());
    if (preset === 'titan') {
      await steerTo({ x:408, y:535 }, s => s.hook.y > 522);
      assert.ok((await saved()).openPassage, 'opening the shaft persists before a haul');
      // Reload the open shortcut and descend it again to the boss.
      await page.reload();
      await waitLive();
      assert.ok((await state()).passage.open);
      await press('dive-lantern');
      await steerTo({ x:408, y:890 }, s => s.encounter?.cue.startsWith('It is following'));
      await steerTo({ x:408, y:710 }, s => s.encounter?.cue.startsWith('The Chain-Eater is tired'));
      const tired = (await state()).targets.find(target => target.id === 'chain-eater');
      await steerTo(tired, s => s.phase === 'latched');
      assert.equal((await state()).contact.targetId, 'chain-eater');
    } else {
      if (preset === 'thousand') await press('dive-lantern');
      await steerTo({ x:408, y:258 }, s => s.hook.y > 246);
      await steerTo({ x:188, y:262 }, s => s.hook.x < 204);
      await steerTo({ x:176, y:461 }, s => s.phase === 'latched');
      assert.equal((await state()).contact.targetId, 'gutfin');
    }

    const settings = page.locator('details:has(#dive-toggle)');
    if (!await page.locator('#dive-toggle').isVisible()) await settings.locator('summary').click();
    await page.locator('#dive-toggle').check();
    await page.waitForFunction(() => !document.querySelector('#dive-toggle').disabled);
    let holding = false, fired = false;
    for (let frame = 0; frame < 750; frame++) {
      const s = await state();
      if (s.phase === 'hauled') break;
      assert.ok(['latched','reeling'].includes(s.phase), JSON.stringify(s));
      if (s.utility.eligible && !fired) {
        if (touch) await press('dive-utility');
        else { await page.locator('#dive-stage').focus(); await page.keyboard.press('1'); }
        await page.clock.runFor(100);
        fired = (await state()).utility.cooldownTicks > 0;
      }
      const hold = !s.threat && (holding ? s.capture.tension < 64 : s.capture.tension < 22);
      if (holding !== hold) {
        // A final pull can reach the bank while the browser scrolls the touch control into view.
        try { await press('dive-reel'); }
        catch (error) { if ((await state()).phase === 'hauled') break; throw error; }
        holding = hold;
      }
      await page.clock.runFor(230);
    }
    await view('breach');
    const trace = await page.evaluate(() => window.gravehookDive.trace());
    assert.equal(trace.snapshot.phase, 'hauled');
    assert.ok(fired, preset + ' equipped utility was used');
    const event = { titan: 'chain-stabilized', storm: 'surge-interrupted', thousand: 'echo-hauled' }[preset];
    assert.ok(trace.events.some(e => e.type === event), event);
    for (const fps of [30,60]) assert.deepEqual(replayDive({ ...trace, expectedEvents: trace.events }, fps), trace.snapshot);
    const profile = await saved();
    assert.equal(profile.rewards.length, preset === 'thousand' ? 2 : 1);
    assert.equal(profile.rewards[0].item.provenance.version, 2);
    if (preset === 'thousand') {
      assert.equal(profile.survey.captures[0].echo.targetId, 'ember-wisp');
      assert.match(await page.locator('#survey-payout').innerText(), /Spectral haul/);
      await press('survey-continue');
      await waitLive();
      await page.reload();
      await waitLive();
      const resumed = await page.evaluate(() => window.gravehookDive.trace());
      assert.deepEqual(resumed.checkpoint.capturedIds, ['gutfin','ember-wisp']);
      assert.deepEqual((await saved()).banked, profile.banked);
    }
    assert.deepEqual(errors, []);
    console.log(preset + ' · ' + event + ' · ' + trace.snapshot.contact.targetId + ' banked at tick ' + trace.endTick + ' · 30/60 fps agree');
    const video = page.video();
    await page.close();
    if (mediaDir && video) { await video.saveAs(path.join(mediaDir,preset+'.webm')); await video.delete(); }
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
