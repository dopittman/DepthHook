import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const renderers = ['pixi', 'phaser'];
const runs = 5;
const viewport = { width: 1280, height: 800 };
const samples = { pixi: [], phaser: [] };
const server = await serve();
let browser;

async function sample(renderer) {
  const context = await browser.newContext({ viewport });
  try {
    const page = await context.newPage();
    // Observe readiness in the page so automation round trips are outside the timer.
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        if (document.querySelector('[data-testid="replay"]:enabled') && window.gravehookSnapshot) {
          window.gravehookReadyMs = performance.now();
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true, attributes: true });
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?renderer=${renderer}`);
    await page.waitForFunction(() => window.gravehookReadyMs !== undefined);
    const { readyMs, resources } = await page.evaluate(() => ({
      readyMs: window.gravehookReadyMs,
      resources: ['navigation', 'resource'].flatMap(type => performance.getEntriesByType(type))
        .filter(entry => entry.name.startsWith(location.origin + '/') && entry.responseStatus === 200)
        .map(entry => ({ path: new URL(entry.name).pathname, bytes: entry.encodedBodySize })),
    }));
    const vendors = resources.filter(({ path }) => path.endsWith('-vendor.js'));
    assert.deepEqual(vendors.map(({ path }) => path), [`/${renderer}-vendor.js`]);
    const loadedBytes = resources.reduce((total, resource) => total + resource.bytes, 0);
    return { readyMs, loadedBytes };
  } finally {
    await context.close();
  }
}

try {
  browser = await chromium.launch();
  for (let i = 0; i < runs; i++) {
    // Alternate order to spread browser warm-up across both candidates.
    const order = i % 2 ? [...renderers].reverse() : renderers;
    for (const renderer of order) samples[renderer].push(await sample(renderer));
  }
  console.log(`Chromium ${browser.version()}, ${process.platform}/${process.arch}, ${viewport.width}×${viewport.height}, fresh context per navigation.`);
  for (const renderer of renderers) {
    const results = samples[renderer];
    const times = results.map(({ readyMs }) => readyMs);
    const median = [...times].sort((a, b) => a - b)[Math.floor(runs / 2)];
    const vendor = await readFile(new URL(`../dist/${renderer}-vendor.js`, import.meta.url));
    assert.ok(results.every(({ loadedBytes }) => loadedBytes === results[0].loadedBytes), 'Loaded payload varied between samples');
    console.log(`${renderer}: ready ${times.map(ms => ms.toFixed(1)).join(', ')} ms; median ${median.toFixed(1)} ms; loaded HTTP bodies ${results[0].loadedBytes} B; vendor ${vendor.length} B / ${gzipSync(vendor, { level: 9 }).length} B gzip -9.`);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
