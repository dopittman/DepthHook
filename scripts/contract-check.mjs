import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { play } from './test-cast.mjs';

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const action = page.locator('#contract-action');
  const cast = page.getByTestId('cast');
  const at = (on, view) => on.locator(`#contract-panel[data-view="${view}"]:has(#contract-action:enabled)`).waitFor();
  const reviewNext = async on => {
    await at(on, 'workshop');
    await on.locator('#contract-action').click();
    await at(on, 'preview');
    await on.locator('#contract-action').click();
  };
  const ready = () => page.waitForFunction(() => !document.querySelector('[data-testid="cast"]').disabled);
  const saved = text => page.waitForFunction(text => document.querySelector('#contract-notice').textContent.includes(text), text);
  const profile = () => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);
  await page.goto('http://127.0.0.1:' + server.address().port + '/?mode=contract');
  await at(page, 'workshop');
  await page.getByTestId('reel-toggle').check();
  await saved('Settings saved');
  await reviewNext(page);
  await ready();
  const first = await profile();
  assert.equal(first.contract.stage, 0);
  assert.ok(await page.locator('#hook').isDisabled());

  // Discard an in-flight cast and verify the persisted attempt identity on restart.
  await cast.click();
  await page.reload();
  await ready();
  const resumed = await profile();
  assert.equal(resumed.contract.seed, first.contract.seed);
  assert.equal(resumed.contract.attemptId, first.contract.attemptId);
  assert.deepEqual(resumed.banked, []);
  assert.ok(await page.getByTestId('reel-toggle').isChecked());

  // Interrupt the first bank write. The uncommitted award must survive an in-page retry.
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = original;
      throw new DOMException('Test full disk', 'QuotaExceededError');
    };
  });
  assert.equal((await play(cast, { respond: false, expected: 'hauled' })).state.phase, 'hauled');
  await saved('Save failed');
  const uncommitted = await profile();
  assert.equal(uncommitted.banked.length, 0);
  assert.deepEqual(uncommitted.rewards, []);
  await action.click();
  await saved('Specimen banked');
  const checkpoint = await profile();
  assert.equal(checkpoint.banked.length, 1);
  assert.equal(checkpoint.rewards.length, 1);
  const prize = checkpoint.rewards[0];
  assert.equal(prize.item.name, 'Quickspool winch');
  // Fork this saved checkpoint, so the two browser pulls have identical prey, seed and inputs.
  const controlContext = await browser.newContext({ storageState: await page.context().storageState({ indexedDB: true }) });
  const control = await controlContext.newPage();
  await control.goto(page.url());
  await reviewNext(control);
  await control.waitForFunction(() => !document.querySelector('[data-testid="cast"]').disabled);
  const baseline = await play(control.getByTestId('cast'), { respond: false, expected: 'broken' });
  await controlContext.close();

  await page.reload();
  await at(page, 'workshop');
  const gear = page.locator('#gear-panel');
  if (!(await gear.evaluate(el => el.open))) await gear.locator('summary').click();
  assert.ok((await page.locator('#gear-description').innerText()).includes('reel speed'));
  await page.locator('#gear-equip').click();
  await page.waitForFunction(() => document.querySelector('#gear-equipped').textContent.includes('Quickspool'));
  const equipped = await profile();
  assert.deepEqual(equipped.equipped, { winch: prize.item.id });
  assert.deepEqual(equipped.rewards, checkpoint.rewards);
  await page.reload();
  await at(page, 'workshop');
  assert.deepEqual(await profile(), equipped);
  await reviewNext(page);
  await ready();
  assert.equal((await profile()).contract.seed, checkpoint.contract.seed);
  const upgraded = await play(cast, { respond: false, expected: 'broken' });
  assert.equal(upgraded.state.phase, 'broken');
  assert.deepEqual(upgraded.commands, baseline.commands);
  const start = upgraded.events.find(e => e.type === 'reel-started').tick;
  const held = run => run.ticks.find(s => s.tick === start + 29).capture;
  const originalPull = held(baseline);
  const newPull = held(upgraded);
  assert.ok(Math.abs(originalPull.distance - 21.8) < 0.001);
  assert.ok(Math.abs(newPull.distance - 20.2) < 0.001);
  assert.equal(newPull.resistance, originalPull.resistance);
  assert.equal(newPull.tension, originalPull.tension);
  console.log('Same Chain-Eater, one second held: pulled 3.2 units with starter rig, 4.8 with equipped Quickspool.');
  await at(page, 'failure');
  assert.match(await page.locator('#contract-panel').innerText(), /chain broke|chain broken|chain snapped|integrity/i);
  const retained = page.locator('#contract-retained');
  assert.ok(await retained.isVisible());
  assert.match(await retained.innerText(), /1 banked part.*10 XP.*Wisp filament/i);
  const failed = await profile();
  assert.deepEqual(failed.banked, checkpoint.banked);
  assert.deepEqual(failed.rewards, checkpoint.rewards);
  assert.notEqual(failed.contract.attemptId, checkpoint.contract.attemptId);
  await page.locator('#contract-retreat').click();
  await saved('Retreated');
  await page.reload();
  await saved('Retreated');
  assert.deepEqual((await profile()).banked, checkpoint.banked);
  await page.selectOption('#hook', 'piercing-hook');
  await reviewNext(page);
  await ready();
  const repeat = await profile();
  assert.notEqual(repeat.contract.initialSeed, first.contract.initialSeed);
  assert.notEqual(repeat.contract.id, first.contract.id);
  assert.equal(repeat.contract.rig.hook, 'piercing-hook');
  assert.deepEqual(repeat.banked, checkpoint.banked);
  for (let stage = 0; stage < 3; stage++) {
    const actual = await play(cast, { respond: true, expected: 'hauled' });
    assert.equal(actual.state.phase, 'hauled');
    await saved(stage === 2 ? 'Contract complete' : 'Specimen banked');
    if (stage < 2) {
      await at(page, 'breach');
      await action.click();
      await at(page, 'inspector');
      await action.click();
      await ready();
    }
  }
  await page.reload();
  await saved('Contract complete');
  const complete = await profile();
  assert.equal(complete.banked.length, 4);
  assert.equal(complete.rewards.length, 4);
  assert.equal(complete.rewards.reduce((n, r) => n + r.bossTokens, 0), 1);
  assert.deepEqual(complete.rewards[0], prize);
  assert.equal(new Set(complete.banked).size, 4);
  assert.equal(complete.contract.status, 'completed');
  assert.deepEqual(errors, []);
  console.log('Contract: interrupted attempt resumed, failed bank retried, break/retreat/reload preserved one specimen, free repeat completed all three objectives.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
