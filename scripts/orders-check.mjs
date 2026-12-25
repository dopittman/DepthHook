import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
let browser;
try {
  browser = await chromium.launch({args: ['--enable-unsafe-swiftshader']});
  const page = await browser.newPage({ viewport: {width: 390, height: 844}, hasTouch: true });
  const url = 'http://127.0.0.1:' + server.address().port;
  await page.goto(url);
  await page.locator('#survey-action:enabled').tap();
  await page.locator('#survey-order').selectOption('quick');
  assert.equal(await page.locator('#survey-targets li').count(), 1);
  assert.ok(await page.locator('#survey-order option[value="boss"]').isDisabled());
  // Earn the exchange balance via the same deterministic capture and order transitions.
  await page.evaluate(async () => {
    const model = await import('./contract.js');
    const store = (await import('./profile-store.js')).createProfileStore();
    const current = (await store.load()).profile;
    let p = current;
    for (let i = 0; i < 15; i++) {
      p = model.beginSurvey(p, i, undefined, 'standard', 'town', i === 0 ? 'survey' : 'boss');
      p = model.settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 95);
      p = model.endSurvey(p);
    }
    await store.save(current, p);
  });
  await page.reload();
  await page.locator('#token-exchange summary').tap();
  await page.locator('#token-unique').selectOption('maw-coil');
  await page.locator('#token-redeem:enabled').tap();
  await page.waitForFunction(() => document.querySelector('#token-redeem').textContent === 'Redeemed');
  await page.reload();
  await page.getByText('Fit individual parts',{exact:true}).tap();
  await page.locator('#build-chain').selectOption('token-exchange/maw-coil');
  await page.waitForFunction(() => !document.querySelector('#survey-action').disabled);
  const saved = () => page.evaluate(async () => (await import('./profile-store.js')).createProfileStore().peek());
  const equipped = await saved();
  assert.equal(equipped.equipped.chain, 'token-exchange/maw-coil');
  assert.equal(equipped.exchanges.length, 1);
  await page.goto(url + '/?mode=practice');
  await page.locator('#dive-loadout summary').tap();
  await page.locator('#dive-practice-rig').selectOption('saved');
  await page.locator('#dive-mass').selectOption('1.5');
  await page.locator('#dive-train').selectOption('encounters');
  await page.locator('#dive-fit:enabled').tap();
  const trace = await page.evaluate(() => window.gravehookDive.trace());
  assert.equal(trace.tuning.massScale, 1.5);
  assert.equal(trace.tuning.rules & 4, 4);
  assert.ok(trace.checkpoint.encounters);
  assert.deepEqual(await saved(), equipped);
  console.log('Portrait contract preview, token redemption, reload, equip and rewardless heavy practice passed.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
