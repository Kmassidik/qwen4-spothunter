import { describe, it, expect } from 'bun:test';
import { validateSpot, parseSpotsDocument, validateSpotDraft } from './validation';
import type { Spot } from './types';

function baseSpot(over: Partial<Spot> = {}): Spot {
  return {
    id: 'id-1',
    name: 'Ichiran',
    address: 'Tokyo',
    lat: 35.68,
    lng: 139.76,
    status: 'wishlist',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over
  };
}

describe('validateSpot', () => {
  it('accepts a well-formed spot', () => {
    const s = validateSpot(baseSpot());
    expect(s).not.toBeNull();
    expect(s?.name).toBe('Ichiran');
  });

  it('rejects missing name', () => {
    expect(validateSpot({ ...baseSpot(), name: '' })).toBeNull();
    expect(validateSpot({ id: 'x' })).toBeNull();
  });

  it('rejects non-object input', () => {
    expect(validateSpot(null)).toBeNull();
    expect(validateSpot('string')).toBeNull();
    expect(validateSpot(42)).toBeNull();
  });

  it('defaults status to wishlist and clears triedOn for wishlist', () => {
    const s = validateSpot(baseSpot({ status: 'tried', triedOn: '2026-05-01' }));
    expect(s?.status).toBe('tried');
    const w = validateSpot({ ...baseSpot(), status: 'wishlist', triedOn: '2026-05-01' });
    expect(w?.status).toBe('wishlist');
    expect(w?.triedOn).toBeUndefined();
  });

  it('treats unknown status as wishlist', () => {
    const s = validateSpot({ ...baseSpot(), status: 'maybe' });
    expect(s?.status).toBe('wishlist');
  });

  it('rejects out-of-range coordinates', () => {
    expect(validateSpot(baseSpot({ lat: 200 }))).toBeNull();
    expect(validateSpot(baseSpot({ lng: -181 }))).toBeNull();
  });

  it('keeps optional fields when present, drops empties', () => {
    const s = validateSpot(baseSpot({ sourceUrl: '  https://x.com  ', note: '', dish: 'ramen' }));
    expect(s?.sourceUrl).toBe('https://x.com');
    expect(s?.note).toBeUndefined();
    expect(s?.dish).toBe('ramen');
  });
});

describe('parseSpotsDocument', () => {
  it('parses a valid document', () => {
    const doc = { app: 'spothunter', version: 1, spots: [baseSpot(), baseSpot({ id: 'id-2' })] };
    const spots = parseSpotsDocument(doc);
    expect(spots).toHaveLength(2);
  });

  it('rejects a document without a spots array', () => {
    expect(parseSpotsDocument({ app: 'spothunter' })).toBeNull();
    expect(parseSpotsDocument(null)).toBeNull();
  });

  it('rejects the whole document when one record is malformed', () => {
    const doc = { app: 'spothunter', spots: [baseSpot(), { name: '' }] };
    expect(parseSpotsDocument(doc)).toBeNull();
  });
});

describe('validateSpotDraft', () => {
  it('requires a name', () => {
    const r = validateSpotDraft({ name: '' });
    expect(r.ok).toBe(false);
  });

  it('accepts a draft without coordinates (pin unset — quick capture)', () => {
    const r = validateSpotDraft({ name: 'Place' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      // Pinless spots stay valid: lat/lng are omitted, not defaulted to 0.
      expect(r.spot.lat).toBeUndefined();
      expect(r.spot.lng).toBeUndefined();
    }
  });

  it('keeps provided coordinates', () => {
    const r = validateSpotDraft({ name: 'Place', lat: 1.5, lng: -2.5 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.spot.lat).toBe(1.5);
      expect(r.spot.lng).toBe(-2.5);
    }
  });

  it('generates an id when missing', () => {
    const r = validateSpotDraft({ name: 'Place' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.spot.id).toBeTruthy();
  });
});