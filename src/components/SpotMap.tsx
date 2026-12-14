import { useEffect, useRef, useState } from 'react';
import maplibregl, { type Map as MLMap, type Popup } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Spot } from '../core/types';
import { DEFAULT_CENTER, DEFAULT_ZOOM } from '../core/types';
import { hasPin } from '../core/spots';

interface Props {
  spots: Spot[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  addMode: boolean;
  onMapPick: (lat: number, lng: number) => void;
  focus: Spot | null;
}

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** WebGL availability check (happy-dom/jsdom test envs lack it). */
function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * MapLibre GL map with OSM raster tiles. Markers are plain DOM elements
 * (maplibre Marker), popups are rendered by the parent from `selectedId`.
 * In `addMode`, clicking the map drops/moves a pin.
 */
export default function SpotMap({ spots, selectedId, onSelect, addMode, onMapPick, focus }: Props) {
  const [webglOk] = useState(hasWebGL);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<Map<string, maplibregl.Marker>>(new Map());
  const popupRef = useRef<Popup | null>(null);
  const onSelectRef = useRef(onSelect);
  const onMapPickRef = useRef(onMapPick);
  const addModeRef = useRef(addMode);
  const spotsRef = useRef(spots);

  // Keep latest callbacks/props in refs for the map's event handlers,
  // which are bound once at init.
  useEffect(() => {
    onSelectRef.current = onSelect;
    onMapPickRef.current = onMapPick;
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
      }
    });
    mapRef.current = map;
    const markers = markersRef.current;
    return () => {
      map.remove();
      mapRef.current = null;
      markers.clear();
      popupRef.current = null;
    };
  }, [webglOk]);

  // Sync markers with spots.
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
      el.className = 'map-marker';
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
  }, [spots]);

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
}