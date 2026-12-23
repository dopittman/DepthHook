import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const action = '#contract-action';
const cast = '[data-testid="cast"]';
const reel = '[data-testid="reel"]';
const toggle = '[data-testid="reel-toggle"]';
const at = (page, view) => page.locator(`#contract-panel[data-view="${view}"]:has(#contract-action:enabled)`).waitFor();
const profile = page => page.evaluate(async () => (await (await import('./profile-store.js')).createProfileStore().load()).profile);

async function tabTo(page, selector) {
  const target = page.locator(selector);
  for (let step = 0; step < 45; step++) {
    if (await target.evaluate(el => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw Error('Could not reach ' + selector + ' using Tab');
}

function controls(page, mode) {
  return async selector => {
    const target = page.locator(selector);
    await target.waitFor();
    await page.locator(selector + ':enabled').waitFor();
    if (mode === 'touch') {
      await target.tap();
    } else {
      await tabTo(page, selector);
      await page.keyboard.press(selector === toggle ? 'Space' : 'Enter');
    }
  };
}

async function haul(page, activate, species) {
  await at(page, 'hunt');
  await activate(cast);
  // Advance only the browser clock. All player commands still go through the
  // keyboard or touchscreen, including releasing and restarting during a threat.
  for (let elapsed = 0; elapsed < 60000; elapsed += 160) {
    await page.clock.fastForward(160);
    const phase = await page.locator('#phase').textContent();
    if (phase === 'hauled') {
      const events = await page.evaluate(() => window.gravehookEvents);
      assert.ok(events.some(e => e.type === 'latched' && e.targetId.startsWith(species)));
      assert.ok(events.some(e => e.type === 'reel-started'));
      if (species !== 'wisp') assert.ok(events.some(e => e.type === 'reel-stopped'));
      return;
    }
    if (phase === 'casting' || phase === 'ready') continue;
    assert.ok(phase === 'latched' || phase === 'reeling', 'Unexpected hunt outcome: ' + phase);
    const warning = await page.locator('#threat').isVisible();
    if ((phase === 'reeling') === warning) await activate(reel);
  }
  throw Error('Timed out hauling ' + species);
}

async function journey(browser, url, mode) {
  const touch = mode === 'touch';
  const context = await browser.newContext({
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    hasTouch: touch,
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const activate = controls(page, mode);
    await page.clock.install();
    await page.goto(url);
    await at(page, 'workshop');
    await page.clock.pauseAt(await page.evaluate(() => new Date(Date.now() + 1000).toISOString()));
    await activate(toggle);
    await page.getByText(/Settings saved/).waitFor();
    await activate(action);
    await at(page, 'preview');
    if (!touch) {
      await tabTo(page, '#contract-modifier');
      await page.keyboard.press('h');
      assert.equal(await page.locator('#contract-modifier').inputValue(), 'heavy-current');
      assert.match(await page.locator('#contract-modifier-hint').innerText(), /\+?3/);
      assert.match(await page.locator('#contract-modifier-hint').innerText(), /\+?5/);
    }
    await activate(action);
    for (const species of ['wisp', 'chain-eater', 'gutfin']) {
      await haul(page, activate, species);
      await at(page, 'breach');
      if (species === 'chain-eater') {
        const breachProfile = await profile(page);
        assert.equal(breachProfile.rewards.length, 2);
        assert.equal(breachProfile.rewards[1].item.provenance.species, species);
        assert.match(await page.locator('#breach-reward').innerText(), /1 boss token/);
        await activate('#contract-skip');
        await at(page, 'preview');
        assert.deepEqual((await profile(page)).rewards, breachProfile.rewards);
        await activate(action);
        continue;
      }
      await activate(action);
      await at(page, 'inspector');
      if (species === 'wisp') {
        assert.match(await page.locator('#gear-comparison').innerText(), /Pull speed.*4.*6/i);
        await activate('#gear-equip');
        await page.locator('#gear-unequip').waitFor();
        assert.match(await page.locator('#gear-equipped').innerText(), /Quickspool winch/);
      }
      await activate(action);
    }
    await at(page, 'preview');
    const finished = await profile(page);
    assert.equal(finished.contract.status, 'completed');
    assert.equal(finished.rewards.length, 3);
    assert.equal(finished.rewards[0].xp, touch ? 10 : 15);
    assert.equal(finished.equipped.winch, finished.rewards[0].item.id);
    await activate(action);
    await at(page, 'hunt');
    assert.notEqual((await profile(page)).contract.id, finished.contract.id);
    await activate('#contract-retreat');
    await at(page, 'workshop');
    if (!touch) {
      await tabTo(page, '#hook');
      await page.keyboard.press('p');
      await page.getByText('Base rig saved.', { exact: true }).waitFor();
    }
    const workshop = await profile(page);
    await page.clock.resume();
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(url);
    await at(reopened, 'workshop');
    assert.deepEqual(await profile(reopened), workshop);
    if (!touch) {
      assert.equal(workshop.workshopRig.hook, 'piercing-hook');
      assert.equal(await reopened.locator('#hook').inputValue(), 'piercing-hook');
    }
    assert.deepEqual(workshop.rewards, finished.rewards);
    assert.deepEqual(workshop.equipped, finished.equipped);
    assert.equal(workshop.contract.status, 'retreated');
    assert.equal(await reopened.locator('#gear-item option').count(), finished.rewards.length);
    assert.deepEqual(errors, []);
    console.log(mode + ': three hauls, reward inspection and equip, next contract, retreat and workshop restart passed.');
  } finally {
    await context.close();
  }
}

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const url = 'http://127.0.0.1:' + server.address().port + '/?mode=contract';
  for (const mode of ['keyboard', 'touch']) await journey(browser, url, mode);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
