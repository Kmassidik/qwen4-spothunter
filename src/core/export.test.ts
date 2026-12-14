import { describe, it, expect } from 'bun:test';
import { buildExport, serializeExport, parseExport } from './export';
import type { Spot } from './types';

function spot(id: string): Spot {
  return {
    id,
    name: `Spot ${id}`,
    address: '',
    lat: 1,
    lng: 2,
    status: 'wishlist',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  };
}

describe('buildExport / serializeExport', () => {
  it('produces a versioned document', () => {
    const doc = buildExport([spot('a')], new Date('2026-12-14T00:00:00.000Z'));
    expect(doc.app).toBe('spothunter');
    expect(doc.version).toBe(1);
    expect(doc.exportedAt).toBe('2026-12-14T00:00:00.000Z');
    expect(doc.spots).toHaveLength(1);
  });

  it('serializes to valid JSON that round-trips', () => {
    const json = serializeExport([spot('a'), spot('b')], new Date('2026-12-14T00:00:00.000Z'));
    const parsed = JSON.parse(json);
    expect(parsed.spots).toHaveLength(2);
    expect(parsed.spots[0].name).toBe('Spot a');
  });
});

describe('parseExport', () => {
  it('parses a valid export', () => {
    const json = JSON.stringify({ app: 'spothunter', version: 1, spots: [spot('a')] });
    const doc = parseExport(json);
    expect(doc.spots).toHaveLength(1);
  });

  it('accepts a bare { spots: [...] } document', () => {
    const doc = parseExport(JSON.stringify({ spots: [spot('a')] }));
    expect(doc.spots).toHaveLength(1);
  });

  it('throws on invalid JSON', () => {
    expect(() => parseExport('{not json')).toThrow(/valid JSON/);
  });

  it('throws on a non-object document', () => {
    expect(() => parseExport('"hello"')).toThrow(/JSON object/);
    expect(() => parseExport('42')).toThrow(/JSON object/);
    expect(() => parseExport('null')).toThrow(/JSON object/);
  });

  it('throws on a foreign app export', () => {
    expect(() => parseExport(JSON.stringify({ app: 'otherapp', spots: [] }))).toThrow(/not a SpotHunter/);
  });

  it('throws when spots is missing', () => {
    expect(() => parseExport(JSON.stringify({ app: 'spothunter' }))).toThrow(/spots/);
  });
});