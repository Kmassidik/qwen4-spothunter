import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'bun:test';
import { createSpotStore, openSpotDb, type SpotStore } from '../core/storage';
import { filterByStatus, sortSpots, applyStatus } from '../core/spots';
import { parseSpotsDocument } from '../core/validation';
import { serializeExport } from '../core/export';
import { extractUrl } from '../core/share';

/**
 * Integration: the full v0 flow through the real storage layer —
 * add spot → appears in filtered list → tag tried → survives reload →
 * export → import round-trip.
 */
describe('SpotHunter integration flow', () => {
  let store: SpotStore;

  beforeEach(async () => {
    const db = await openSpotDb();
    await db.clear('spots');
    store = createSpotStore(db);
  });

  it('runs add → list → tag → reload → export/import end to end', async () => {
    // 1. Add a spot (as the form would, via the paste-link bridge pre-fill).
    const pasted = 'saw this https://www.tiktok.com/@ramenking/video/7422 all good';
    const url = extractUrl(pasted);
    expect(url).toBe('https://www.tiktok.com/@ramenking/video/7422');
    const sourceUrl = url ?? undefined;

    const saved = await store.upsert({
      name: 'Ramen King',
      address: 'Shibuya, Tokyo',
      lat: 35.6595,
      lng: 139.7005,
      sourceUrl,
      dish: 'the 30-cheese ramen'
    });
    expect(saved.status).toBe('wishlist');

    // 2. It appears in the list, newest first, wishlist filter includes it.
    let all = await store.getAll();
    expect(all).toHaveLength(1);
    expect(filterByStatus(sortSpots(all, 'newest'), 'wishlist').map((s) => s.id)).toEqual([saved.id]);

    // 3. Tag it tried: status flips, triedOn stamped.
    const now = new Date('2026-12-14T09:30:00.000Z');
    const tried = await store.setStatus(saved.id, 'tried', now);
    expect(tried?.status).toBe('tried');
    expect(tried?.triedOn).toBe('2026-12-14');

    // 4. "Survives reload": a fresh store handle sees the same data.
    const reloaded = createSpotStore(await openSpotDb());
    all = await reloaded.getAll();
    expect(all[0].status).toBe('tried');
    expect(all[0].triedOn).toBe('2026-12-14');
    expect(filterByStatus(all, 'wishlist')).toHaveLength(0);
    expect(filterByStatus(all, 'tried')).toHaveLength(1);

    // 5. Export → import round-trip preserves everything.
    const json = serializeExport(all, now);
    const doc = parseSpotsDocument(JSON.parse(json));
    expect(doc).not.toBeNull();
    expect(doc![0]).toMatchObject({
      id: saved.id,
      name: 'Ramen King',
      status: 'tried',
      triedOn: '2026-12-14',
      sourceUrl: url
    });

    // 6. Import replaces the collection.
    await store.replaceAll(doc!);
    const afterImport = await store.getAll();
    expect(afterImport).toHaveLength(1);
    expect(afterImport[0].name).toBe('Ramen King');
  });

  it('applies the status machine through the store (tried → wishlist clears date)', async () => {
    const saved = await store.upsert({ name: 'Tempura place' });
    const now = new Date('2026-12-14T09:30:00.000Z');
    await store.setStatus(saved.id, 'tried', now);
    const back = await store.setStatus(saved.id, 'wishlist', now);
    expect(back?.status).toBe('wishlist');
    expect(back?.triedOn).toBeUndefined();

    // applyStatus purity matches store behavior
    const pure = applyStatus({ ...saved, status: 'tried', triedOn: '2026-01-01' }, 'wishlist', now);
    expect(pure.triedOn).toBeUndefined();
  });
});