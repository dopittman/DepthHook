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
  const ready = () => page.waitForFunction(() => !document.querySelector('[data-testid="cast"]').disabled);
  const saved = text => page.waitForFunction(text => document.querySelector('#contract-notice').textContent.includes(text), text);
  const profile = () => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);
  await page.goto('http://127.0.0.1:' + server.address().port + '/?mode=contract');
  await page.getByTestId('reel-toggle').check();
  await saved('Settings saved');
  await action.click();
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
  assert.equal((await profile()).banked.length, 0);
  await action.click();
  await saved('Specimen banked');
  const checkpoint = await profile();
  assert.equal(checkpoint.banked.length, 1);
  await action.click();
  await ready();
  assert.equal((await play(cast, { respond: false, expected: 'broken' })).state.phase, 'broken');
  await saved('Cast ended');
  const failed = await profile();
  assert.deepEqual(failed.banked, checkpoint.banked);
  assert.notEqual(failed.contract.attemptId, checkpoint.contract.attemptId);
  await page.locator('#contract-retreat').click();
  await saved('Retreated');
  await page.reload();
  await saved('Retreated');
  assert.deepEqual((await profile()).banked, checkpoint.banked);
  await action.click();
  await ready();
  const repeat = await profile();
  assert.notEqual(repeat.contract.initialSeed, first.contract.initialSeed);
  assert.notEqual(repeat.contract.id, first.contract.id);
  assert.deepEqual(repeat.banked, checkpoint.banked);
  for (let stage = 0; stage < 3; stage++) {
    const actual = await play(cast, { respond: true, expected: 'hauled' });
    assert.equal(actual.state.phase, 'hauled');
    await saved(stage === 2 ? 'Contract complete' : 'Specimen banked');
    if (stage < 2) { await action.click(); await ready(); }
  }
  await page.reload();
  await saved('Contract complete');
  const complete = await profile();
  assert.equal(complete.banked.length, 4);
  assert.equal(new Set(complete.banked).size, 4);
  assert.equal(complete.contract.status, 'completed');
  assert.deepEqual(errors, []);
  console.log('Contract: interrupted attempt resumed, failed bank retried, break/retreat/reload preserved one specimen, free repeat completed all three objectives.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
