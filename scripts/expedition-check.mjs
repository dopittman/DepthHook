import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createExpeditionRun } from '../dist/hollow-encounter.js';
import { hollowDepths } from '../dist/campaign-content.js';
import { serve } from './serve.mjs';

const server = process.env.GRAVEHOOK_EXPEDITION_URL ? undefined : await serve();
const base = process.env.GRAVEHOOK_EXPEDITION_URL ?? 'http://127.0.0.1:' + server.address().port;
let browser;
function verify(trace) {
  for (const rate of [30, 60]) {
    const run = createExpeditionRun(trace.options);
    try {
      for (const cmd of trace.commands) run.enqueue(cmd);
      for (let i = 0; i < Math.ceil(trace.endTick * rate / 30); i++) run.advance(1000 / rate);
      assert.deepEqual(run.snapshot(), trace.snapshot);
      assert.deepEqual(run.events(), trace.events);
    } finally { run.dispose(); }
  }
}
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  for (const touch of [false, true]) {
    const page = await browser.newPage({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.clock.install();
    await page.goto(base + '/?seed=42');
    const ctl = id => page.locator('#hollow-' + id);
    const press = el => touch ? el.tap() : el.press('Enter');
    const act = async id => { await page.locator('#hollow-' + id + ':enabled').waitFor(); await press(ctl(id)); };
    const state = () => page.evaluate(() => window.gravehookExpedition.snapshot() ?? window.gravehookExpedition.trace().snapshot);
    const trace = () => page.evaluate(() => window.gravehookExpedition.trace());
    const saved = () => page.evaluate(async () => (await import('./profile-store.js')).createProfileStore().peek());
    const cd = await page.context().newCDPSession(page);
    const stage = ctl('stage');
    async function travel(point, done = s => Math.hypot(point.x - s.hook.x, point.y - s.hook.y) < 14) {
      await stage.scrollIntoViewIfNeeded();
      await stage.focus();
      let held = [], finger = false;
      try {
        for (let i = 0; i < 140; i++) {
          const s = await state();
          if (done(s)) return;
          assert.equal(s.phase, 'steering', 'Unexpected latch on approach to ' + JSON.stringify(point));
          const dx = point.x - s.hook.x, dy = point.y - s.hook.y;
          if (touch) {
            const scale = Math.min(1, 68 / Math.max(1, Math.hypot(dx, dy)));
            const aim = await page.evaluate(p => window.gravehookExpedition.worldToScreen(p), { x: s.hook.x + dx * scale, y: s.hook.y + dy * scale });
            await cd.send('Input.dispatchTouchEvent', { type: finger ? 'touchMove' : 'touchStart', touchPoints: [aim] });
            finger = true;
          } else {
            const next = [];
            if (Math.abs(dx) >= 7) next.push(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
            if (Math.abs(dy) >= 7) next.push(dy > 0 ? 'ArrowDown' : 'ArrowUp');
            for (const k of held.filter(k => !next.includes(k))) await page.keyboard.up(k);
            for (const k of next.filter(k => !held.includes(k))) await page.keyboard.down(k);
            held = next;
          }
          await page.clock.runFor(100);
        }
        assert.fail('Location not reached ' + JSON.stringify({ point, state: await state() }));
      } finally {
        if (finger) await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        for (const k of held) await page.keyboard.up(k);
      }
    }
    async function enter(order, departure = 'entry') {
      if (!await ctl('order').isVisible()) await press(ctl('orders').locator('summary').first());
      await ctl('order').selectOption(order);
      await ctl('start').selectOption(departure);
      await act('launch');
      console.log((touch ? 'Touch' : 'Keyboard') + ' launched ' + order + ' from ' + departure);
      await stage.locator('canvas').waitFor();
      await page.clock.runFor(100);
    }
    async function dock() {
      await travel({ x: 408, y: 216 });
      await travel({ x: 600, y: 264 });
      await travel(hollowDepths.mooring, s => s.mooringOpen && Math.hypot(s.hook.x - 600, s.hook.y - 312) < 10);
      await page.clock.runFor(160);
      await act('dock');
      await page.clock.runFor(300);
      assert.equal((await state()).bank, 'rib-landing');
    }
    async function haul() {
      for (let i = 0; i < 420; i++) {
        const s = await state();
        if (s.phase === 'banked' || s.phase === 'hauled') return;
        assert.ok(s.phase === 'latched' || s.phase === 'reeling', s.phase);
        if (s.armor?.eligible) await act('pry');
        if (s.adds.length && s.tension <= 50) await act('utility');
        const pulling = s.phase === 'reeling';
        const hold = !s.cue.startsWith('Lunge!') && (!s.armor || s.armor.open) && s.tension < (pulling ? 68 : 24);
        if (hold !== pulling) await act('reel');
        await page.clock.runFor(600);
      }
      assert.fail('Haul stalled ' + JSON.stringify(await state()));
    }
    await ctl('gate').waitFor();
    assert.match(await ctl('gate').textContent(), /Bank the Chain-Eater/);
    assert.ok(!await ctl('launch').isVisible());
    await page.evaluate(async () => {
      const m = await import('./contract.js'), store = (await import('./profile-store.js')).createProfileStore();
      const current = (await store.load()).profile;
      let p = m.beginSurvey(current, 100);
      p = m.settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 100);
      await store.save(current, m.endSurvey(p));
    });
    await page.reload();
    await enter('herd');
    await dock();
    verify(await trace());
    await page.reload();
    await stage.locator('canvas').waitFor();
    assert.equal((await state()).bank, 'rib-landing');
    await act('retreat');
    await ctl('orders').waitFor();
    assert.equal((await saved()).campaign.history[0].outcome, 'retreated');
    await enter('expedition');
    await travel({ x: 408, y: 216 });
    await travel({ x: 216, y: 264 }, s => s.phase === 'latched');
    await haul();
    await ctl('continue').waitFor();
    verify(await trace());
    await page.reload();
    await stage.locator('canvas').waitFor();
    assert.deepEqual((await state()).banked, ['reliquary']);
    await dock();
    await travel({ x: 505, y: 312 });
    await travel({ x: 505, y: 525 });
    const penned = s => s.cue.startsWith('The school is penned') || s.phase === 'latched';
    async function driveSchool(y) {
      await travel({ x: 709, y }, s => penned(s) || s.hook.x > 700);
    }
    await driveSchool(525);
    // Circle behind any stray bells via the lower side of the nursery. Approaching
    // straight from the east would drive them away from the pocket.
    for (let sweep = 0; sweep < 4 && !penned(await state()); sweep++) {
      const stray = (await state()).school.filter(j => Math.hypot(j.x - 696, j.y - 504) > 42).sort((a, b) => a.x - b.x)[0];
      assert.ok(stray);
      const west = Math.max(298, stray.x - 85);
      await travel({ x: 702, y: 567 });
      await travel({ x: west, y: 567 });
      await travel({ x: west, y: stray.y });
      await driveSchool(stray.y);
    }
    assert.ok(penned(await state()), 'School returned to the nursery');
    const school = (await state()).targets.find(t => t.id === 'bell-jellies');
    if ((await state()).phase !== 'latched') await travel(school, s => s.phase === 'latched');
    await haul();
    await act('continue');
    await page.clock.runFor(120);
    await travel({ x: 590, y: 504 });
    await travel({ x: 360, y: 504 });
    await travel({ x: 360, y: 745 });
    await travel({ x: 408, y: 792 }, s => s.phase === 'latched');
    await haul();
    await ctl('orders').waitFor();
    const finalTrace = await trace();
    verify(finalTrace);
    for (const type of ['school-penned', 'lunge-warned', 'mantle-stunned', 'brood-spawned', 'brood-cleared', 'hauled']) {
      assert.ok(finalTrace.events.some(e => e.type === type), type);
    }
    const complete = await saved();
    assert.deepEqual(complete.campaign.history.at(-1).banked, ['reliquary', 'bell-jellies', 'mawspawn']);
    assert.equal(complete.campaign.history.at(-1).seed, 43);
    assert.match(await ctl('materials').textContent(), /4 Mantle plate/);
    await page.reload();
    await page.locator('#survey-action:enabled').waitFor();
    await press(page.locator('#build-bench details summary'));
    await page.locator('#build-winch').selectOption('maw-spring');
    await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).buildLoadout?.winch === 'maw-spring');
    const equipped = await saved();
    await page.goto(base + '/?mode=practice');
    await press(page.locator('#dive-loadout summary'));
    await page.locator('#dive-practice-rig').selectOption('saved');
    await press(page.locator('#dive-fit:enabled'));
    assert.ok((await page.evaluate(() => window.gravehookDive.trace())).tuning.reelSpeed > 98);
    assert.deepEqual(await saved(), equipped);
    await page.goto(base + '/?seed=42');
    await enter('ossuary-bargain');
    await travel({ x: 216, y: 172 });
    await travel({ x: 216, y: 360 });
    await act('dock');
    await page.clock.runFor(200);
    await page.reload();
    await stage.locator('canvas').waitFor();
    assert.equal((await state()).bank, 'choir-landing');
    await travel({ x: 264, y: 456 }, s => s.bargain === 'offered');
    const choice = touch ? 'free' : 'trade';
    await act(choice);
    await ctl('orders').waitFor();
    assert.equal((await saved()).campaign.history.at(-1).bargain, choice);
    verify(await trace());
    await enter('ossuary-saint', 'choir-landing');
    for (const [x,y] of [[216,417],[504,444],[504,620],[408,770]]) await travel({x,y});
    for (let i = 0; i < 40 && !(await state()).armor?.eligible; i++) await page.clock.runFor(100);
    await act('pry');
    await page.clock.runFor(100);
    assert.equal((await state()).contact, 'ossuary-saint');
    await haul();
    await ctl('orders').waitFor();
    verify(await trace());
    assert.match(await ctl('materials').textContent(), /Saint seal/);
    await enter('veil-leviathan');
    for (const [x,y] of [[360,168],[216,168],[216,312]]) await travel({x,y});
    await act('dock');
    await page.clock.runFor(300);
    for (const [x,y] of [[216,408],[360,456],[360,729]]) await travel({x,y});
    await travel({x:408,y:792}, s => s.phase === 'latched');
    await haul();
    await ctl('orders').waitFor();
    const pinnacle = await trace();
    verify(pinnacle);
    assert.equal(pinnacle.events.filter(e => e.type === 'phase-changed').length, 2);
    assert.ok(pinnacle.events.some(e => e.type === 'brood-cleared'));
    assert.match(await ctl('materials').textContent(), /Leviathan trophy/);
    await page.reload();
    await ctl('result').waitFor();
    assert.match(await ctl('result').textContent(), /line goes slack/);
    assert.deepEqual(errors, []);
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' carried and banked the reliquary, resumed at a checkpoint, herded the school, stunned the Mawspawn, cleared brood and fitted its spring for Verge practice. The Salt Witness bargain, Saint pry and three-stage Leviathan reached their saved outcomes. Checkpoint traces matched at 30/60 fps.');
    await page.close();
  }
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
