import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {serve} from './serve.mjs';
import {diveDriver} from './dive-driver.mjs';
import {replayDive} from './dive-replay.mjs';
const server=await serve(), base='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
  for(const touch of [false,true]) {
    const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1280,height:800},reducedMotion:'reduce'});
    const {state,press,steerTo,saved}=await diveDriver(page,touch);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const choose=async(locator)=>touch?locator.tap():locator.press('Enter');
    await page.clock.install();
    await page.goto(base+'/?seed=42');
    await page.locator('#survey-action:enabled').waitFor();
    assert.equal(await page.locator('#field-kit-bench').isVisible(),false);
    await page.evaluate(async()=>{
      const m=await import('./contract.js'), store=(await import('./profile-store.js')).createProfileStore();
      const before=(await store.load()).profile;
      const run=m.beginSurvey(before,42);
      await store.save(before,m.endSurvey(m.settleSurvey(run,run.survey.attemptId,'hauled','chain-eater',98)));
    });
    await page.reload();
    await choose(page.locator('#field-kit-bench summary').first());
    await page.locator('#kit-lamp').selectOption('brine');
    await page.locator('#kit-tool').selectOption('brake');
    await page.locator('#kit-pin').selectOption('glass-chorister');
    assert.match(await page.locator('#kit-source').textContent(),/Bell Jelly school.*Brine glass.*Look for signs.*Sounding weight/);
    await press('kit-fit');
    await page.waitForFunction(async()=>(await(await import('./profile-store.js')).createProfileStore().peek()).fieldKit?.pin==='glass-chorister');
    if(!touch) {
      await choose(page.locator('summary').filter({hasText:'Keyboard, sound'}));
      await page.locator('#input-settings').getByLabel('Second utility').selectOption('KeyQ');
      await page.waitForFunction(async()=>(await(await import('./profile-store.js')).createProfileStore().peek()).settings.bindings?.Digit2==='KeyQ');
    }
    const equipped=await saved();
    await page.goto(base+'/?mode=practice');
    await choose(page.locator('#dive-loadout summary'));
    await page.locator('#dive-practice-rig').selectOption('saved');
    await press('dive-fit');
    await page.clock.runFor(150);
    assert.equal((await state()).lamp,'brine');
    assert.ok((await state()).targets.some(t=>t.id==='ember-wisp'));
    await steerTo({x:408,y:235},s=>s.hook.y>218);
    await steerTo({x:312,y:216},s=>s.phase==='latched');
    const stage=page.locator('#dive-stage');
    if(touch) {
      const b=page.locator('#dive-reel');
      const cd=await page.context().newCDPSession(page);
      await b.scrollIntoViewIfNeeded();
      const box=await b.boundingBox();
      await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      await page.clock.runFor(500);
      await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await press('dive-utility-two');
    } else {
      await stage.focus();
      await page.keyboard.down('Space');
      await page.clock.runFor(500);
      await page.keyboard.press('q');
      await page.keyboard.up('Space');
    }
    await page.clock.runFor(130);
    const trace=await page.evaluate(()=>window.gravehookDive.trace());
    assert.ok(trace.events.some(e=>e.type==='field-utility'));
    for(const hz of [30,60]) assert.deepEqual(replayDive({...trace,expectedEvents:trace.events},hz),trace.snapshot);
    assert.deepEqual(await saved(),equipped);
    assert.deepEqual(errors,[]);
    console.log((touch?'Portrait touch':'Desktop keyboard')+' fitted the sixth-slot lantern and second utility, revealed the Ember Wisp and replayed a manually relieved haul at 30/60 fps.');
    await page.close();
  }
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
