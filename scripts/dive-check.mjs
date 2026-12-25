import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createDiveRun } from '../dist/dive.js';
import { clearSegment } from '../dist/cavern.js';
import { serve } from './serve.mjs';

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch,
      reducedMotion: touch ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    await page.goto('http://127.0.0.1:' + server.address().port + '/?mode=practice&seed=42');
    await page.waitForFunction(() => window.gravehookDive?.snapshot().phase === 'steering');
    await page.clock.pauseAt(await page.evaluate(() => new Date(Date.now() + 1000).toISOString()));
    const state = () => page.evaluate(() => window.gravehookDive.snapshot());
    const frames = async n => {
      for (let i = 0; i < n; i++) await page.clock.fastForward(34);
    };
    const stage = page.locator('#dive-stage');
    const session = await page.context().newCDPSession(page);
    const screen = point => page.evaluate(p => window.gravehookDive.worldToScreen(p), point);
    const finger = async (type, point) => {
      const touchPoints = point ? [await screen(point)] : [];
      await session.send('Input.dispatchTouchEvent', { type, touchPoints });
    };
    const initial = await state();
    if (touch) {
      await stage.scrollIntoViewIfNeeded();
      await finger('touchStart', {x: initial.hook.x, y: initial.hook.y + 80});
      await frames(8);
      await finger('touchCancel');
      await frames(25);
      const stopped = await state();
      await frames(12);
      assert.deepEqual((await state()).hook, stopped.hook, 'cancelled steering drifts to a stop');
      await finger('touchStart', {x: stopped.hook.x, y: stopped.hook.y + 80});
      await frames(4);
      const bounds = await stage.boundingBox();
      await session.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:bounds.x + 20,y:bounds.y - 5}]});
      await frames(12);
      const outside = await state();
      assert.deepEqual(outside.velocity, {x:0,y:0}, 'leaving the cavern cancels a captured steering gesture');
      await finger('touchMove', {x: outside.hook.x, y: outside.hook.y + 80});
      await frames(4);
      assert.deepEqual((await state()).hook, outside.hook, 're-entry requires a fresh press');
      await finger('touchEnd');
      await finger('touchStart', {x: outside.hook.x, y: outside.hook.y + 90});
    } else {
      await stage.focus();
      await page.keyboard.down('ArrowDown');
    }
    let current = await state();
    const turnDepth = touch ? 215 : 191;
    for (let i = 0; i < 120 && current.hook.y < turnDepth; i++) {
      if (touch) await finger('touchMove', {x: current.hook.x, y: current.hook.y + 80});
      await frames(1);
      current = await state();
    }
    assert.ok(current.hook.y >= turnDepth, 'reached first fork');
    if (!touch) {
      await page.keyboard.up('ArrowDown');
      await page.keyboard.down('ArrowLeft');
    }
    for (let i = 0; i < 100 && current.phase === 'steering'; i++) {
      if (touch) {
        const prey = current.targets.find(t => t.id === 'wisp');
        await finger('touchMove', {x: prey.x, y: prey.y});
      }
      await frames(1);
      current = await state();
    }
    assert.equal(current.phase, 'latched', JSON.stringify({touch,hook:current.hook, phase: current.phase}));
    assert.equal(current.contact.targetId, 'wisp');
    await frames(8);
    assert.equal((await state()).phase, 'latched', 'the steering press must never reel');
    if (touch) await finger('touchEnd');
    else await page.keyboard.up('ArrowLeft');
    const route = current.route;
    for (let i = 1; i < route.length; i++) assert.ok(clearSegment(route[i - 1], route[i], 5));
    if (touch) {
      const box = await page.locator('#dive-reel').boundingBox();
      await session.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x:box.x + box.width / 2,y:box.y + box.height / 2}]});
      await frames(3);
      await session.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:box.x + box.width / 2 + 35,y:box.y + box.height / 2}]});
    } else {
      await page.keyboard.down('Space');
      await frames(3);
      await page.keyboard.down('ArrowRight');
    }
    await frames(4);
    const loaded = await page.evaluate(() => window.gravehookDive.chainPose().chain);
    const loadedLength = loaded.slice(1).reduce((total,p,i) => total + Math.hypot(p.x-loaded[i].x,p.y-loaded[i].y),0);
    assert.ok(loadedLength < (await state()).length + 8, 'loaded links take up the free return loop');
    if (!touch) await page.keyboard.up('ArrowRight');
    for (let i = 0; i < 700; i += 5) {
      await frames(5);
      current = await state();
      if (current.phase === 'hauled' || current.phase === 'broken') break;
    }
    if (touch) await finger('touchEnd');
    else await page.keyboard.up('Space');
    assert.equal(current.phase, 'hauled');
    const downloaded = page.waitForEvent('download');
    await page.locator('#dive-trace').click();
    const file = await downloaded;
    const trace = JSON.parse(await readFile(await file.path(), 'utf8'));
    assert.equal(trace.version, 3);
    assert.equal(await page.evaluate(() => Phaser.VERSION), '4.3.0');
    assert.deepEqual(trace.snapshot, current);
    assert.ok(trace.scrollingFrames.frames > 0 && trace.scrollingFrames.elapsedMs > 0);
    assert.ok(trace.commands.some(c => c.type === 'swing' && c.x > 0));
    assert.match(file.suggestedFilename(), /gravehook-verge-42-tick-/);

    for (const fps of [30, 60]) {
      const run = createDiveRun(trace.seed, trace.commands, trace.tuning, trace.version);
      for (let frame = 0; frame < current.tick * fps / 30; frame++) run.advance(1000 / fps);
      assert.deepEqual(run.snapshot(), current);
      assert.deepEqual(run.events(), trace.events);
    }
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' steered, latched Wisp, hauled and matched 30/60 fps replay at tick ' + current.tick);
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
