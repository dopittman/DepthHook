import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { expectedContact, fixture } from '../dist/fixture.js';
import { replay } from './replay.mjs';
import { serve } from './serve.mjs';

const expected = replay(30);
assert.deepEqual(expected.contact, expectedContact);
assert.deepEqual(replay(60), expected);
const server = await serve();
let browser;
try {
  browser = await chromium.launch();
  const errors = [];
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByTestId('replay').click();
    await page.waitForFunction(() => ['latched', 'missed'].includes(window.gravehookSnapshot?.phase), null, { timeout: 5000 });
    const actual = await page.evaluate(() => window.gravehookSnapshot);
    assert.deepEqual(actual, expected);
    const marked = page.locator('#targets .latched');
    assert.deepEqual(await marked.evaluateAll(nodes => nodes.map(node => node.dataset.targetId)), [expected.contact.targetId]);
    assert.ok(await marked.isVisible());
    const endpoint = await page.locator('#chain').evaluate(line => ({
      x: line.x2.baseVal.value,
      y: line.y2.baseVal.value,
    }));
    assert.ok(Math.hypot(endpoint.x - actual.hook.x, endpoint.y - actual.hook.y) < 0.001);
    const label = await page.getByTestId('result').innerText();
    assert.ok(label.includes(expected.contact.targetId), `Missing target in "${label}"`);
    assert.match(label, new RegExp(`\\b${expected.contact.tick}\\b`));
    console.log(`Chromium ${browser.version()}, ${viewport.width}×${viewport.height}: ${fixture.id}, seed ${fixture.seed}, ${actual.contact.targetId} at tick ${actual.tick}; full snapshot matches headless.`);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
