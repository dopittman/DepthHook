import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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
          const open = indexedDB.open('gravehook-profile');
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
  // Upgrade an existing S5 slot in place. A still-open S5 game explicitly
  // opens database version 1 on every read, including its recovery path.
  const historical = await browser.newPage();
  await historical.goto(first.url());
  const upgraded = await historical.evaluate(async () => {
    const model = await import('/contract.js');
    const store = (await import('/profile-store.js')).createProfileStore();
    const survey = model.beginSurvey(model.freshProfile(), 42);
    const old = model.settleSurvey(survey, survey.survey.attemptId, 'hauled', 'wisp', 95);
    delete old.survey.captures[0].bank;
    delete old.survey.lantern;
    old.revision = 17;
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('gravehook-profile', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('checkpoint');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction('checkpoint', 'readwrite');
        const slot = tx.objectStore('checkpoint');
        slot.put(old, 'primary');
        slot.put(old, 'backup');
        slot.put(old.revision, 'revision');
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
    });
    const current = await store.load();
    const oldOpenErrors = await Promise.all([1, 2, 3].map(version => new Promise((resolve, reject) => {
      const open = indexedDB.open('gravehook-profile', version);
      open.onsuccess = () => { open.result.close(); reject(Error('Older game reopened the slot')); };
      open.onerror = () => resolve(open.error.name);
    })));
    return { old, current, oldOpenErrors };
  });
  assert.deepEqual(upgraded.current.profile, upgraded.old);
  assert.deepEqual(upgraded.oldOpenErrors, ['VersionError', 'VersionError', 'VersionError']);
  await historical.close();
  const [fresh, peer] = await Promise.all([first, second].map(page => page.evaluate(async () => {
    window.session = (await store.load()).profile;
    return session;
  })));
  assert.equal(fresh.revision, 0);
  assert.deepEqual(peer, fresh);

  const starts = await Promise.all([first, second].map(page => page.evaluate(async () => {
    try {
      return await store.save(session, model.beginSurvey(session, 42, rig));
    } catch (error) {
      return error.name;
    }
  })));
  assert.equal(starts.filter(result => result === 'StaleProfileError').length, 1);
  const active = starts.find(result => typeof result === 'object');
  assert.equal(active.revision, 1);
  const rejectThenRetry = await first.evaluate(async active => {
    const hauled = model.settleSurvey(active, active.survey.attemptId, 'hauled', 'gutfin', 92.5);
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
    const redelivery = model.settleSurvey(haul, active.survey.attemptId, 'hauled', 'gutfin', 92.5);
    const staleAward = model.settleSurvey(active, active.survey.attemptId, 'hauled', 'gutfin', 92.5);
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
    damaged.survey.rig.hook = 'missing-hook';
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

  for (const name of ['p24-before', 'p24-after']) {
    const fixture = JSON.parse(await readFile(new URL('../Docs/Fixtures/' + name + '.json', import.meta.url), 'utf8'));
    await first.evaluate(async fixture => {
      await readOrReplace('revision', fixture.revision);
      await readOrReplace('primary', fixture);
      await readOrReplace('backup', fixture);
    }, fixture);
    const [one, two] = await Promise.all([first, second].map(page => page.evaluate(() => store.load())));
    assert.equal([one, two].filter(result => /upgraded/i.test(result.notice)).length, 1);
    assert.deepEqual(one.profile, two.profile);
    const migrated = one.profile;
    assert.equal(migrated.schemaVersion, 3);
    assert.equal(migrated.revision, fixture.revision + 1);
    assert.equal(migrated.contract, null);
    assert.equal(migrated.survey, null);
    const closed = { ...fixture.contract, status: fixture.contract.status === 'active' ? 'retreated' : fixture.contract.status };
    assert.deepEqual(migrated.history, [...fixture.history, closed]);
    for (const field of ['rewards', 'banked', 'equipped', 'settings']) {
      assert.deepEqual(migrated[field], fixture[field]);
    }
    assert.deepEqual(await first.evaluate(() => readOrReplace('backup')), fixture);
    assert.deepEqual(await first.evaluate(() => store.load()), { profile: migrated, notice: '' });
    // Recovery can also read the unmodified, tagged v2 backup.
    await first.evaluate(() => readOrReplace('primary', { damaged: 'after-migration' }));
    const repair = await second.evaluate(() => store.load());
    assert.match(repair.notice, /backup/);
    assert.deepEqual(repair.profile, { ...migrated, revision: migrated.revision + 1 });
    assert.deepEqual(await first.evaluate(() => readOrReplace('backup')), fixture);
  }

  await second.evaluate(async () => {
    await readOrReplace('primary', { damaged: 'primary' });
    await readOrReplace('backup', { damaged: 'backup' });
  });
  await assert.rejects(first.evaluate(() => store.load()), /local save was preserved/);
  assert.deepEqual(await first.evaluate(() => readOrReplace('primary')), { damaged: 'primary' });
  assert.deepEqual(await first.evaluate(() => readOrReplace('backup')), { damaged: 'backup' });
  console.log('IndexedDB checkpoints passed concurrent starts, atomic rollback and retry, duplicate award delivery, both tagged P2.4 migrations, original-backup recovery, stale saves and unreadable copies.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
