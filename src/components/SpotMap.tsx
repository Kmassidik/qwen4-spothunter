import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import maplibregl, { type Map as MLMap, type Popup } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Spot } from '../core/types';
import { DEFAULT_CENTER, DEFAULT_ZOOM } from '../core/types';
import { hasPin } from '../core/spots';

/** Imperative handle for parent-driven map moves (discover results, search). */
export interface SpotMapHandle {
  /** Ease the map to a point at a zoom level (no-op without WebGL). */
  focusPoint: (lat: number, lng: number, zoom?: number) => void;
}

interface Props {
  spots: Spot[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  addMode: boolean;
  onMapPick: (lat: number, lng: number) => void;
  focus: Spot | null;
  /** Discover result pins (unsaved Nominatim finds). */
  discoverPins?: Array<{ key: string; lat: number; lng: number; label: string; selected: boolean }>;
  onDiscoverPin?: (key: string) => void;
  /** Map click outside add mode: select the spot under the cursor (if any). */
  onMapSelect?: (lat: number, lng: number) => void;
  /** The user's own position, shown as a blue dot on the map. */
  userPosition?: { lat: number; lng: number } | null;
}

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** WebGL availability check (happy-dom/jsdom test envs lack it). */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * MapLibre GL map with OSM raster tiles. Markers are plain DOM elements
 * (maplibre Marker), popups are rendered by the parent from `selectedId`.
 * In `addMode`, clicking the map drops/moves a pin.
 */
const SpotMap = forwardRef<SpotMapHandle, Props>(function SpotMap(
  { spots, selectedId, onSelect, addMode, onMapPick, focus, discoverPins = [], onDiscoverPin, onMapSelect, userPosition },
  ref
) {
  const [webglOk] = useState(hasWebGL);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const discoverMarkersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const onSelectRef = useRef(onSelect);
  const onMapPickRef = useRef(onMapPick);
  const onDiscoverPinRef = useRef(onDiscoverPin);
  const onMapSelectRef = useRef(onMapSelect);
  const addModeRef = useRef(addMode);
  const spotsRef = useRef(spots);

  useImperativeHandle(ref, () => ({
    focusPoint(lat, lng, zoom) {
      const map = mapRef.current;
      if (!map) return;
      map.easeTo({ center: [lng, lat], zoom: zoom ?? Math.max(map.getZoom(), 12) });
    }
  }));

  // Keep latest callbacks/props in refs for the map's event handlers,
  // which are bound once at init.
  useEffect(() => {
    onSelectRef.current = onSelect;
    onMapPickRef.current = onMapPick;
    onDiscoverPinRef.current = onDiscoverPin;
    onMapSelectRef.current = onMapSelect;
    addModeRef.current = addMode;
    spotsRef.current = spots;
  });

  // Init map once.
  useEffect(() => {
    if (!webglOk) return;
    const el = containerRef.current;
    if (!el) return;
    const map = new maplibregl.Map({
      container: el,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: [OSM_TILES],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors'
          }
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }]
      },
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM
    });
    map.addControl(new maplibregl.NavigationControl(), 'top-right');
    map.on('click', (e) => {
      if (addModeRef.current) {
        onMapPickRef.current(e.lngLat.lat, e.lngLat.lng);
      } else if (onMapSelectRef.current) {
        onMapSelectRef.current(e.lngLat.lat, e.lngLat.lng);
      }
    });
    mapRef.current = map;
    const markers = markersRef.current;
    const discoverMarkers = discoverMarkersRef.current;
    return () => {
      map.remove();
      mapRef.current = null;
      markers.clear();
      discoverMarkers.clear();
      popupRef.current = null;
    };
  }, [webglOk]);

  // Sync saved-spot markers with spots.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = markersRef.current;
    const seen = new Set<string>();

    for (const spot of spots) {
      if (!hasPin(spot)) continue;
      seen.add(spot.id);
      if (current.has(spot.id)) continue;
      const el = document.createElement('button');
      el.className = `map-marker${spot.id === selectedId ? ' selected' : ''}`;
      el.setAttribute('aria-label', spot.name);
      el.textContent = spot.name.slice(0, 1).toUpperCase();
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([spot.lng!, spot.lat!])
        .addTo(map);
      el.addEventListener('click', () => onSelectRef.current(spot.id));
      current.set(spot.id, marker);
    }

    for (const [id, marker] of current) {
      if (!seen.has(id)) {
        marker.remove();
        current.delete(id);
      }
    }
  }, [spots, selectedId]);

  // Selection highlight: toggle the .selected ring on existing markers.
  useEffect(() => {
    for (const [id, marker] of markersRef.current) {
      marker.getElement().classList.toggle('selected', id === selectedId);
    }
  }, [selectedId]);

  // Sync discover pins (unsaved Nominatim finds).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = discoverMarkersRef.current;
    const seen = new Set<string>();

    for (const pin of discoverPins) {
      seen.add(pin.key);
      if (current.has(pin.key)) continue;
      const el = document.createElement('button');
      el.className = 'map-marker discover-pin';
      el.setAttribute('aria-label', pin.label);
      el.textContent = '✦';
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
      el.addEventListener('click', () => onDiscoverPinRef.current?.(pin.key));
      current.set(pin.key, marker);
    }

    for (const [key, marker] of current) {
      if (!seen.has(key)) {
        marker.remove();
        current.delete(key);
      }
    }
  }, [discoverPins]);

  // Discover-pin highlight: toggle the .selected ring as selection changes.
  useEffect(() => {
    for (const [key, marker] of discoverMarkersRef.current) {
      const pin = discoverPins.find((p) => p.key === key);
      marker.getElement().classList.toggle('selected', Boolean(pin?.selected));
    }
  }, [discoverPins]);

  // Selection: open popup + center map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    popupRef.current?.remove();
    popupRef.current = null;

    if (!selectedId) return;
    const spot = spotsRef.current.find((s) => s.id === selectedId);
    if (!spot || !hasPin(spot)) return;

    const html = document.createElement('div');
    html.className = 'map-popup';
    const title = document.createElement('strong');
    title.textContent = spot.name;
    html.appendChild(title);
    if (spot.dish) {
      const dish = document.createElement('div');
      dish.textContent = spot.dish;
      html.appendChild(dish);
    }
    if (spot.status === 'tried') {
      const tag = document.createElement('div');
      tag.className = 'muted';
      tag.textContent = spot.triedOn ? `Tried ${spot.triedOn}` : 'Tried';
      html.appendChild(tag);
    }

    const popup = new maplibregl.Popup({ offset: 24 }).setLngLat([spot.lng!, spot.lat!]).setHTML('').addTo(map);
    popup.setDOMContent(html);
    popupRef.current = popup;
    map.easeTo({ center: [spot.lng!, spot.lat!], zoom: Math.max(map.getZoom(), 10) });
  }, [selectedId, spots]);

  // Focus prop: center on a spot when it changes (e.g. from list click).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus || !hasPin(focus)) return;
    map.easeTo({ center: [focus.lng!, focus.lat!], zoom: Math.max(map.getZoom(), 10) });
  }, [focus]);

  // The user's own position: a pulsing blue dot, created once and moved after.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!userPosition) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }
    const el = document.createElement('div');
    el.className = 'user-dot';
    el.setAttribute('aria-label', 'Your position');
    el.title = 'You are here';
    const marker = userMarkerRef.current;
    if (!marker) {
      const created = new maplibregl.Marker({ element: el })
        .setLngLat([userPosition.lng, userPosition.lat])
        .addTo(map);
      userMarkerRef.current = created;
      return;
    }
    marker.setLngLat([userPosition.lng, userPosition.lat]);
  }, [userPosition]);

  // Cursor hint in add mode.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !containerRef.current) return;
    containerRef.current.style.cursor = addMode ? 'crosshair' : '';
  }, [addMode]);

  if (!webglOk) {
    return (
      <div className="map-container map-no-webgl" data-testid="map">
        <p className="muted">Map needs WebGL — not available in this browser.</p>
      </div>
    );
  }

  return <div className="map-container" ref={containerRef} data-testid="map" />;
});

export default SpotMap;