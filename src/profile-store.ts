import { decodeProfile, freshProfile, validateProfile, type Profile } from './contract.js';

export const playingDemo = typeof location !== 'undefined' && location.pathname.endsWith('/demo.html')
const databaseName = playingDemo ? 'gravehook-demo' : 'gravehook-profile';
const slot = 'checkpoint';

export class StaleProfileError extends Error {
  constructor() {
    super('The saved checkpoint changed. Reload it before continuing.');
    this.name = 'StaleProfileError';
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Prevent older clients from rolling back valid orders and equipment on recovery.
    const request = indexedDB.open(databaseName, 6);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(slot)) request.result.createObjectStore(slot);
    };
    request.onerror = () => reject(request.error);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Close other Gravehook tabs and try loading again.'));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

type Stored = { primary?: unknown; backup?: unknown; revision?: unknown };

function readable(value: unknown): Profile | undefined {
  try {
    return decodeProfile(value);
  } catch {
    return undefined;
  }
}

function advance(revision: number) {
  if (!Number.isSafeInteger(revision + 1)) throw new Error('Checkpoint revision limit reached.');
  return revision + 1;
}

// Every reader that can initialize or repair the slot shares the writer lock.
// Run the synchronous decision inside the request callback while the transaction is active.
async function update<T>(decide: (record: Stored | undefined, store: IDBObjectStore) => T): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(slot, 'readwrite');
      const store = tx.objectStore(slot);
      const primary = store.get('primary');
      const backup = store.get('backup');
      const revision = store.get('revision');
      // The final count distinguishes a genuinely empty slot from unreadable data.
      const count = store.count();
      let result: T;
      let failure: unknown;
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('Checkpoint write interrupted.'));
      tx.oncomplete = () => resolve(result);
      count.onsuccess = () => {
        try {
          const record = { primary: primary.result, backup: backup.result, revision: revision.result };
          result = decide(count.result ? record : undefined, store);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

function writeCheckpoint(store: IDBObjectStore, primary: Profile, backup: unknown) {
  store.put(primary, 'primary');
  store.put(backup, 'backup');
  store.put(primary.revision, 'revision');
}

function watermark(record: Stored): number {
  if (typeof record.revision !== 'number' || !Number.isSafeInteger(record.revision) || record.revision < 0) {
    throw new Error('Checkpoint revision is unreadable. The local save was preserved.');
  }
  return record.revision;
}

export function createProfileStore() {
  return {
    exportFile(): Promise<unknown> {
      return update(record => {
        if (!record) return freshProfile()
        const profile = readable(record.primary) ?? readable(record.backup)
        // Keep both original copies exportable even if this build cannot decode them.
        return profile ?? { format: 'gravehook-recovery-copies', ...record }
      })
    },
    async beforeImport(): Promise<unknown> {
      const db=await openDatabase()
      try {
        const original=await new Promise<Stored|undefined>((resolve,reject)=>{
          const request=db.transaction(slot,'readonly').objectStore(slot).get('before-import')
          request.onsuccess=()=>resolve(request.result)
          request.onerror=()=>reject(request.error)
        })
        if (!original) throw new Error('No previous import on this device.')
        return readable(original.primary) ?? readable(original.backup) ?? {format:'gravehook-recovery-copies',...original}
      } finally { db.close() }
    },
    currentRevision(): Promise<number | undefined> {
      return update(record => record && typeof record.revision === 'number' ? record.revision : undefined)
    },
    importFile(value: unknown, expected: number | undefined): Promise<Profile> {
      const imported = decodeProfile(value)
      return update((record, store) => {
        const revision = typeof record?.revision === 'number' ? record.revision : undefined
        if (!Object.is(revision, expected)) throw new StaleProfileError()
        const prior = readable(record?.primary) ?? readable(record?.backup)
        const saved = { ...imported, revision: advance(Math.max(imported.revision, prior?.revision ?? 0, Number.isSafeInteger(revision) ? revision! : 0)) }
        validateProfile(saved)
        if (record) store.put(record, 'before-import')
        writeCheckpoint(store, saved, prior ?? imported)
        return saved
      })
    },
    // Practice can borrow the local rig without initializing, migrating or repairing a save.
    peek(): Promise<Profile | undefined> {
      return update(record => record ? readable(record.primary) ?? readable(record.backup) : undefined);
    },

    load(): Promise<{ profile: Profile; notice: string }> {
      return update((record, store) => {
        if (!record) {
          const profile = freshProfile();
          validateProfile(profile);
          writeCheckpoint(store, profile, profile);
          return { profile, notice: '' };
        }
        const revision = watermark(record);
        const primary = readable(record.primary);
        if (primary && primary.revision === revision) {
          if (primary === record.primary) return { profile: primary, notice: '' };
          const profile = { ...primary, revision: advance(revision) };
          writeCheckpoint(store, profile, record.primary);
          return { profile, notice: 'Profile upgraded for cavern surveys. Earlier banked hauls and equipment are available in the workshop.' };
        }

        const backup = readable(record.backup);
        if (!backup || backup.revision > revision) {
          throw new Error('Neither saved checkpoint can be loaded. The local save was preserved.');
        }
        // A repair must move beyond the discarded primary's revision. Other tabs
        // may still hold that primary or the historical version of this backup.
        const profile = { ...backup, revision: advance(revision) };
        validateProfile(profile);
        writeCheckpoint(store, profile, record.backup);
        return { profile, notice: 'Restored the previous checkpoint from the last good backup. Progress after that checkpoint was lost.' };
      });
    },

    async save(current: Profile, next: Profile): Promise<Profile> {
      const expectedRevision = current.revision;
      if (next.revision !== expectedRevision) throw new StaleProfileError();
      const candidate = structuredClone(next);
      candidate.revision = advance(expectedRevision);
      validateProfile(candidate);
      return update((record, store) => {
        if (!record || watermark(record) !== expectedRevision) throw new StaleProfileError();
        const previous = readable(record.primary);
        if (!previous || previous.revision !== expectedRevision) throw new StaleProfileError();
        writeCheckpoint(store, candidate, previous);
        return candidate;
      });
    },
  };
}
