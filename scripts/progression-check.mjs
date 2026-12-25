import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
const url = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
      hasTouch: touch, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const saved = () => page.evaluate(async () => (await import('./profile-store.js')).createProfileStore().peek());
    const press = target => touch ? target.tap() : target.press('Enter');
    const toggle = target => touch ? target.tap() : target.press('Space');
    const bench = page.locator('#craft-bench');
    const field = key => bench.locator('[data-' + key + ']');
    const town = async () => {
      await page.reload();
      await page.locator('#survey-action:enabled').waitFor();
    };
    async function afterSave(previousRevision) {
      await page.waitForFunction(async revision =>
        (await (await import('./profile-store.js')).createProfileStore().peek()).revision > revision, previousRevision);
      await page.locator('#survey-action:enabled').waitFor();
      return saved();
    }

    async function tryPractice() {
      const practice = await context.newPage();
      practice.on('pageerror', error => errors.push(error.message));
      await practice.clock.install();
      await practice.goto(url + '/?mode=practice&seed=42');
      await press(practice.locator('#dive-loadout summary'));
      await practice.locator('#dive-practice-rig').selectOption('saved');
      await press(practice.locator('#dive-fit:enabled'));
      await practice.clock.pauseAt(await practice.evaluate(() => new Date(Date.now() + 1000).toISOString()));
      const stage = practice.locator('#dive-stage');
      await stage.scrollIntoViewIfNeeded();
      const initial = await practice.evaluate(() => window.gravehookDive.snapshot());
      const cdp = await context.newCDPSession(practice);
      if (touch) {
        const aim = await practice.evaluate(({ x, y }) => window.gravehookDive.worldToScreen({ x, y: y + 90 }), initial.hook);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [aim] });
      } else {
        await stage.focus();
        await practice.keyboard.down('ArrowDown');
      }
      // Twelve 30 Hz simulation steps on a stopped render clock.
      for (let frame = 0; frame < 12; frame++) await practice.clock.fastForward(34);
      const trace = await practice.evaluate(() => window.gravehookDive.trace());
      assert.ok(trace.snapshot.hook.y > initial.hook.y + 15);
      if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      else await practice.keyboard.up('ArrowDown');
      await practice.close();
      return { tuning: trace.tuning, travel: trace.snapshot.hook.y - initial.hook.y };
    }

    await page.goto(url);
    await page.locator('#survey-action:enabled').waitFor();
    // Earn six receipts through the original contract lifecycle, including one fitted item.
    const fixture = await page.evaluate(async () => {
      const model = await import('./contract.js');
      const { starterRig } = await import('./practice.js');
      const store = (await import('./profile-store.js')).createProfileStore();
      const fresh = (await store.load()).profile;
      let next = fresh;
      for (const seed of [26, 27]) {
        next = model.startContract(next, seed, starterRig);
        while (next.contract.status === 'active') next = model.finishAttempt(next, next.contract.attemptId, 'hauled');
      }
      next = model.beginSurvey(next, 42);
      const { rescueOdda } = await import('./town.js');
      next = model.endSurvey(rescueOdda(next, next.survey.attemptId));
      return store.save(fresh, model.equipItem(next, next.rewards[5].item.id));
    });
    await town();
    await press(page.locator('#craft-panel summary'));
    const ids = fixture.rewards.map(reward => reward.item.id);
    await field('item').selectOption(ids[1]);
    await press(field('lock'));
    const locked = await afterSave(fixture.revision);
    const salvage = field('items').locator('input');
    assert.ok(await salvage.nth(1).isDisabled());
    assert.ok(await salvage.nth(5).isDisabled());
    await toggle(salvage.nth(2));
    await toggle(salvage.nth(3));
    await press(field('salvage'));
    assert.match(await field('prompt').textContent(), /Dismantle.*Scrap/);
    await press(field('cancel'));
    assert.deepEqual(await saved(), locked);
    await press(field('salvage'));
    await press(field('confirm'));
    const salvaged = await afterSave(locked.revision);
    assert.deepEqual(salvaged.crafting.operations[0].itemIds, ids.slice(2, 4));
    await field('item').selectOption(ids[0]);
    assert.match(await field('range').textContent(), /possible rolls 1–3.*2 Scrap/);
    await press(field('reroll'));
    await press(field('confirm'));
    const rolled = await afterSave(salvaged.revision);
    assert.deepEqual(rolled.rewards, fixture.rewards);
    assert.equal(rolled.crafting.operations[1].affixId, 'swift');
    await town();
    await press(page.locator('#craft-panel summary'));
    await field('item').selectOption(ids[0]);
    assert.match(await field('range').textContent(), new RegExp('Current roll ' + rolled.crafting.operations[1].value));
    assert.ok(await field('items').locator('input').nth(1).isDisabled());

    const tree = page.locator('#passive-panel');
    await press(tree.locator(':scope > summary'));
    await press(tree.getByText('Deep Hauler', { exact: true }));
    assert.ok(await page.locator('#passive-shell-pick').isDisabled());
    await toggle(page.locator('#passive-ballast'));
    await toggle(page.locator('#passive-shell-pick'));
    assert.match(await page.locator('#passive-preview').textContent(), /Preview.*penetration/);
    await press(page.locator('#passive-undo'));
    assert.ok(!await page.locator('#passive-shell-pick').isChecked());
    assert.deepEqual(await saved(), rolled);
    await press(page.locator('#passive-confirm'));
    const heavy = await afterSave(rolled.revision);
    assert.deepEqual(heavy.passives, ['ballast']);
    const hauler = await tryPractice();
    assert.deepEqual(await saved(), heavy);

    await press(page.locator('#passive-respec'));
    await press(tree.getByText('Storm Caller', { exact: true }));
    await toggle(page.locator('#passive-crosscurrent'));
    await toggle(page.locator('#passive-live-spool'));
    await press(page.locator('#passive-confirm'));
    const swift = await afterSave(heavy.revision);
    assert.deepEqual(swift.passives, ['crosscurrent', 'live-spool']);
    const storm = await tryPractice();
    assert.equal(hauler.tuning.hookPower, storm.tuning.hookPower + 3);
    assert.equal(storm.tuning.steerSpeed, hauler.tuning.steerSpeed + 14);
    assert.equal(storm.tuning.reelSpeed, hauler.tuning.reelSpeed + 12);
    assert.ok(storm.travel > hauler.travel, 'steering passive covers more distance under the same input');
    await town();
    assert.deepEqual(await saved(), swift);
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' protected locked and fitted gear, confirmed salvage and reroll, reloaded the roll, previewed and reset passives, and compared two saved rigs in rewardless practice.');
    await context.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
