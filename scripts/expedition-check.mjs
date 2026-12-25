import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createExpeditionRun } from '../dist/hollow-encounter.js';
import { hollowDepths } from '../dist/campaign-content.js';
import { serve } from './serve.mjs';
import { diveDriver } from './dive-driver.mjs';
import { replayDive } from './dive-replay.mjs';

const server = process.env.GRAVEHOOK_EXPEDITION_URL ? undefined : await serve();
const base = process.env.GRAVEHOOK_EXPEDITION_URL ?? 'http://127.0.0.1:' + server.address().port;
const passagesOnly = process.argv.includes('--passages');
const freshJourney = process.argv.includes('--journey');
const vergeOnly = process.argv.includes('--verge');
const portraitOnly = process.argv.includes('--portrait');
const bridgeOnly = process.argv.includes('--bridge');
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
  for (const touch of (portraitOnly ? [true] : freshJourney ? [false] : [false, true])) {
    const page = await browser.newPage({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(30000);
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
      let held = [], finger = false, previous;
      try {
        for (let i = 0; i < 140; i++) {
          const s = await state();
          if (done(s)) return;
          assert.equal(s.phase, 'steering', 'Unexpected latch on approach to ' + JSON.stringify(point));
          const dx = point.x - s.hook.x, dy = point.y - s.hook.y;
          if (touch) {
            // Regrip after a checkpoint or a cancelled platform gesture.
            if (finger && previous && (i % 12 === 0 || Math.hypot(s.hook.x - previous.x, s.hook.y - previous.y) < .1)) {
              await cd.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
              finger = false;
            }
            previous = s.hook;
            const d = Math.hypot(dx,dy);
            const scale = d < 42 ? .55 : Math.min(1, 68 / Math.max(1,d));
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
      for (let attempt = 0; attempt < 6 && (await state()).bank !== 'rib-landing'; attempt++) {
        await travel(hollowDepths.mooring, s => s.mooringOpen && Math.hypot(s.hook.x - 600, s.hook.y - 312) < 13);
        if (await ctl('dock').isVisible() && await ctl('dock').isEnabled()) {
          try { await (touch ? ctl('dock').tap({timeout:700}) : ctl('dock').press('Enter',{timeout:700})); }
          catch (e) { if (e.name !== 'TimeoutError') throw e; }
        }
        await page.clock.runFor(250);
      }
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
    if (bridgeOnly) {
      // This focused gate begins with the Jaw and Fork Landing already earned.
      await page.evaluate(async()=>{
        const m=await import('./contract.js'), store=(await import('./profile-store.js')).createProfileStore();
        const initial=(await store.load()).profile;
        let p=m.lockSurveyEquipment(m.beginSurvey(initial,41));
        p=m.discoverMooring(p,p.survey.attemptId);
        p=m.endSurvey(m.settleSurvey(p,p.survey.attemptId,'hauled','chain-eater',100));
        await store.save(initial,m.lockSurveyEquipment(m.beginSurvey(p,42,undefined,'standard','fork-landing')));
      });
      await page.reload();
      const verge=await diveDriver(page,touch);
      await verge.waitLive();
      assert.equal((await verge.state()).mooring.bank,'fork-landing');
      assert.equal(await page.locator('#dive-hollow-entry').isVisible(),false);
      await verge.steerTo({x:607,y:264},s=>s.hook.x>598);
      await verge.steerTo({x:602,y:565},s=>s.hook.y>553);
      await verge.steerTo({x:408,y:565},s=>Math.abs(s.hook.x-408)<9);
      await verge.steerTo({x:408,y:805},s=>s.hook.y>790);
      await verge.steerTo({x:312,y:840},s=>Math.hypot(s.hook.x-312,s.hook.y-840)<27);
      const vergeTrace=await page.evaluate(()=>window.gravehookDive.trace());
      for(const hz of [30,60]) assert.deepEqual(replayDive({...vergeTrace,expectedEvents:vergeTrace.events},hz),vergeTrace.snapshot);
      await verge.press('dive-hollow-entry');
      await stage.locator('canvas').waitFor();
      assert.equal((await saved()).campaign.active.order,'carry');
      assert.equal((await saved()).rewards.length,1);
      await page.reload();
      await stage.locator('canvas').waitFor();
      assert.deepEqual((await state()).hook,hollowDepths.entry);
      assert.equal((await saved()).survey.status,'retreated');
      assert.deepEqual(errors,[]);
      console.log((touch?'Portrait touch':'Keyboard')+' steered from earned Fork Landing to the Verge chamber passage, crossed into the Hollow and resumed there after reload. Prior Chain-Eater and landing supplied by fixture.');
      await page.close();
      continue;
    }
    if (passagesOnly) {
      await page.evaluate(async () => {
        const m = await import('./contract.js'), store = (await import('./profile-store.js')).createProfileStore();
        const current = (await store.load()).profile;
        let p = m.beginSurvey(current, 100);
        p = m.settleSurvey(p, p.survey.attemptId, 'hauled', 'chain-eater', 100);
        await store.save(current, m.endSurvey(p));
      });
      await page.evaluate(async()=>{
        const m=await import('./expedition-profile.js'), store=(await import('./profile-store.js')).createProfileStore();
        const current=(await store.load()).profile;
        let p=current;
        for(const [order,boss] of [['mawspawn','mawspawn'],['ossuary-saint','ossuary-saint']]) {
          p=m.startExpedition(p,order,42);
          const id=p.campaign.active.id;
          p=m.settleExpeditionEvent(p,id,{type:'mooring-reached'});
          p=m.settleExpeditionEvent(p,id,{type:'banked',targetId:boss});
        }
        await store.save(current,p);
      });
      await page.reload();
    } else {
      // The full gate starts with an empty IndexedDB. The focused passages-only
      // regression above uses two prior clears to reach the chamber controls quickly.
      const verge = await diveDriver(page,touch);
      assert.equal((await saved()).rewards.length,0);
      await verge.press('survey-action');
      await verge.view('preview');
      await verge.press('survey-action');
      await verge.waitLive();
      await verge.steerTo({x:408,y:245},s=>s.hook.y>230);
      const landing={x:552,y:264};
      for(let visit=0;visit<5 && (await verge.state()).mooring.bank!=='fork-landing';visit++) {
        await verge.steerTo(landing,s=>Math.hypot(s.hook.x-landing.x,s.hook.y-landing.y)<12);
        await verge.press('dive-dock');
        await page.clock.runFor(200);
      }
      assert.equal((await verge.state()).mooring.bank,'fork-landing');
      for(let read=0;read<60;read++) {
        if((await saved()).survey.origin.x===landing.x) break;
        await page.clock.runFor(80);
      }
      assert.deepEqual((await saved()).survey.origin,landing);
      await page.reload();
      await verge.waitLive();
      assert.deepEqual((await verge.state()).route[0],landing);
      console.log('Fork Landing saved and resumed.');
      // Follow the 30-Hz control sequence for the right fork. The final three
      // legs react to the moving boss's live chase and evasion cues.
      const field=page.locator('#dive-stage');
      await field.focus();
      const clockAt=await page.evaluate(()=>Date.now());
      await page.clock.pauseAt(new Date(clockAt+1000));
      const start=(await verge.state()).tick;
      let lastKey, fieldFinger=false;
      const axes={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
      const heading=async(key)=>{
        if (touch && fieldFinger) {
          await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          fieldFinger=false;
        } else if(!touch && lastKey) await page.keyboard.up(lastKey);
        lastKey=key;
        if (!touch && key) await page.keyboard.down(key);
      };
      const until=async(condition,limit)=>{
        for(let n=0;n<limit;n++) {
          const s=await verge.state();
          if(condition(s)) return;
          if(s.phase!=='steering') break;
          if(touch && lastKey) {
            const [dx,dy]=axes[lastKey];
            const aim=await page.evaluate(p=>window.gravehookDive.worldToScreen(p),{x:s.hook.x+dx*65,y:s.hook.y+dy*65});
            await cd.send('Input.dispatchTouchEvent',{type:fieldFinger?'touchMove':'touchStart',touchPoints:[aim]});
            fieldFinger=true;
          }
          await page.clock.runFor(33);
        }
        const t=await page.evaluate(()=>window.gravehookDive.trace());
        assert.fail('Verge approach '+JSON.stringify({hook:t.snapshot.hook,route:t.snapshot.route,length:t.snapshot.length,
          phase:t.snapshot.phase,events:t.events.slice(-10),reach:t.snapshot.reach,checkpoint:t.checkpoint,tuning:t.tuning}));
      };
      await heading('ArrowRight'); await until(s=>s.tick>=start+13,24);
      await heading('ArrowDown'); await until(s=>s.tick>=start+80,76);
      await heading('ArrowLeft'); await until(s=>s.tick>=start+115,43);
      await heading('ArrowDown'); await until(s=>s.encounter?.cue.startsWith('It is following'),85);
      await heading('ArrowUp'); await until(s=>s.encounter?.cue.startsWith('The Chain-Eater is tired'),48);
      const tired=(await verge.state()).targets.find(t=>t.id==='chain-eater');
      await heading();
      await verge.steerTo(tired,s=>s.phase==='latched');
      await page.clock.resume();
      assert.equal((await verge.state()).contact.targetId,'chain-eater');
      console.log('Chain-Eater latched after evasion.');
      const toggle=page.locator('#dive-toggle');
      if(!await toggle.isVisible()) await press(page.locator('details:has(#dive-toggle) > summary'));
      await toggle.check();
      for(let i=0;i<900;i++) {
        const s=await verge.state();
        if(s.phase==='hauled') break;
        assert.ok(s.phase==='latched' || s.phase==='reeling','Failed Verge fight: '+s.phase);
        const pulling=s.phase==='reeling';
        const hold=!s.threat && s.capture.tension<(pulling?66:20);
        if(hold!==pulling) await verge.press('dive-reel');
        await page.clock.runFor(300);
      }
      await verge.view('breach');
      const first=await page.evaluate(()=>window.gravehookDive.trace());
      for(const rate of [30,60]) assert.deepEqual(replayDive({...first,expectedEvents:first.events},rate),first.snapshot);
      assert.equal((await saved()).rewards[0].item.provenance.species,'chain-eater');
      await verge.press('survey-retreat');
      await verge.view('workshop');
      console.log((touch?'Touch':'Keyboard')+' banked the Chain-Eater from an empty profile with the starter rig.');
      if(vergeOnly) { await page.close(); continue; }
      if (freshJourney) {
        await enter('mawspawn');
        await dock();
        for(const [x,y] of [[590,504],[360,504],[360,745]]) await travel({x,y});
        await travel({x:408,y:792},s=>s.phase==='latched');
        await haul();
        await ctl('orders').waitFor();
        verify(await trace());
        assert.deepEqual((await saved()).campaign.history.at(-1).banked,['mawspawn']);
        console.log('First Mawspawn haul opened the Ossuary.');
      } else {
        await page.reload();
        await enter('herd');
        await dock();
        verify(await trace());
        await page.waitForFunction(async () => Boolean((await (await import('./profile-store.js')).createProfileStore().peek()).campaign?.active));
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
        await page.waitForFunction(async () => Boolean((await (await import('./profile-store.js')).createProfileStore().peek()).campaign?.active));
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
        await press(page.locator('#build-bench summary').filter({hasText:'Fit individual parts'}));
        await page.locator('#build-winch').selectOption('maw-spring');
        await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).buildLoadout?.winch === 'maw-spring');
        const equipped = await saved();
        await page.goto(base + '/?mode=practice');
        await press(page.locator('#dive-loadout summary'));
        await page.locator('#dive-practice-rig').selectOption('saved');
        await press(page.locator('#dive-fit:enabled'));
        assert.ok((await page.evaluate(() => window.gravehookDive.trace())).tuning.reelSpeed > 98);
        assert.deepEqual(await saved(), equipped);
      }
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
      for (const [x,y] of [[216,408],[360,408],[360,456],[360,729]]) await travel({x,y});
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
      if (freshJourney) {
        const profile = await saved();
        assert.deepEqual(profile.rewards.map(r=>r.item.provenance.species),['chain-eater']);
        assert.deepEqual(profile.campaign.history.flatMap(r=>r.banked),['mawspawn','ossuary-saint','hollow-leviathan']);
        assert.equal(profile.campaign.active,undefined);
        assert.deepEqual(errors,[]);
        console.log((touch ? 'Fresh portrait touch' : 'Fresh keyboard') + ' journey passed. One local profile banked all four bosses in order and retained the Leviathan trophy after reload. Seed 42, starter gear, no injected progress.');
        await page.close();
        continue;
      }
    }
    await enter('mawspawn', 'rib-landing');
    assert.equal(await ctl('cross').isVisible(),false);
    for(const [x,y] of [[590,504],[360,504],[360,692],[504,692]]) await travel({x,y});
    await travel({x:504,y:792},s=>s.exit?.nearby);
    await act('cross');
    await page.waitForFunction(async()=>(await (await import('./profile-store.js')).createProfileStore().peek()).campaign.active?.order==='ossuary-carry');
    await page.clock.runFor(180);
    const past=()=>page.evaluate(()=>window.gravehookExpedition.previousTrace());
    verify(await past());
    assert.equal((await past()).snapshot.phase,'crossed');
    assert.equal((await state()).bank,'entry');
    for(const [x,y] of [[216,172],[216,360]]) await travel({x,y});
    await act('dock');
    await page.clock.runFor(200);
    for(const [x,y] of [[216,417],[504,444],[504,620]]) await travel({x,y});
    await travel({x:504,y:744},s=>s.exit?.nearby);
    await act('cross');
    await page.waitForFunction(async()=>(await (await import('./profile-store.js')).createProfileStore().peek()).campaign.active?.order==='veil-leviathan');
    await page.clock.runFor(180);
    verify(await past());
    await page.reload();
    await stage.locator('canvas').waitFor();
    assert.equal((await state()).bank,'entry');
    assert.equal((await saved()).campaign.active.order,'veil-leviathan');
    assert.deepEqual(errors, []);
    if (!passagesOnly) console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' carried and banked the reliquary, resumed at a checkpoint, herded the school, stunned the Mawspawn, cleared brood and fitted its spring for Verge practice. The Salt Witness bargain, Saint pry and three-stage Leviathan reached their saved outcomes. Checkpoint traces matched at 30/60 fps.');
    console.log((touch ? 'Portrait touch' : 'Desktop keyboard') + ' crossed two physically reached boss passages; outgoing traces replayed and the Veil entry survived reload.');
    await page.close();
  }
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
}
