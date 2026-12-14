import type { Spot, SpotInput, SpotStatus } from './types';

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return isFiniteNumber(lat) && isFiniteNumber(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function optionalString(v: unknown): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t.length > 0 ? t : undefined;
}

function optionalIsoDate(v: unknown): string | undefined {
  const s = optionalString(v);
  if (!s) return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}

function optionalIsoDateTime(v: unknown): string | undefined {
  const s = optionalString(v);
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isNaN(t) ? undefined : s;
}

/**
 * Validate arbitrary data as a Spot. Returns the spot or null.
 * Used by JSON import; rejects malformed records instead of importing junk.
 */
export function validateSpot(raw: unknown): Spot | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;

  const name = optionalString(r.name);
  if (!name) return null;

  const hasPin = isValidCoord(r.lat, r.lng);
  const lat = hasPin ? (r.lat as number) : undefined;
  const lng = hasPin ? (r.lng as number) : undefined;
  if (hasPin === false && r.lat !== undefined && r.lat !== null) return null;

  const status: SpotStatus = r.status === 'tried' ? 'tried' : 'wishlist';
  const createdAt = optionalIsoDateTime(r.createdAt);
  const updatedAt = optionalIsoDateTime(r.updatedAt);

  return {
    id: optionalString(r.id) ?? crypto.randomUUID(),
    name,
    address: optionalString(r.address) ?? '',
    lat: lat ?? 0,
    lng: lng ?? 0,
    sourceUrl: optionalString(r.sourceUrl),
    note: optionalString(r.note),
    dish: optionalString(r.dish),
    status,
    triedOn: status === 'tried' ? optionalIsoDate(r.triedOn) : undefined,
    createdAt: createdAt ?? new Date(0).toISOString(),
    updatedAt: updatedAt ?? createdAt ?? new Date(0).toISOString()
  };
}

/** Validate a whole export/import document. Returns spots or null. */
export function parseSpotsDocument(raw: unknown): Spot[] | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.spots)) return null;
  const spots: Spot[] = [];
  for (const entry of r.spots) {
    const spot = validateSpot(entry);
    if (!spot) return null; // one bad record rejects the whole document (user-visible error)
    spots.push(spot);
  }
  return spots;
}

/**
 * Validate a draft from the add/edit form OR one-tap quick capture.
 * Quick-captured spots may have no pin/address yet — they stay valid with
 * just a name (the pin can be added later from the map).
 */
export function validateSpotDraft(draft: SpotInput): { ok: true; spot: Spot } | { ok: false; error: string } {
  const name = optionalString(draft.name);
  if (!name) return { ok: false, error: 'Name is required.' };

  const hasPin = isValidCoord(draft.lat, draft.lng);
  const lat = hasPin ? (draft.lat as number) : undefined;
  const lng = hasPin ? (draft.lng as number) : undefined;

  return {
    ok: true,
    spot: {
      id: draft.id ?? crypto.randomUUID(),
      name,
      address: optionalString(draft.address) ?? '',
      ...(hasPin ? { lat, lng } : {}),
      sourceUrl: optionalString(draft.sourceUrl),
      note: optionalString(draft.note),
      dish: optionalString(draft.dish),
      status: draft.status === 'tried' ? 'tried' : 'wishlist',
      triedOn: draft.status === 'tried' ? optionalIsoDate(draft.triedOn) : undefined,
      createdAt: optionalIsoDateTime(draft.createdAt) ?? new Date().toISOString(),
      updatedAt: optionalIsoDateTime(draft.updatedAt) ?? new Date().toISOString()
    }
  };
}