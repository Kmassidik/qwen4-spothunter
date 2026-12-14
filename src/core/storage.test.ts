import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'bun:test';
import { createSpotStore, openSpotDb, type SpotStore } from './storage';
import type { Spot } from './types';

async function freshStore(): Promise<SpotStore> {
  // Same db across tests; clear the store between tests for isolation.
  const db = await openSpotDb();
  await db.clear('spots');
  return createSpotStore(db);
}

describe('SpotStore (IndexedDB)', () => {
  let store: SpotStore;

  beforeEach(async () => {
    store = await freshStore();
    await store.replaceAll([]);
  });

  it('upserts a new spot and assigns defaults', async () => {
    const spot = await store.upsert({ name: 'Ramen place', lat: 35.68, lng: 139.76 });
    expect(spot.id).toBeTruthy();
    expect(spot.status).toBe('wishlist');
    expect(spot.createdAt).toBeTruthy();

    const all = await store.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('Ramen place');
  });

  it('upserts an existing spot by id (edit)', async () => {
    const created = await store.upsert({ name: 'Old name' });
    const updated = await store.upsert({ ...created, name: 'New name' });
    expect(updated.id).toBe(created.id);
    const all = await store.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].name).toBe('New name');
  });

  it('rejects a spot without a name', async () => {
    await expect(store.upsert({ name: '' })).rejects.toThrow(/Name is required/);
  });

  it('deletes a spot', async () => {
    const created = await store.upsert({ name: 'Gone soon' });
    await store.delete(created.id);
    expect(await store.getAll()).toHaveLength(0);
    expect(await store.get(created.id)).toBeUndefined();
  });

  it('setStatus flips to tried and stamps triedOn', async () => {
    const created = await store.upsert({ name: 'Place' });
    const now = new Date('2026-12-14T12:00:00.000Z');
    const tried = await store.setStatus(created.id, 'tried', now);
    expect(tried?.status).toBe('tried');
    expect(tried?.triedOn).toBe('2026-12-14');
  });

  it('setStatus on unknown id returns undefined', async () => {
    expect(await store.setStatus('nope', 'tried')).toBeUndefined();
  });

  it('setFavorite toggles the favorite flag', async () => {
    const created = await store.upsert({ name: 'Place' });
    const fav = await store.setFavorite(created.id, true);
    expect(fav?.favorite).toBe(true);
    const unfav = await store.setFavorite(created.id, false);
    expect(unfav?.favorite).toBe(false);
  });

  it('setFavorite on unknown id returns undefined', async () => {
    expect(await store.setFavorite('nope', true)).toBeUndefined();
  });

  it('replaceAll swaps the whole collection', async () => {
    await store.upsert({ name: 'One' });
    await store.upsert({ name: 'Two' });
    const replacement: Spot[] = [
      {
        id: 'rep-1',
        name: 'Imported',
        address: '',
        lat: 0,
        lng: 0,
        status: 'wishlist',
        createdAt: '2026-02-02T00:00:00.000Z',
        updatedAt: '2026-02-02T00:00:00.000Z'
      }
    ];
    await store.replaceAll(replacement);
    const all = await store.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe('rep-1');
  });

  it('persists across store re-creation (same db)', async () => {
    await store.upsert({ name: 'Persistent' });
    const db2 = await openSpotDb();
    const store2 = createSpotStore(db2);
    const all = await store2.getAll();
    expect(all.map((s) => s.name)).toContain('Persistent');
  });
});