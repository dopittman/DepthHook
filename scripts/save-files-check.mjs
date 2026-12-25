import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  await page.locator('#survey-action:enabled').waitFor();
  const host = page.locator('#save-files');
  await host.locator('summary').tap();
  const event = page.waitForEvent('download');
  await host.locator('[data-export]').tap();
  const snapshot = JSON.parse(await readFile(await (await event).path(),'utf8'));
  const upload = data => host.locator('input').setInputFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
  const saved = () => page.evaluate(async () => (await import('./profile-store.js')).createProfileStore().peek());
  assert.deepEqual(await saved(), snapshot);
  await upload({...snapshot,schemaVersion:999});
  await host.getByText(/Import failed/).waitFor();
  assert.deepEqual(await saved(), snapshot);
  const update = {...snapshot, tutorial:'dismissed'};
  await upload(update);
  await host.locator('[data-cancel]').tap();
  assert.deepEqual(await saved(), snapshot);
  await upload(update);
  // A concurrent legitimate save invalidates the staged import.
  await page.evaluate(async () => {
    const s=(await import('./profile-store.js')).createProfileStore(),p=await s.peek();
    await s.save(p,{...p,settings:{...p.settings,toggle:true}});
  });
  await host.locator('[data-apply]').tap();
  await host.getByText(/checkpoint changed/).waitFor();
  assert.equal((await saved()).settings.toggle,true);
  await upload(update);
  await host.locator('[data-apply]').tap();
  await page.waitForFunction(async () => (await (await import('./profile-store.js')).createProfileStore().peek()).tutorial==='dismissed');
  await page.reload();
  await page.locator('#survey-action:enabled').waitFor();
  assert.equal((await saved()).revision,2);
  const original=await page.evaluate(async()=>await (await import('./profile-store.js')).createProfileStore().beforeImport())
  assert.ok(original.schemaVersion === 3)
  console.log('Portrait JSON export, unsupported file, cancellation, concurrent save guard and confirmed import passed.');
} finally { await browser.close(); await new Promise(r=>server.close(r)); }
