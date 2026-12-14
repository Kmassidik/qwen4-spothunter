import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Spot, SpotInput } from './types';
import { validateSpotDraft } from './validation';
import { applyStatus } from './spots';

const DEFAULT_DB_NAME = 'spothunter';
const DB_VERSION = 1;
const STORE = 'spots';

interface SpotHunterDB extends DBSchema {
  spots: {
    key: string;
    value: Spot;
    indexes: { updatedAt: string };
  };
}

export interface SpotStore {
  getAll(): Promise<Spot[]>;
  get(id: string): Promise<Spot | undefined>;
  upsert(input: SpotInput): Promise<Spot>;
  delete(id: string): Promise<void>;
  setStatus(id: string, status: Spot['status'], now?: Date): Promise<Spot | undefined>;
  setFavorite(id: string, favorite: boolean): Promise<Spot | undefined>;
  replaceAll(spots: Spot[]): Promise<void>;
}

/** Open the IndexedDB database (versioned store per SPEC migration plan). */
export function openSpotDb(dbName: string = DEFAULT_DB_NAME): Promise<IDBPDatabase<SpotHunterDB>> {
  return openDB<SpotHunterDB>(dbName, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
    }
  });
}

/** Create a SpotStore bound to an open database handle. */
export function createSpotStore(db: IDBPDatabase<SpotHunterDB>): SpotStore {
  return {
    getAll() {
      return db.getAll(STORE);
    },
    get(id) {
      return db.get(STORE, id);
    },
    async upsert(input) {
      const result = validateSpotDraft(input);
      if (!result.ok) throw new Error(result.error);
      const spot: Spot = { ...result.spot, updatedAt: new Date().toISOString() };
      await db.put(STORE, spot);
      return spot;
    },
    delete(id) {
      return db.delete(STORE, id);
    },
    async setStatus(id, status, now) {
      const existing = await db.get(STORE, id);
      if (!existing) return undefined;
      const next = applyStatus(existing, status, now);
      await db.put(STORE, next);
      return next;
    },
    async setFavorite(id, favorite) {
      const existing = await db.get(STORE, id);
      if (!existing) return undefined;
      const next: Spot = { ...existing, favorite, updatedAt: new Date().toISOString() };
      await db.put(STORE, next);
      return next;
    },
    async replaceAll(spots) {
      const tx = db.transaction(STORE, 'readwrite');
      await tx.store.clear();
      for (const spot of spots) {
        await tx.store.put(spot);
      }
      await tx.done;
    }
  };
}

/** Convenience: open db + wrap in a store. */
export async function openStore(dbName?: string): Promise<SpotStore> {
  return createSpotStore(await openSpotDb(dbName));
}