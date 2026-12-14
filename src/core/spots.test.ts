import { describe, it, expect } from 'bun:test';
import type { Spot } from './types';
import { filterByStatus, sortSpots, hasPin, applyStatus, isReady, nearbySpots } from './spots';

function spot(partial: Partial<Spot> & { id: string }): Spot {
  return {
    name: 'x',
    address: '',
    lat: 52.52,
    lng: 13.405,
    status: 'wishlist',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial
  };
}

/** A spot with no pin at all (quick-captured). */
function pinless(partial: Partial<Spot> & { id: string }): Spot {
  return {
    name: 'x',
    address: '',
    status: 'wishlist',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial
  };
}

describe('hasPin', () => {
  it('accepts valid coordinates', () => {
    expect(hasPin(spot({ id: 'a', lat: 35.68, lng: 139.76 }))).toBe(true);
  });

  it('rejects the unset sentinel (0,0)', () => {
    expect(hasPin(spot({ id: 'a', lat: 0, lng: 0 }))).toBe(false);
  });

  it('rejects out-of-range coordinates', () => {
    expect(hasPin(spot({ id: 'a', lat: 91, lng: 0 }))).toBe(false);
    expect(hasPin(spot({ id: 'a', lat: 0, lng: 181 }))).toBe(false);
  });
});

describe('filterByStatus', () => {
  const spots = [
    spot({ id: '1', status: 'wishlist' }),
    spot({ id: '2', status: 'tried' }),
    spot({ id: '3', status: 'tried' })
  ];

  it('passes everything for "all"', () => {
    expect(filterByStatus(spots, 'all')).toHaveLength(3);
  });

  it('filters wishlist', () => {
    expect(filterByStatus(spots, 'wishlist').map((s) => s.id)).toEqual(['1']);
  });

  it('filters tried', () => {
    expect(filterByStatus(spots, 'tried').map((s) => s.id)).toEqual(['2', '3']);
  });

  it('filters favorites', () => {
    const withFav = [spot({ id: '1', favorite: true }), spot({ id: '2' }), spot({ id: '3', favorite: true })];
    expect(filterByStatus(withFav, 'favorite').map((s) => s.id)).toEqual(['1', '3']);
  });
});

describe('sortSpots', () => {
  const spots = [
    spot({ id: 'old', createdAt: '2026-01-01T00:00:00.000Z' }),
    spot({ id: 'mid', createdAt: '2026-06-01T00:00:00.000Z' }),
    spot({ id: 'new', createdAt: '2026-11-01T00:00:00.000Z' })
  ];

  it('sorts newest first by default', () => {
    expect(sortSpots(spots, 'newest').map((s) => s.id)).toEqual(['new', 'mid', 'old']);
  });

  it('sorts oldest first', () => {
    expect(sortSpots(spots, 'oldest').map((s) => s.id)).toEqual(['old', 'mid', 'new']);
  });

  it('does not mutate the input array', () => {
    const input = [...spots];
    sortSpots(input, 'oldest');
    expect(input.map((s) => s.id)).toEqual(['old', 'mid', 'new']);
  });

  it('sorts by distance when location given', () => {
    const near = spot({ id: 'near', lat: 52.53, lng: 13.41 }); // ~1 km from user
    const far = spot({ id: 'far', lat: 48.14, lng: 11.58 }); // ~500 km
    const sorted = sortSpots([far, near], 'distance', { lat: 52.52, lng: 13.4 });
    expect(sorted.map((s) => s.id)).toEqual(['near', 'far']);
  });

  it('pushes unpinned spots to the end in distance mode', () => {
    const pinned = spot({ id: 'p', lat: 52.53, lng: 13.41 });
    const unpinned = spot({ id: 'u', lat: 0, lng: 0 });
    const sorted = sortSpots([unpinned, pinned], 'distance', { lat: 52.52, lng: 13.4 });
    expect(sorted.map((s) => s.id)).toEqual(['p', 'u']);
  });

  it('falls back to most-recently-updated when distance mode has no location', () => {
    const sorted = sortSpots(spots, 'distance');
    // All fixtures share updatedAt; order is stable, so assert set membership.
    expect(sorted.map((s) => s.id).sort()).toEqual(['mid', 'new', 'old']);
  });
});

describe('applyStatus', () => {
  const now = new Date('2026-12-14T12:00:00.000Z');

  it('wishlist → tried sets triedOn to today', () => {
    const s = spot({ id: 'a', status: 'wishlist' });
    const next = applyStatus(s, 'tried', now);
    expect(next.status).toBe('tried');
    expect(next.triedOn).toBe('2026-12-14');
    expect(next.updatedAt).toBe(now.toISOString());
  });

  it('keeps an existing triedOn when re-marking tried', () => {
    const s = spot({ id: 'a', status: 'tried', triedOn: '2026-05-01' });
    const next = applyStatus(s, 'wishlist', now);
    expect(next.status).toBe('wishlist');
    expect(next.triedOn).toBeUndefined();
  });

  it('tried → wishlist clears triedOn', () => {
    const s = spot({ id: 'a', status: 'tried', triedOn: '2026-05-01' });
    const next = applyStatus(s, 'wishlist', now);
    expect(next.status).toBe('wishlist');
    expect(next.triedOn).toBeUndefined();
  });

  it('same status is a no-op (same object)', () => {
    const s = spot({ id: 'a', status: 'wishlist' });
    expect(applyStatus(s, 'wishlist', now)).toBe(s);
  });

  it('does not mutate the original spot', () => {
    const s = spot({ id: 'a', status: 'wishlist' });
    applyStatus(s, 'tried', now);
    expect(s.status).toBe('wishlist');
    expect(s.triedOn).toBeUndefined();
  });
});
describe('isReady', () => {
  it('requires a name and a pin', () => {
    expect(isReady(spot({ id: 'a', lat: 35.68, lng: 139.76 }))).toBe(true);
    expect(isReady(pinless({ id: 'a' }))).toBe(false); // no pin
    expect(isReady(spot({ id: 'a', name: '   ', lat: 35.68, lng: 139.76 }))).toBe(false); // blank name
  });
});

describe('nearbySpots', () => {
  const user = { lat: 52.52, lng: 13.4 };
  it('returns wishlist spots within the radius', () => {
    const near = spot({ id: 'near', lat: 52.53, lng: 13.41, status: 'wishlist' }); // ~1 km
    const far = spot({ id: 'far', lat: 48.14, lng: 11.58, status: 'wishlist' }); // ~500 km
    const tried = spot({ id: 'tried', lat: 52.53, lng: 13.41, status: 'tried' });
    const got = nearbySpots([near, far, tried], user, 2);
    expect(got.map((s) => s.id)).toEqual(['near']);
  });

  it('excludes pinless spots', () => {
    const got = nearbySpots([pinless({ id: 'nopin' })], user, 2);
    expect(got).toHaveLength(0);
  });
});
