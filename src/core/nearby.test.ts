import { describe, it, expect } from 'bun:test';
import { buildNominatimUrl, parseNearbyPlaces, findNearbyFood, geocodeFirst } from './nearby';

const ORIGIN = { lat: 35.68, lng: 139.77 };

describe('buildNominatimUrl', () => {
  it('targets the amenity inside a bounding box around the point', () => {
    const url = buildNominatimUrl('restaurant', 35.68, 139.77, 1500);
    expect(url).toContain('nominatim.openstreetmap.org');
    expect(url).toContain('amenity=restaurant');
    expect(url).toContain('bounded=1');
    expect(url).toContain('viewbox=');
    expect(url).toContain('format=jsonv2');
    expect(url).toContain('limit=50');
  });

  it('offsets pagination', () => {
    const url = buildNominatimUrl('cafe', 35.68, 139.77, 1500, 50);
    expect(url).toContain('offset=50');
  });
});

describe('parseNearbyPlaces', () => {
  it('maps Nominatim results to places with distance and address', () => {
    const json = [
      {
        place_id: 1,
        osm_type: 'node',
        osm_id: 111,
        lat: '35.6801',
        lon: '139.7702',
        name: 'Fake Diner',
        type: 'restaurant',
        category: 'amenity',
        address: { road: 'Main St', house_number: '5', city: 'Tokyo' },
        extratags: { cuisine: 'japanese' }
      },
      {
        place_id: 2,
        osm_type: 'node',
        osm_id: 222,
        lat: '35.6900',
        lon: '139.7800',
        name: 'Far Cafe',
        type: 'cafe',
        category: 'amenity',
        address: {}
      }
    ];
    const places = parseNearbyPlaces(json, ORIGIN.lat, ORIGIN.lng);
    expect(places).toHaveLength(2);
    expect(places[0].name).toBe('Fake Diner');
    expect(places[0].cuisine).toBe('japanese');
    expect(places[0].address).toContain('Main St');
    expect(places[0].distanceM).toBeLessThan(places[1].distanceM);
  });

  it('skips unnamed results', () => {
    const json = [
      { place_id: 1, osm_type: 'node', osm_id: 1, lat: '35.68', lon: '139.77', name: '', type: 'restaurant' },
      { place_id: 2, osm_type: 'node', osm_id: 2, lat: '35.68', lon: '139.77', name: 'Named', type: 'restaurant' }
    ];
    const places = parseNearbyPlaces(json, ORIGIN.lat, ORIGIN.lng);
    expect(places).toHaveLength(1);
    expect(places[0].name).toBe('Named');
  });

  it('throws on malformed input', () => {
    expect(() => parseNearbyPlaces({}, ORIGIN.lat, ORIGIN.lng)).toThrow();
    expect(() => parseNearbyPlaces(null, ORIGIN.lat, ORIGIN.lng)).toThrow();
    expect(() => parseNearbyPlaces({ error: 'x' }, ORIGIN.lat, ORIGIN.lng)).toThrow();
  });

  it('uses the OSM image tag when present, otherwise no image', () => {
    const withTag = parseNearbyPlaces(
      [
        {
          place_id: 1, osm_type: 'node', osm_id: 111, lat: '35.68', lon: '139.77',
          name: 'Tagged', type: 'bar',
          extratags: { image: 'https://example.com/photo.jpg' }
        }
      ],
      ORIGIN.lat, ORIGIN.lng
    );
    expect(withTag[0].image).toBe('https://example.com/photo.jpg');

    const bare = parseNearbyPlaces(
      [
        { place_id: 2, osm_type: 'node', osm_id: 222, lat: '35.68', lon: '139.77', name: 'Bare', type: 'bar' }
      ],
      ORIGIN.lat, ORIGIN.lng
    );
    expect(bare[0].image).toBeUndefined();
  });

  it('reads hours, phone, and website from extratags and extra.osm.tags', () => {
    const json = [
      {
        place_id: 1, osm_type: 'node', osm_id: 1, lat: '35.68', lon: '139.77',
        name: 'Rich', type: 'bar',
        extratags: { opening_hours: 'Mo-Su 10:00-23:00' },
        extra: { osm: { tags: { 'contact:telephone': '+62 21 555', website: 'https://rich.example' } } }
      }
    ];
    const places = parseNearbyPlaces(json, ORIGIN.lat, ORIGIN.lng);
    expect(places[0].openingHours).toBe('Mo-Su 10:00-23:00');
    expect(places[0].phone).toBe('+62 21 555');
    expect(places[0].website).toBe('https://rich.example');
  });
});

describe('findNearbyFood', () => {
  const jsonPage = (name: string, id: number) =>
    new Response(
      JSON.stringify([
        { place_id: id, osm_type: 'node', osm_id: id, lat: '35.6801', lon: '139.7702', name, type: 'restaurant', category: 'amenity', address: {} }
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const noSleep = async () => {};

  it('queries each amenity and returns deduped, distance-sorted places', async () => {
    const seenUrls: string[] = [];
    const fetchImpl = (async (url: string | URL | Request) => {
      seenUrls.push(String(url));
      return jsonPage('Fake Diner', seenUrls.length);
    }) as typeof fetch;

    const places = await findNearbyFood(ORIGIN.lat, ORIGIN.lng, 1000, fetchImpl, noSleep);
    expect(seenUrls.length).toBeGreaterThanOrEqual(6); // one query per amenity
    expect(seenUrls.every((u) => u.includes('nominatim'))).toBe(true);
    expect(seenUrls.some((u) => u.includes('amenity=cafe'))).toBe(true);
    expect(places[0].name).toBe('Fake Diner');
  });

  it('reports HTTP failures with a readable message', async () => {
    const fetchImpl = (async () => new Response('nope', { status: 504 })) as typeof fetch;
    await expect(findNearbyFood(ORIGIN.lat, ORIGIN.lng, 1000, fetchImpl, noSleep)).rejects.toThrow(/busy/);
  });

  it('treats a 200 HTML error page as a failure', async () => {
    const fetchImpl = (async () =>
      new Response('<html>error</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })) as typeof fetch;
    await expect(findNearbyFood(ORIGIN.lat, ORIGIN.lng, 1000, fetchImpl, noSleep)).rejects.toThrow(/busy/);
  });

  it('reports network failures with a readable message', async () => {
    const fetchImpl = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(findNearbyFood(ORIGIN.lat, ORIGIN.lng, 1000, fetchImpl, noSleep)).rejects.toThrow(/connection/i);
  });

  it('returns an empty list when every query answers with nothing', async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
    const places = await findNearbyFood(ORIGIN.lat, ORIGIN.lng, 1000, fetchImpl, noSleep);
    expect(places).toEqual([]);
  });
});

describe('geocodeFirst', () => {
  const jsonBody = (body: unknown, contentType = 'application/json') =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': contentType } });

  it('returns the top match with name fallback to the query', async () => {
    const fetchImpl = (async () =>
      jsonBody([
        {
          place_id: 1,
          osm_type: 'node',
          osm_id: 11,
          lat: '-6.2349',
          lon: '106.9896',
          display_name: 'Bekasi, Jawa Barat',
          address: { city: 'Bekasi' }
        }
      ])) as typeof fetch;
    const hit = await geocodeFirst('bekasi', fetchImpl);
    expect(hit).toEqual({ lat: -6.2349, lng: 106.9896, name: 'Bekasi, Jawa Barat' });
  });

  it('falls back to the query when the result has no name', async () => {
    const fetchImpl = (async () =>
      jsonBody([{ place_id: 1, lat: '35.68', lon: '139.77' }])) as typeof fetch;
    const hit = await geocodeFirst('somewhere', fetchImpl);
    expect(hit?.name).toBe('somewhere');
  });

  it('returns null when nothing matches', async () => {
    const fetchImpl = (async () => jsonBody([])) as typeof fetch;
    expect(await geocodeFirst('zzz qqq', fetchImpl)).toBeNull();
  });

  it('reports network failures with a readable message', async () => {
    const fetchImpl = (async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    await expect(geocodeFirst('x', fetchImpl)).rejects.toThrow(/connection/i);
  });
});