/**
 * "Find food near me" — live search of OpenStreetMap food places around
 * the user via the Nominatim search API. No key, no account, free
 * (usage policy: max 1 request/second, descriptive User-Agent).
 * Results are candidates: the user picks which ones to save as spots.
 */

export interface NearbyPlace {
  id: string;
  name: string;
  kind: string; // restaurant / cafe / fast_food / …
  cuisine?: string;
  address?: string;
  lat: number;
  lng: number;
  /** Distance from the search origin, meters. */
  distanceM: number;
  /** Opening hours string (Osmame default tag), when mapped. */
  openingHours?: string;
  /** Phone number, when mapped. */
  phone?: string;
  /** Website URL, when mapped. */
  website?: string;
  /**
   * Photo, gmaps-style: the OSM `image` tag (a direct Wikimedia
   * Commons file URL) when mapped. Only https URLs.
   */
  image?: string;
}

/** Pick the best photo URL from a Nominatim result (https only). */
function extractImage(el: NominatimResult): string | null {
  const candidates = [el.extratags?.image, el.extratags?.wikidata_image].filter(
    (u): u is string => Boolean(u && u.startsWith('https://'))
  );
  return candidates[0] ?? null;
}

// Nominatim's public instance. One instance is enough; the search API is
// the only free OSM endpoint that works from shared/datacenter IPs
// (Overpass mirrors ban or return empty datasets for them).
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

// Food amenities worth searching for. Each becomes one query.
const FOOD_AMENITIES = ['restaurant', 'cafe', 'fast_food', 'food_court', 'bar', 'ice_cream'];

// Nominatim caps `limit` at 50 per request.
const PAGE_SIZE = 50;
const MAX_PAGES = 2;

/** Haversine distance in meters. */
function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Build the Nominatim search URL for one amenity inside a bounding box
 * around the origin. `viewbox` is lon_min,lat_min,lon_max,lat_max.
 */
export function buildNominatimUrl(
  amenity: string,
  lat: number,
  lng: number,
  radiusM: number,
  offset = 0
): string {
  // ~0.0135° per km of latitude; keep the box square-ish at any latitude.
  const dLat = radiusM / 111_000;
  const dLng = radiusM / (111_000 * Math.cos((lat * Math.PI) / 180));
  const viewbox = [
    (lng - dLng).toFixed(6),
    (lat - dLat).toFixed(6),
    (lng + dLng).toFixed(6),
    (lat + dLat).toFixed(6)
  ].join(',');
  const params = new URLSearchParams({
    amenity,
    format: 'jsonv2',
    limit: String(PAGE_SIZE),
    offset: String(offset),
    addressdetails: '1',
    extratags: '1',
    viewbox,
    bounded: '1'
  });
  return `${NOMINATIM_URL}?${params.toString()}`;
}

interface NominatimResult {
  place_id?: number;
  osm_type?: string;
  osm_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  type?: string;
  category?: string;
  address?: Record<string, string>;
  extratags?: Record<string, string>;
  extra?: {
    osm?: {
      tags?: Record<string, string>;
    };
  };
}

/** Parse Nominatim JSON into sorted NearbyPlace candidates. Throws on malformed input. */
export function parseNearbyPlaces(json: unknown, originLat: number, originLng: number): NearbyPlace[] {
  if (!Array.isArray(json)) {
    throw new Error('Nearby search returned an unexpected response.');
  }
  const places: NearbyPlace[] = [];
  for (const el of json as NominatimResult[]) {
    const lat = Number(el.lat);
    const lng = Number(el.lon);
    const name = el.name?.trim();
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) continue; // unnamed rows are useless as candidates
    const addr = el.address ?? {};
    const street = [addr.road, addr.house_number ? `${addr.house_number}` : ''].filter(Boolean).join(' ').trim();
    const locality = [addr.suburb, addr.city, addr.town, addr.village].filter(Boolean).join(', ');
    const tags = { ...(el.extratags ?? {}), ...(el.extra?.osm?.tags ?? {}) };
    const image = extractImage(el);
    places.push({
      id: `osm-${el.osm_type ?? 'node'}-${el.osm_id ?? el.place_id ?? places.length}`,
      name,
      kind: el.type ?? el.category ?? 'place',
      cuisine: tags.cuisine,
      address: [street, locality].filter(Boolean).join(', ') || undefined,
      lat,
      lng,
      distanceM: Math.round(distanceM(originLat, originLng, lat, lng)),
      openingHours: tags.opening_hours,
      phone: tags['phone'] ?? tags['contact:telephone'],
      website: tags['website'] ?? tags['contact:website'],
      image: image ?? undefined
    });
  }
  places.sort((a, b) => a.distanceM - b.distanceM);
  return places;
}

/** GET one Nominatim page; throws a user-readable error on failure. */
async function fetchPage(url: string, fetchImpl: typeof fetch): Promise<NominatimResult[]> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      headers: { Accept: 'application/json' }
    });
  } catch {
    throw new Error('network');
  }
  if (!res.ok) throw new Error(`http:${res.status}`);
  // Nominatim can answer 200 with an HTML error page; only trust JSON.
  const ctype = res.headers.get('content-type') ?? '';
  if (!ctype.includes('json')) throw new Error('non-json');
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new Error('non-json');
  }
  if (!Array.isArray(json)) throw new Error('non-json');
  return json as NominatimResult[];
}

/** Sleep for `ms` (Nominatim asks for ≤1 request/second). */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A geocoded point for the search bar ("search a place, discover around it"). */
export interface GeoHit {
  lat: number;
  lng: number;
  name: string;
}

/**
 * Geocode a free-text query to its best Nominatim match (the search bar's
 * "no local hits → look the place up → discover around it" leg).
 * Returns null when nothing matches; throws on network/parse failure.
 */
export async function geocodeFirst(
  query: string,
  fetchImpl: typeof fetch = fetch
): Promise<GeoHit | null> {
  const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1' });
  let results: NominatimResult[];
  try {
    results = await fetchPage(`${NOMINATIM_URL}?${params.toString()}`, fetchImpl);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'network')
      throw new Error('Place search failed — check your connection.', { cause: err });
    throw new Error('Place search is busy right now. Try again in a minute.', { cause: err });
  }
  const el = results[0];
  if (!el) return null;
  const lat = Number(el.lat);
  const lng = Number(el.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const name =
    el.name?.trim() ||
    el.display_name?.trim() ||
    [el.address?.suburb, el.address?.city, el.address?.town, el.address?.village]
      .filter(Boolean)
      .join(', ') ||
    query;
  return { lat, lng, name };
}

/**
 * Search for food places near a point. Runs one Nominatim query per food
 * amenity (rate-limited to 1 request/second), merges and dedupes results.
 * Throws with a user-readable message when every query failed.
 */
export async function findNearbyFood(
  lat: number,
  lng: number,
  radiusM = 1500,
  fetchImpl: typeof fetch = fetch,
  sleepImpl: (ms: number) => Promise<void> = sleep
): Promise<NearbyPlace[]> {
  const seen = new Map<string, NearbyPlace>();
  let lastError: string | null = null;
  let firstRequest = true;

  for (const amenity of FOOD_AMENITIES) {
    for (let page = 0; page < MAX_PAGES; page++) {
      if (!firstRequest) await sleepImpl(1100); // stay under Nominatim's 1 req/s policy
      firstRequest = false;
      const url = buildNominatimUrl(amenity, lat, lng, radiusM, page * PAGE_SIZE);
      try {
        const results = await fetchPage(url, fetchImpl);
        for (const place of parseNearbyPlaces(results, lat, lng)) seen.set(place.id, place);
        // Short page (or no results): this amenity is exhausted.
        if (results.length < PAGE_SIZE) break;
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        break; // amenity failed; try the next one
      }
    }
  }

  if (seen.size > 0) {
    return [...seen.values()].sort((a, b) => a.distanceM - b.distanceM);
  }
  if (lastError === 'network') {
    throw new Error('Nearby search failed — check your connection and try again.');
  }
  if (lastError) {
    throw new Error('Nearby search is busy right now. Try again in a minute.');
  }
  // Every query answered but found nothing: empty is a valid answer.
  return [];
}