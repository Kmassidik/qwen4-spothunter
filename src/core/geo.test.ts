import { describe, it, expect } from 'bun:test';
import { distanceKm, formatDistance, mapsDirectionsUrl } from './geo';

describe('distanceKm', () => {
  it('returns 0 for identical points', () => {
    expect(distanceKm(52.52, 13.405, 52.52, 13.405)).toBe(0);
  });

  it('computes a known great-circle distance (Berlin → München ≈ 504 km)', () => {
    const km = distanceKm(52.52, 13.405, 48.1351, 11.582);
    expect(km).toBeGreaterThan(495);
    expect(km).toBeLessThan(515);
  });

  it('is symmetric', () => {
    const a = distanceKm(35.6812, 139.7671, 48.8566, 2.3522);
    const b = distanceKm(48.8566, 2.3522, 35.6812, 139.7671);
    expect(a).toBeCloseTo(b, 9);
  });

  it('handles antipodal-ish points without NaN', () => {
    const km = distanceKm(0, 0, 0, 180);
    expect(Number.isFinite(km)).toBe(true);
    expect(km).toBeGreaterThan(20000);
  });
});

describe('formatDistance', () => {
  it('formats sub-km distances in meters', () => {
    expect(formatDistance(0.35)).toBe('350 m');
    expect(formatDistance(0.0004)).toBe('0 m');
  });

  it('formats 1–10 km with one decimal', () => {
    expect(formatDistance(3.14)).toBe('3.1 km');
    expect(formatDistance(9.99)).toBe('10.0 km');
  });

  it('formats >= 10 km as whole numbers', () => {
    expect(formatDistance(12.6)).toBe('13 km');
    expect(formatDistance(504.3)).toBe('504 km');
  });
});
describe('mapsDirectionsUrl', () => {
  it('builds a Google Maps directions link', () => {
    expect(mapsDirectionsUrl(52.52, 13.4)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=52.52,13.4'
    );
  });
});
