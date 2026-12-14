import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Spot, SpotInput, VideoNote } from './types';
import { validateSpotDraft } from './validation';
import { applyStatus } from './spots';

const DEFAULT_DB_NAME = 'spothunter';
const DB_VERSION = 2;
const STORE = 'spots';
const VIDEO_STORE = 'videos';

interface SpotHunterDB extends DBSchema {
  spots: {
    key: string;
    value: Spot;
    indexes: { updatedAt: string };
  };
  videos: {
    key: string;
    value: VideoNote;
    indexes: { created: number };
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
  /** YouTube notes (prototype's third tab). Newest first. */
  listVideos(): Promise<VideoNote[]>;
  addVideo(input: { videoId: string; title?: string; notes?: string }): Promise<VideoNote>;
  deleteVideo(id: string): Promise<void>;
}

/** Open the IndexedDB database (versioned store per SPEC migration plan). */
export function openSpotDb(dbName: string = DEFAULT_DB_NAME): Promise<IDBPDatabase<SpotHunterDB>> {
  return openDB<SpotHunterDB>(dbName, DB_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt');
        }
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains(VIDEO_STORE)) {
          const videos = db.createObjectStore(VIDEO_STORE, { keyPath: 'id' });
          videos.createIndex('created', 'created');
        }
      }
    }
  });
}

// Monotonic suffix for video ids: Date.now() alone collides when two
// videos are added in the same millisecond (tests, rapid saves).
let videoCounter = 0;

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
    },
    async listVideos() {
      const all = await db.getAll(VIDEO_STORE);
      // Newest first; `seq` breaks same-millisecond ties deterministically.
      return all.sort((a, b) => b.created - a.created || (b.seq ?? 0) - (a.seq ?? 0));
    },
    async addVideo({ videoId, title, notes }) {
      const video: VideoNote = {
        id: `yt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        title: title?.trim() || 'Food inspiration',
        notes: notes?.trim() ?? '',
        created: Date.now(),
        seq: videoCounter++
      };
      await db.put(VIDEO_STORE, video);
      return video;
    },
    deleteVideo(id) {
      return db.delete(VIDEO_STORE, id);
    }
  };
}

/** Convenience: open db + wrap in a store. */
export async function openStore(dbName?: string): Promise<SpotStore> {
  return createSpotStore(await openSpotDb(dbName));
}