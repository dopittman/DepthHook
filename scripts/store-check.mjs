import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const server = await serve();
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext();
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first, second].map(async page => {
    // Same origin as the game, without starting the scene or its own autosaves.
    await page.goto('http://127.0.0.1:' + server.address().port + '/style.css');
    await page.evaluate(async () => {
      const { createProfileStore } = await import('/profile-store.js');
      window.store = createProfileStore();
      window.model = await import('/contract.js');
      window.rig = (await import('/practice.js')).starterRig;
      window.readOrReplace = async (key, replacement) => {
        const db = await new Promise((resolve, reject) => {
          const open = indexedDB.open('gravehook-profile', 1);
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(open.error);
        });
        try {
          return await new Promise((resolve, reject) => {
            const tx = db.transaction('checkpoint', 'readwrite');
            const slot = tx.objectStore('checkpoint');
            const request = replacement === undefined ? slot.get(key) : slot.put(replacement, key);
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error);
          });
        } finally {
          db.close();
        }
      };
    });
  }));
  const [fresh, peer] = await Promise.all([first, second].map(page => page.evaluate(async () => {
    window.session = (await store.load()).profile;
    return session;
  })));
  assert.equal(fresh.revision, 0);
  assert.deepEqual(peer, fresh);

  const starts = await Promise.all([first, second].map(page => page.evaluate(async () => {
    try {
      return await store.save(session, model.startContract(session, 42, rig));
    } catch (error) {
      return error.name;
    }
  })));
  assert.equal(starts.filter(result => result === 'StaleProfileError').length, 1);
  const active = starts.find(result => typeof result === 'object');
  assert.equal(active.revision, 1);
  const rejectThenRetry = await first.evaluate(async active => {
    const hauled = model.finishAttempt(active, active.contract.attemptId, 'hauled', 'wisp-shallow');
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(value, key) {
      if (key === 'backup') throw new DOMException('Simulated quota failure', 'QuotaExceededError');
      return originalPut.call(this, value, key);
    };
    let errorName;
    try {
      await store.save(active, hauled);
    } catch (error) {
      errorName = error.name;
    } finally {
      IDBObjectStore.prototype.put = originalPut;
    }
    const preserved = (await store.load()).profile;
    const backup = await readOrReplace('backup');
    const retry = await store.save(active, hauled);
    return { errorName, preserved, backup, retry };
  }, active);
  assert.equal(rejectThenRetry.errorName, 'QuotaExceededError');
  assert.deepEqual(rejectThenRetry.preserved, active);
  assert.deepEqual(rejectThenRetry.backup, fresh);
  const haul = rejectThenRetry.retry;
  assert.equal(haul.revision, 2);
  assert.equal(haul.banked.length, 1);

  // Redelivery after the successful retry, through both the attempt and storage boundaries.
  const duplicate = await second.evaluate(async ({ active, haul }) => {
    const redelivery = model.finishAttempt(haul, active.contract.attemptId, 'hauled', 'wisp-shallow');
    const staleAward = model.finishAttempt(active, active.contract.attemptId, 'hauled', 'wisp-shallow');
    let errorName;
    try { await store.save(active, staleAward); } catch (error) { errorName = error.name; }
    return { redelivery, errorName, stored: (await store.load()).profile };
  }, { active, haul });
  assert.deepEqual(duplicate.redelivery, haul);
  assert.equal(duplicate.errorName, 'StaleProfileError');
  assert.deepEqual(duplicate.stored, haul);

  const beforeDamage = await first.evaluate(async haul => {
    const next = { ...haul, settings: { toggle: true, sound: false } };
    const saved = await store.save(haul, next);
    const damaged = structuredClone(saved);
    damaged.contract.rig.hook = 'missing-hook';
    await readOrReplace('primary', damaged);
    return saved;
  }, haul);
  const recovered = await second.evaluate(() => store.load());
  assert.match(recovered.notice, /backup/i);
  assert.deepEqual(recovered.profile, { ...haul, revision: beforeDamage.revision + 1 });
  for (const stale of [haul, beforeDamage]) {
    const rejection = await first.evaluate(async stale => {
      try { await store.save(stale, stale); } catch (error) { return error.name; }
    }, stale);
    assert.equal(rejection, 'StaleProfileError');
  }
  assert.deepEqual(await first.evaluate(() => store.load()), { profile: recovered.profile, notice: '' });

  const legacy = structuredClone(recovered.profile);
  legacy.schemaVersion = 1;
  delete legacy.rewards;
  delete legacy.equipped;
  delete legacy.contract.equipmentLocked;
  await first.evaluate(legacy => readOrReplace('primary', legacy), legacy);
  const migrated = await second.evaluate(() => store.load());
  assert.match(migrated.notice, /upgraded/i);
  assert.deepEqual(migrated.profile, { ...recovered.profile, revision: legacy.revision + 1 });
  assert.deepEqual(await first.evaluate(() => readOrReplace('backup')), legacy);
  assert.deepEqual(await first.evaluate(() => store.load()), { profile: migrated.profile, notice: '' });

  await second.evaluate(async () => {
    await readOrReplace('primary', { damaged: 'primary' });
    await readOrReplace('backup', { damaged: 'backup' });
  });
  await assert.rejects(first.evaluate(() => store.load()), /local save was preserved/);
  assert.deepEqual(await first.evaluate(() => readOrReplace('primary')), { damaged: 'primary' });
  assert.deepEqual(await first.evaluate(() => readOrReplace('backup')), { damaged: 'backup' });
  console.log('IndexedDB checkpoints passed concurrent starts, atomic rollback and retry, duplicate award delivery, missing definition recovery, stale saves and unreadable copies.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
