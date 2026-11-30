// Coach memory and state in IndexedDB (SPT-47). Local first: nothing leaves the phone.
import { UserMemorySchema, initialCoachState, type CoachState } from '../../../src/brain/index.ts';
import type { CoachStore, SavedCoach } from './ports.ts';

const dbName = 'spotter-voice';
const storeName = 'coach';
const key = 'current';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Memory must match the shared schema; a state that does not look like one is reset. */
export function reviveSaved(value: unknown): SavedCoach | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as { state?: unknown; memory?: unknown };
  const memory = UserMemorySchema.safeParse(record.memory);
  if (!memory.success) return null;
  const state = record.state as Partial<CoachState> | undefined;
  const looksValid = !!state && typeof state === 'object' && typeof state.phase === 'string' && Array.isArray(state.ruledOut) && Array.isArray(state.feltRegions);
  return { memory: memory.data, state: looksValid ? { ...initialCoachState, ...state } as CoachState : initialCoachState };
}

export function createIdbStore(): CoachStore {
  let db: Promise<IDBDatabase> | null = null;
  const database = () => (db ??= open());
  return {
    async load() {
      if (typeof indexedDB === 'undefined') return null;
      const handle = await database();
      const value = await new Promise<unknown>((resolve, reject) => {
        const request = handle.transaction(storeName, 'readonly').objectStore(storeName).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return reviveSaved(value);
    },
    async save(value) {
      if (typeof indexedDB === 'undefined') return;
      const handle = await database();
      await new Promise<void>((resolve, reject) => {
        const transaction = handle.transaction(storeName, 'readwrite');
        transaction.objectStore(storeName).put(value, key);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
      });
    },
  };
}
