import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
import { play } from './test-cast.mjs';

// Supply only the next contract's seed. The production click handler still creates and saves it.
async function startWithSeed(page, seed) {
  await page.locator('#contract-action').evaluate((action, seed) => {
    const random = crypto.getRandomValues;
    crypto.getRandomValues = array => { array[0] = seed; return array; };
    try { action.click(); } finally { crypto.getRandomValues = random; }
  }, seed);
}

async function failNextWrite(page) {
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      IDBObjectStore.prototype.put = original;
      throw new DOMException('Test full disk', 'QuotaExceededError');
    };
  });
}

async function checkFixture(name, profile) {
  const file = new URL('../Docs/Fixtures/p24-' + name + '.json', import.meta.url);
  assert.deepEqual(profile, JSON.parse(await readFile(file, 'utf8')));
}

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
  const reviewNext = async (on, seed) => {
    await at(on, 'workshop');
    await on.locator('#contract-action').click();
    await at(on, 'preview');
    if (seed === undefined) await on.locator('#contract-action').click();
    else await startWithSeed(on, seed);
  };
  const ready = () => page.waitForFunction(() => !document.querySelector('[data-testid="cast"]').disabled);
  const saved = text => page.waitForFunction(text => document.querySelector('#contract-notice').textContent.includes(text), text);
  const profile = () => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);
  await page.goto('http://127.0.0.1:' + server.address().port + '/?mode=contract');
  await at(page, 'workshop');
  await page.getByTestId('reel-toggle').check();
  await saved('Settings saved');
  await reviewNext(page, 42);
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
  await failNextWrite(page);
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
  await checkFixture('before', checkpoint);
  const prize = checkpoint.rewards[0];
  assert.equal(prize.item.name, 'Quickspool winch');
  // Fork this saved checkpoint, so the two browser pulls have identical prey, seed and inputs.
  const controlContext = await browser.newContext({ storageState: await page.context().storageState({ indexedDB: true }) });
  const control = await controlContext.newPage();
  await control.goto(page.url());
  await reviewNext(control);
  await control.waitForFunction(() => !document.querySelector('[data-testid="cast"]').disabled);
  // Keep the attempt checkpoint intact, restart and replay the identical commands.
  await failNextWrite(control);
  const starterCast = () => play(control.getByTestId('cast'), { respond: false, expected: 'broken' });
  const baseline = await starterCast();
  assert.equal(baseline.state.phase, 'broken');
  await control.getByText(/Save failed/).waitFor();
  await control.reload();
  await control.locator('[data-testid="cast"]:enabled').waitFor();
  assert.deepEqual(await starterCast(), baseline);
  await at(control, 'failure');

  // An owned part stays locked through pause and resume. Abort settles the cast
  // before a workshop swap can commit, without changing the banked award.
  await control.locator('#contract-action').click();
  await control.getByTestId('cast').click();
  await control.waitForFunction(() => window.gravehookSnapshot.phase === 'latched');
  const pause = control.getByTestId('pause');
  await pause.click();
  assert.equal(await pause.innerText(), 'Resume');
  const frozen = await control.evaluate(() => window.gravehookSnapshot);
  await control.evaluate(() => new Promise(resolve => setTimeout(resolve, 220)));
  assert.deepEqual(await control.evaluate(() => window.gravehookSnapshot), frozen);
  assert.ok(await control.getByTestId('reel').isDisabled());
  assert.ok(await control.locator('#gear-equip').isDisabled());
  await pause.click();
  await control.waitForFunction(tick => window.gravehookSnapshot.tick > tick, frozen.tick);
  await pause.click();
  await control.getByTestId('abort').click();
  await at(control, 'failure');
  assert.equal(await control.locator('#phase').innerText(), 'aborted');
  await control.locator('#contract-workshop').click();
  await at(control, 'workshop');
  const controlGear = control.locator('#gear-panel');
  if (!(await controlGear.evaluate(el => el.open))) await controlGear.locator('summary').click();
  await control.locator('#gear-equip').click();
  await control.waitForFunction(() => document.querySelector('#gear-equipped').textContent.includes('Quickspool'));
  const swapped = await control.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);
  assert.deepEqual(swapped.equipped, { winch: prize.item.id });
  assert.deepEqual(swapped.rewards, checkpoint.rewards);
  assert.deepEqual(swapped.banked, checkpoint.banked);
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
  await saved('Base rig saved');
  await reviewNext(page, 31415);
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
  await checkFixture('after', complete);
  assert.equal(complete.banked.length, 4);
  assert.equal(complete.rewards.length, 4);
  assert.equal(complete.rewards.reduce((n, r) => n + r.bossTokens, 0), 1);
  assert.deepEqual(complete.rewards[0], prize);
  assert.equal(new Set(complete.banked).size, 4);
  assert.equal(complete.contract.status, 'completed');
  assert.deepEqual(errors, []);
  console.log('Contract: restart replay matched; pause, resume, abort and gear swap preserved the bank. Failed bank retried once, fresh-seed repeat completed, both migration fixtures matched.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
