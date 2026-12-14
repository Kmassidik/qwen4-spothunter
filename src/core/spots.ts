import type { Spot, SpotStatus } from './types';
import { distanceKm } from './geo';

export type StatusFilter = 'all' | SpotStatus | 'favorite';
export type SortMode = 'newest' | 'oldest' | 'distance';

/** Spots with a confirmed pin (lat/lng within valid range). */
export function hasPin(spot: Spot): boolean {
  return (
    spot.lat !== undefined &&
    spot.lng !== undefined &&
    Number.isFinite(spot.lat) &&
    Number.isFinite(spot.lng) &&
    spot.lat >= -90 &&
    spot.lat <= 90 &&
    spot.lng >= -180 &&
    spot.lng <= 180 &&
    !(spot.lat === 0 && spot.lng === 0)
  );
}

/** A spot is "ready" when it has a name AND a confirmed pin (map-worthy). */
export function isReady(spot: Spot): boolean {
  return spot.name.trim().length > 0 && hasPin(spot);
}

/**
 * Wishlist spots within `radiusKm` of the user's location.
 * Used for the one-tap "nearby" highlight (GeoTok-style nudges, local-only).
 */
export function nearbySpots(
  spots: Spot[],
  userLocation: { lat: number; lng: number },
  radiusKm = 2
): Spot[] {
  return spots.filter((s) => {
    if (s.status !== 'wishlist' || !hasPin(s)) return false;
    return distanceKm(userLocation.lat, userLocation.lng, s.lat!, s.lng!) <= radiusKm;
  });
}

/** Filter by status or favorites ('all' passes everything). */
export function filterByStatus(spots: Spot[], status: StatusFilter): Spot[] {
  if (status === 'all') return spots;
  if (status === 'favorite') return spots.filter((s) => s.favorite === true);
  return spots.filter((s) => s.status === status);
}

/**
 * Sort spots. 'distance' requires userLocation; spots without a valid pin
 * sort to the end (stable within group). Default: newest first.
 */
export function sortSpots(
  spots: Spot[],
  mode: SortMode,
  userLocation?: { lat: number; lng: number }
): Spot[] {
  const copy = [...spots];
  switch (mode) {
    case 'oldest':
      return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    case 'distance': {
      if (!userLocation) return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return copy.sort((a, b) => {
        const pa = hasPin(a) ? distanceKm(userLocation.lat, userLocation.lng, a.lat!, a.lng!) : Infinity;
        const pb = hasPin(b) ? distanceKm(userLocation.lat, userLocation.lng, b.lat!, b.lng!) : Infinity;
        if (pa !== pb) return pa - pb;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    }
    case 'newest':
    default:
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

/**
 * Apply a status flip with the triedOn rule from the spec:
 * - wishlist -> tried: set triedOn to today if not already set
 * - tried -> wishlist: clear triedOn
 * - same status: unchanged
 */
export function applyStatus(spot: Spot, next: SpotStatus, now = new Date()): Spot {
  if (spot.status === next) return spot;
  const updatedAt = now.toISOString();
  if (next === 'tried') {
    return { ...spot, status: next, triedOn: spot.triedOn ?? now.toISOString().slice(0, 10), updatedAt };
  }
  return { ...spot, status: next, triedOn: undefined, updatedAt };
}