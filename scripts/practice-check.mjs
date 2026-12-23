import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { practiceEncounter, starterRig } from '../dist/practice.js';
import { createRun } from '../dist/run.js';
import { serve } from './serve.mjs';

import { play } from './test-cast.mjs';

async function exercise(page, species, hook, expected, respond = false) {
  await page.locator('#hunt').selectOption(species);
  await page.locator('#hook').selectOption(hook);
  await page.locator('#aim-target').selectOption(species + '-shallow');
  const actual = await play(page.getByTestId('cast'), { respond, expected });
  assert.equal(actual.state.phase, expected);
  if (respond) {
    for (const suffix of ['', ' · Phase 2']) {
      assert.ok(actual.labels.includes('Incoming · Bite incoming · Release' + suffix));
      assert.ok(actual.labels.includes('Active · Biting the chain' + suffix));
    }
    assert.equal(actual.state.capture.integrity, 100);
    assert.ok(actual.commands.some(c => c.type === 'reel-stop'));
  } else if (expected === 'broken') {
    assert.deepEqual(actual.commands.map(c => c.type), ['cast', 'reel-start']);
  } else if (expected === 'latched') {
    assert.equal(actual.state.contact.targetId, 'shardback-shallow');
  }
  const [download] = await Promise.all([
    page.waitForEvent('download'), page.getByTestId('save-trace').click(),
  ]);
  const trace = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(trace.seed, 42);
  assert.equal(trace.ticksPerSecond, 30);
  assert.deepEqual(trace.encounter, practiceEncounter(species, { ...starterRig, hook }));
  assert.deepEqual(trace.commands, actual.commands);
  assert.deepEqual(trace.events, actual.events);
  assert.deepEqual(trace.ticks, actual.ticks);
  const replay = createRun(trace.seed, trace.commands, trace.encounter);
  for (let frame = 0; frame < actual.state.tick * 2; frame++) replay.advance(1000 / 60);
  assert.deepEqual(replay.snapshot(), actual.state);
  assert.deepEqual(replay.events(), trace.events);
  if (process.env.GRAVEHOOK_TRACE_DIR) {
    await download.saveAs(join(process.env.GRAVEHOOK_TRACE_DIR, expected + '-' + download.suggestedFilename()));
  }
  console.log(species, hook, expected, 'at tick', actual.state.tick, '· download and 60 fps replay agree');
}

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + server.address().port + '/?renderer=phaser');
  await page.waitForFunction(() => window.gravehookSnapshot?.phase === 'ready');
  assert.ok(await page.locator('#shaft canvas').isVisible());
  await page.getByTestId('reel-toggle').check();
  await exercise(page, 'chain-eater', 'iron-hook', 'broken');
  await page.setViewportSize({ width: 390, height: 844 });
  await exercise(page, 'chain-eater', 'iron-hook', 'hauled', true);
  await exercise(page, 'shardback', 'iron-hook', 'deflected');
  await exercise(page, 'shardback', 'piercing-hook', 'latched');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
