import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { expectedContact, fixture } from '../dist/fixture.js';
import { createRun } from '../dist/run.js';
import { replay } from './replay.mjs';
import { serve } from './serve.mjs';

const expected = replay(30);
assert.deepEqual(expected.contact, expectedContact);
assert.deepEqual(replay(60), expected);

const desktop = { width: 1280, height: 800 };
const portrait = { width: 390, height: 844 };

async function screenPoint(canvas, x, y) {
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  return { x: box.x + x * box.width / 360, y: box.y + y * box.height / 560 };
}

async function terminal(page) {
  await page.waitForFunction(() => ['latched', 'missed'].includes(window.gravehookSnapshot?.phase),
    null, { timeout: 5000 });
  return page.evaluate(() => window.gravehookSnapshot);
}

async function checkResult(page, state) {
  const result = page.getByTestId('result');
  assert.ok(await result.isVisible(), 'Replay result must be visible');
  const label = await result.innerText();
  assert.ok(label.includes(state.contact.targetId));
  assert.match(label, new RegExp('\\b' + state.contact.tick + '\\b'));
}

async function checkSchedules(browser, baseURL) {
  assert.ok(fixture.expectedEvents?.length, 'Replay fixture must declare expected events');
  const page = await browser.newPage({ viewport: desktop });
  try {
    await page.goto(baseURL);
    const button = page.getByTestId('replay');
    await page.waitForFunction(() => window.gravehookSnapshot?.phase === 'ready');
    assert.equal(await page.locator('#renderer').inputValue(), 'phaser');
    assert.ok(await button.isEnabled());
    for (const fps of [30, 60]) {
      const frames = await button.evaluate((button, fps) => {
        // Phaser has finished booting. Control the clock only while the scene plays this cast.
        const request = window.requestAnimationFrame;
        const cancel = window.cancelAnimationFrame;
        const pending = new Map();
        let nextId = 0;
        let now = 0;
        const frames = [];
        try {
          window.requestAnimationFrame = callback => {
            pending.set(++nextId, callback);
            return nextId;
          };
          window.cancelAnimationFrame = id => pending.delete(id);
          Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
          button.click();
          for (let frame = 1; pending.size && frame <= fps * 5; frame++) {
            // Round up to the next microsecond so whole ticks land on their boundary.
            now = Math.ceil(frame * 1_000_000 / fps) / 1000;
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) callback(now);
            const { tick, phase } = window.gravehookSnapshot;
            frames.push({ tick, phase });
          }
        } finally {
          window.requestAnimationFrame = request;
          window.cancelAnimationFrame = cancel;
          delete performance.now;
        }
        return frames;
      }, fps);
      const state = replay(fps);
      const framesPerTick = fps / 30;
      assert.equal(frames.length, state.tick * framesPerTick, 'Frame count at ' + fps + ' fps');
      frames.forEach(({ tick, phase }, index) => {
        assert.equal(tick, Math.floor((index + 1) / framesPerTick));
        assert.equal(phase, tick === 0 ? 'ready' : tick === state.tick ? state.phase : 'casting');
      });
      assert.deepEqual(await page.evaluate(() => window.gravehookSnapshot), state);
      assert.deepEqual(await page.evaluate(() => window.gravehookCommands), fixture.commands);
      assert.deepEqual(await page.evaluate(() => window.gravehookEvents), fixture.expectedEvents);
      await checkResult(page, state);
      await checkMarks(page, page.locator('#shaft canvas'), state);
      console.log(`Phaser replay at ${fps} fps: ${frames.length} frames, ${state.contact.targetId} at tick ${state.tick}.`);
    }
  } finally {
    await page.close();
  }
}

// Read the composited screenshot so WebGL drawing-buffer retention is irrelevant.
async function checkMarks(page, canvas, state) {
  const target = state.targets.find(target => target.id === state.contact.targetId);
  const samples = [
    { name: 'chain midpoint', x: (180 + state.hook.x) / 2, y: (30 + state.hook.y) / 2 },
    { name: 'latch ring', x: target.x + target.radius * 1.38, y: target.y },
  ];
  const png = (await canvas.screenshot({ scale: 'css' })).toString('base64');
  const missing = await page.evaluate(async ({ png, samples }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    return samples.filter(point => {
      const x = Math.round(point.x * image.width / 360);
      const y = Math.round(point.y * image.height / 560);
      const { data } = context.getImageData(x - 3, y - 3, 7, 7);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 140 && data[i] > data[i + 1] + 26 && data[i + 1] > data[i + 2] + 30) return false;
      }
      return true;
    }).map(point => point.name);
  }, { png, samples });
  assert.deepEqual(missing, [], 'Expected amber marks at replay world positions');
}

async function checkManual(page, canvas, touch, aim, phase) {
  const { x, y } = await screenPoint(canvas, aim.x, aim.y);
  if (touch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  const commands = await page.evaluate(() => window.gravehookCommands);
  assert.equal(commands.length, 1);
  const [command] = commands;
  assert.equal(command.tick, 1);
  assert.equal(command.type, 'cast');
  assert.ok(Math.hypot(command.aim.x - aim.x, command.aim.y - aim.y) < 2,
    'Pointer did not map to intended world aim: ' + JSON.stringify(command));
  const actual = await terminal(page);
  assert.equal(actual.phase, phase);
  assert.deepEqual(actual, createRun(fixture.seed, commands).advance(2000));
}

async function checkCancelled(page, canvas, touch) {
  const point = await screenPoint(canvas, 180, 300);
  if (touch) {
    const session = await page.context().newCDPSession(page);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await session.detach();
  } else {
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x - 5, point.y);
    await page.mouse.up();
  }
  assert.deepEqual(await page.evaluate(() => window.gravehookCommands), []);
  assert.equal(await page.evaluate(() => window.gravehookSnapshot.phase), 'ready');
}

async function exercise(browser, baseURL, renderer, touch) {
  const viewport = touch ? portrait : desktop;
  const page = await browser.newPage({ viewport, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    const path = renderer === 'phaser' && !touch ? '/' : '/?renderer=' + renderer;
    await page.goto(baseURL + path);
    await page.waitForFunction(() => window.gravehookSnapshot?.phase === 'ready');
    const vendors = await page.evaluate(() => performance.getEntriesByType('resource')
      .map(entry => new URL(entry.name).pathname).filter(path => path.endsWith('-vendor.js')));
    assert.deepEqual(vendors, ['/' + renderer + '-vendor.js']);
    const canvas = page.locator('#shaft canvas');
    assert.ok(await canvas.isVisible());
    await checkCancelled(page, canvas, touch);
    await checkManual(page, canvas, touch, { x: 30, y: 400 }, 'missed');
    await page.getByTestId('replay').click();
    assert.deepEqual(await terminal(page), expected);
    assert.deepEqual(await page.evaluate(() => window.gravehookCommands), fixture.commands);
    await checkResult(page, expected);
    await checkMarks(page, canvas, expected);

    const before = await canvas.boundingBox();
    await page.setViewportSize(touch ? { width: 326, height: 700 } : portrait);
    const after = await canvas.boundingBox();
    assert.ok(Math.abs(before.width - after.width) > 10, 'Resize must change the canvas width');
    await checkMarks(page, canvas, expected);
    await checkManual(page, canvas, touch, { x: 180, y: 500 }, 'latched');
    assert.deepEqual(await page.evaluate(() => window.gravehookSnapshot.contact), expectedContact);
    assert.deepEqual(errors, []);
    console.log(renderer, viewport, touch ? 'touch' : 'mouse', 'replay, hit/miss, cancel or outside release, and resize passed.');
  } finally {
    await page.close();
  }
}

const server = await serve();
let browser;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  console.log('Chromium', browser.version());
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  await checkSchedules(browser, baseURL);
  for (const renderer of ['pixi', 'phaser']) {
    for (const touch of [false, true]) await exercise(browser, baseURL, renderer, touch);
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
