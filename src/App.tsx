import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeo } from './lib/seo';
import type { Spot, SpotInput, VideoNote } from './core/types';
import { openStore, type SpotStore } from './core/storage';
import { filterByStatus, hasPin, nearbySpots, sortSpots, type SortMode, type StatusFilter } from './core/spots';
import { distanceKm, formatDistance, mapsDirectionsUrl } from './core/geo';
import { extractUrl, parseShareTarget, quickDraftFrom } from './core/share';
import { findNearbyFood, geocodeFirst } from './core/nearby';
import SpotMap, { type SpotMapHandle } from './components/SpotMap';
import SpotForm from './components/SpotForm';
import SpotList from './components/SpotList';
import DiscoverPanel, { toPlaceEntry, type DiscoverFilter, type DiscoverSort, type PlaceEntry } from './components/DiscoverPanel';
import YouTubePanel from './components/YouTubePanel';
import DetailCard, { detailFromEntry, detailFromSpot, type DetailInfo, type Selection } from './components/DetailCard';

type Tab = 'discover' | 'saved' | 'youtube';
type AddMode = 'none' | 'form' | 'map-pick';

interface UserLocation {
  lat: number;
  lng: number;
}

/**
 * Friendly message for geolocation failures. On http:// (non-localhost)
 * origins browsers block GPS outright, so the raw error is useless — point
 * the user at the manual fallback instead.
 */
function describeGeoError(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) {
    return window.location.protocol === 'https:' || window.location.hostname === 'localhost'
      ? 'Location permission denied — allow it in the browser, or use 📍 Set location.'
      : 'This site is not https, so the browser blocks GPS. Use 📍 Set location to type your coordinates.';
  }
  if (err.code === err.POSITION_UNAVAILABLE) {
    return 'Your position is unavailable right now. Use 📍 Set location to type your coordinates.';
  }
  return 'Locating took too long. Use 📍 Set location to type your coordinates.';
}

interface AppProps {
  /** IndexedDB name override (tests inject a fresh name per run). */
  dbName?: string;
}

export default function App({ dbName }: AppProps) {
  const [store, setStore] = useState<SpotStore | null>(null);
  const resolvedDbName = dbName ?? import.meta.env?.VITE_DB_NAME ?? 'spothunter';
  // Parsed per mount (not in an effect, to avoid effect-body setState):
  // the share-target URL pre-fills the add form and is cleaned from the URL
  // so a refresh does not re-open the form.
  const [initialShare] = useState(() => {
    const share = parseShareTarget(new URLSearchParams(window.location.search));
    if (share.url) window.history.replaceState({}, '', window.location.pathname);
    return share;
  });
  const [storageError, setStorageError] = useState<string | null>(null);
  const [online, setOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [videos, setVideos] = useState<VideoNote[]>([]);
  const [tab, setTab] = useState<Tab>('discover');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [addMode, setAddMode] = useState<AddMode>('none');
  const [editing, setEditing] = useState<Spot | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(() => {
    // Restore the last known position so the map opens where the user
    // actually is, instead of the hardcoded default center (Jatinegara).
    try {
      const raw = localStorage.getItem('spothunter:location');
      if (!raw) return null;
      const pos = JSON.parse(raw) as { lat?: number; lng?: number };
      if (
        typeof pos?.lat === 'number' &&
        typeof pos?.lng === 'number' &&
        Number.isFinite(pos.lat) &&
        Number.isFinite(pos.lng)
      ) {
        return { lat: pos.lat, lng: pos.lng };
      }
    } catch {
      // Corrupt or unavailable storage: fall back to no saved position.
    }
    return null;
  });
  const [geoError, setGeoError] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<SpotInput | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [discoverEntries, setDiscoverEntries] = useState<PlaceEntry[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [hasDiscovered, setHasDiscovered] = useState(false);
  const [discoverFilter, setDiscoverFilter] = useState<DiscoverFilter>('all');
  const [discoverSort, setDiscoverSort] = useState<DiscoverSort>('distance');
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const toastTimer = useRef<number | undefined>(undefined);
  const quickRef = useRef<HTMLInputElement>(null);
  const mapRef = useRef<SpotMapHandle>(null);

  // Track connectivity so the UI can say "offline" instead of blaming the
  // network on every failed request.
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2300);
  }, []);

  const refresh = useCallback(async () => {
    if (!store) return;
    setSpots(await store.getAll());
  }, [store]);

  const refreshVideos = useCallback(async () => {
    if (!store) return;
    setVideos(await store.listVideos());
  }, [store]);

  // Boot: open IndexedDB (spots + videos), load both collections.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await openStore(resolvedDbName);
        if (cancelled) return;
        setStore(s);
        setSpots(await s.getAll());
        setVideos(await s.listVideos());
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setStorageError(
            'Could not open local storage (private browsing?). Spots cannot be saved in this mode.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [resolvedDbName]);

  // Persist the position whenever it changes.
  useEffect(() => {
    if (!userLocation) return;
    try {
      localStorage.setItem('spothunter:location', JSON.stringify(userLocation));
    } catch {
      // Storage unavailable (private mode): position just won't persist.
    }
  }, [userLocation]);

  // One-tap quick capture: share-target URL or pasted text becomes a saved
  // spot immediately (name derived from the share title, URL as provenance).
  // The form is for *details*, never required.
  const selectSpot = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      const spot = id ? spots.find((s) => s.id === id) ?? null : null;
      setSelection(spot ? { kind: 'spot', spot } : null);
    },
    [spots]
  );

  const quickCapture = useCallback(
    async (text: string | null, url: string | null, opts?: { silent?: boolean }) => {
      if (!store) {
        if (!opts?.silent) showToast('Storage not ready yet — try again in a second.');
        return;
      }
      const draft = quickDraftFrom(text, url);
      if (!draft) {
        if (!opts?.silent) showToast('No link found. Paste a TikTok / YouTube / Reels link.');
        return;
      }
      try {
        const saved = await store.upsert({ name: draft.name, sourceUrl: draft.sourceUrl });
        await refresh();
        selectSpot(saved.id);
        if (!opts?.silent) {
          showToast(`Saved “${saved.name}” — add a pin from the map when you're ready.`);
        }
      } catch (err) {
        if (!opts?.silent) showToast(err instanceof Error ? err.message : 'Could not save spot.');
      }
    },
    [store, refresh, showToast, selectSpot]
  );

  // Boot-time share target: capture immediately, no form. The share sheet
  // already confirmed the link, so a failed capture stays silent (no toast).
  const bootCaptureDone = useRef(false);
  useEffect(() => {
    if (bootCaptureDone.current || !store || !initialShare.url) return;
    bootCaptureDone.current = true;
    void quickCapture(initialShare.name, initialShare.url, { silent: true });
  }, [store, initialShare, quickCapture]);

  /** Discover food around a point via Nominatim (the shipped near-me search). */
  const runDiscover = useCallback(
    async (origin: UserLocation, opts?: { label?: string; radiusM?: number }) => {
      setDiscoverLoading(true);
      setDiscoverError(null);
      setTab('discover');
      try {
        const places = await findNearbyFood(origin.lat, origin.lng, opts?.radiusM ?? 1500);
        const savedIds = new Set(spots.filter((s) => s.placeId).map((s) => s.placeId as string));
        setDiscoverEntries(places.map((p) => toPlaceEntry(p, savedIds)));
        setHasDiscovered(true);
        mapRef.current?.focusPoint(origin.lat, origin.lng, 13);
        const label = opts?.label
          ? `around ${opts.label}`
          : `${origin.lat.toFixed(3)}, ${origin.lng.toFixed(3)}`;
        showToast(
          places.length > 0
            ? `${places.length} food place${places.length === 1 ? '' : 's'} found ${label}.`
            : `No food places found ${label}.`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Nearby search failed.';
        setDiscoverError(msg);
        showToast(
          navigator.onLine
            ? 'Could not reach food search. Check your connection.'
            : 'You are offline — connect to search for food nearby.'
        );
      } finally {
        setDiscoverLoading(false);
      }
    },
    [showToast, spots]
  );

  /**
   * Manual "my location": type coordinates and show that position on the map.
   * The browser geolocation API is blocked on http:// non-localhost origins,
   * so this is the reliable fallback. Discovering food nearby is a separate,
   * explicit action (Discover tab / search), never automatic.
   */
  const handleManualLocation = useCallback(() => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      setManualError('Enter valid coordinates (lat −90…90, lng −180…180).');
      return;
    }
    const origin = { lat, lng };
    setManualError(null);
    setManualOpen(false);
    setUserLocation(origin);
    mapRef.current?.focusPoint(origin.lat, origin.lng, 14);
  }, [manualLat, manualLng]);

  /** "My location": center the map on the user's saved position (blue dot). */
  const handleShowMyLocation = useCallback(() => {
    if (!userLocation) return;
    mapRef.current?.focusPoint(userLocation.lat, userLocation.lng, 14);
  }, [userLocation]);

  /** Locate: show the user's own position on the map — nothing else. */
  const handleGeolocate = useCallback(() => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('Geolocation is not supported by this browser. Use 📍 Set location instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => setGeoError(describeGeoError(err))
    );
  }, []);

  /** "Find food near me": locate, then discover around that position. */
  const handleFindNearMe = useCallback(() => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('Geolocation is not supported by this browser. Use 📍 Set location instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(origin);
        void runDiscover(origin, { radiusM: 1500 });
      },
      (err) => setGeoError(describeGeoError(err))
    );
  }, [runDiscover]);

  /** Search bar: filter loaded results, else geocode the query, else discover. */
  const handleSearch = useCallback(async () => {
    const q = searchQuery.trim();
    if (!q) {
      handleGeolocate();
      return;
    }
    if (discoverEntries.length > 0) {
      const needle = q.toLowerCase();
      const hits = discoverEntries.filter((p) =>
        `${p.name} ${p.kind} ${p.cuisine ?? ''} ${p.address ?? ''}`.toLowerCase().includes(needle)
      );
      if (hits.length > 0) {
        setTab('discover');
        showToast(`${hits.length} matching place${hits.length === 1 ? '' : 's'} in the current results.`);
        return;
      }
    }
    setSearching(true);
    try {
      const hit = await geocodeFirst(q);
      if (!hit) {
        showToast('No matching food or place found nearby');
        return;
      }
      const origin = { lat: hit.lat, lng: hit.lng };
      setUserLocation(origin);
      await runDiscover(origin, { label: hit.name, radiusM: 2500 });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Place search unavailable');
    } finally {
      setSearching(false);
    }
  }, [searchQuery, discoverEntries, handleGeolocate, runDiscover, showToast]);

  // Map click outside add mode: select the pinned spot under the cursor.
  const handleMapSelect = useCallback(
    (lat: number, lng: number) => {
      let best: { id: string; d: number } | null = null;
      for (const spot of spots) {
        if (!hasPin(spot)) continue;
        const d = distanceKm(lat, lng, spot.lat!, spot.lng!);
        if (d < 0.25 && (best === null || d < best.d)) best = { id: spot.id, d };
      }
      selectSpot(best ? best.id : null);
    },
    [spots, selectSpot]
  );

  const handleSave = useCallback(
    async (draft: SpotInput) => {
      if (!store) return;
      try {
        await store.upsert(draft);
        setAddMode('none');
        setEditing(null);
        setPendingDraft(null);
        await refresh();
        showToast(draft.id ? 'Spot updated.' : 'Spot saved.');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save spot.');
      }
    },
    [store, refresh, showToast]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      if (!store) return;
      await store.delete(id);
      if (selectedId === id) {
        setSelectedId(null);
        setSelection(null);
      }
      await refresh();
      showToast('Spot deleted.');
    },
    [store, selectedId, refresh, showToast]
  );

  const handleToggleStatus = useCallback(
    async (id: string) => {
      if (!store) return;
      const spot = spots.find((s) => s.id === id);
      if (!spot) return;
      await store.setStatus(id, spot.status === 'tried' ? 'wishlist' : 'tried');
      await refresh();
    },
    [store, spots, refresh]
  );

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      if (!store) return;
      const spot = spots.find((s) => s.id === id);
      if (!spot) return;
      await store.setFavorite(id, !spot.favorite);
      await refresh();
      showToast(spot.favorite ? `Removed “${spot.name}” from favorites.` : `“${spot.name}” is a favorite.`);
    },
    [store, spots, refresh, showToast]
  );

  // Share a spot with its video link (Web Share API where available).
  const handleShareSpot = useCallback(
    async (spot: Spot) => {
      const text = spot.sourceUrl
        ? `${spot.name} — check it out: ${spot.sourceUrl}`
        : `${spot.name}${spot.address ? ` (${spot.address})` : ''} — saved on SpotHunter`;
      const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
      if (nav.share) {
        try {
          await nav.share({ title: spot.name, text });
          return;
        } catch {
          // User dismissed or share failed — fall through to copy.
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        showToast('Copied — paste it anywhere.');
      } catch {
        showToast('Could not share from here.');
      }
    },
    [showToast]
  );

  /** Save a discover result (or detail-card place) as a real spot. */
  const saveEntry = useCallback(
    async (entry: PlaceEntry) => {
      if (!store) return;
      try {
        await store.upsert({
          name: entry.name,
          address: entry.address ?? '',
          lat: entry.lat,
          lng: entry.lng,
          placeId: entry.placeId,
          note: `via discover · ${entry.kind}${entry.cuisine ? ` · ${entry.cuisine}` : ''}`
        });
        setDiscoverEntries((prev) =>
          prev.map((p) => (p.placeId === entry.placeId ? { ...p, saved: true } : p))
        );
        await refresh();
        showToast(`Saved “${entry.name}” to your spots.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save spot.');
      }
    },
    [store, refresh, showToast]
  );

  // Saved place ids from discover results (dedupe saves by OSM id).
  // Saved badges are derived at render time (below), never synced via effect.
  const savedPlaceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const spot of spots) if (spot.placeId) ids.add(spot.placeId);
    return ids;
  }, [spots]);

  const discoverEntriesView = useMemo(
    () => discoverEntries.map((p) => ({ ...p, saved: savedPlaceIds.has(p.placeId) })),
    [discoverEntries, savedPlaceIds]
  );

  // Selecting a discover result or spot opens the map detail card.
  const selectEntry = useCallback(
    (entry: PlaceEntry) => {
      setSelection({ kind: 'place', entry });
      mapRef.current?.focusPoint(entry.lat, entry.lng, 15);
    },
    []
  );

  const handleMapPick = useCallback(
    (lat: number, lng: number) => {
      // Pin drop on a selected spot updates it in place (one tap, no form).
      if (selectedId) {
        const spot = spots.find((s) => s.id === selectedId);
        if (spot) {
          void (async () => {
            if (!store) return;
            await store.upsert({ ...spot, lat, lng });
            await refresh();
            showToast('Pin updated.');
          })();
          return;
        }
      }
      setPendingDraft((prev) => ({ ...(prev ?? { name: '' }), lat, lng }));
      setAddMode('form');
    },
    [selectedId, spots, store, refresh, showToast]
  );

  const handlePasteLink = useCallback(
    (text: string) => {
      const url = extractUrl(text);
      if (!url) {
        showToast('No link found in that text.');
        return;
      }
      void quickCapture(text, url);
    },
    [quickCapture, showToast]
  );

  // Clipboard one-tap: read the clipboard, extract URL, save instantly.
  const handleClipboardCapture = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      const url = extractUrl(text);
      if (!url) {
        showToast('No link in the clipboard. Copy a video link first.');
        return;
      }
      void quickCapture(text, url);
    } catch {
      // Clipboard API blocked (permissions / insecure context): fall back to paste box.
      quickRef.current?.focus();
      showToast('Clipboard blocked — paste the link instead.');
    }
  }, [quickCapture, showToast]);

  const handleAddVideo = useCallback(
    async (input: { videoId: string; title: string; notes: string }) => {
      if (!store) return;
      try {
        await store.addVideo(input);
        await refreshVideos();
        showToast('Video and notes saved');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save video.');
      }
    },
    [store, refreshVideos, showToast]
  );

  const handleDeleteVideo = useCallback(
    async (id: string) => {
      if (!store) return;
      await store.deleteVideo(id);
      await refreshVideos();
      showToast('Video removed');
    },
    [store, refreshVideos, showToast]
  );

  const visible = useMemo(() => {
    const filtered = filterByStatus(spots, filter);
    return sortSpots(filtered, sortMode, userLocation ?? undefined);
  }, [spots, filter, sortMode, userLocation]);


  const selected = useMemo(
    () => spots.find((s) => s.id === selectedId) ?? null,
    [spots, selectedId]
  );

  const storeLoading = store === null && storageError === null;

  const distanceFor = useCallback(
    (spot: Spot): string | null => {
      if (!userLocation || !hasPin(spot)) return null;
      return formatDistance(distanceKm(userLocation.lat, userLocation.lng, spot.lat!, spot.lng!));
    },
    [userLocation]
  );

  // Nearby highlight: wishlist spots within 2km of the user (one-tap nudge).
  const nearby = useMemo(() => {
    if (!userLocation) return new Set<string>();
    return new Set(nearbySpots(spots, userLocation).map((s) => s.id));
  }, [spots, userLocation]);

  // Detail card content from the current selection (spot or discover place).
  const detail: DetailInfo | null = useMemo(() => {
    if (selection?.kind === 'spot') return detailFromSpot(selection.spot);
    if (selection?.kind === 'place') return detailFromEntry(selection.entry);
    return null;
  }, [selection]);

  // Discover result pins on the map (unsaved finds).
  const discoverPins = useMemo(
    () =>
      discoverEntries.map((e) => ({
        key: e.key,
        lat: e.lat,
        lng: e.lng,
        label: e.name,
        selected: selection?.kind === 'place' && selection.entry.key === e.key
      })),
    [discoverEntries, selection]
  );

  const handleDiscoverPin = useCallback(
    (key: string) => {
      const entry = discoverEntries.find((e) => e.key === key);
      if (entry) selectEntry(entry);
    },
    [discoverEntries, selectEntry]
  );

  const handleSaveDetail = useCallback(() => {
    if (selection?.kind === 'place') void saveEntry(selection.entry);
  }, [selection, saveEntry]);

  const handleRefreshNearby = useCallback(() => {
    if (userLocation) {
      void runDiscover(userLocation, { radiusM: 1500 });
      return;
    }
    // No position yet: locate first, then discover around it.
    if (!('geolocation' in navigator)) {
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const origin = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(origin);
        void runDiscover(origin, { radiusM: 1500 });
      },
      (err) => setGeoError(err.message || 'Could not get your location.')
    );
  }, [userLocation, runDiscover]);

  const handleOpenAddSpot = useCallback(() => {
    setEditing(null);
    setPendingDraft(null);
    setAddMode('form');
  }, []);

  const locationLabel = userLocation
    ? `Your position: ${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`
    : 'Explore places around you.';

  useSeo({
    title: 'SpotHunter — find your next favorite spot',
    description:
      'Discover food near you, save viral spots from TikTok, Reels, and YouTube links in one tap, and keep YouTube food-video notes. Local-first: no account, no telemetry.',
    path: '/app'
  });

  return (
    <div className="app">
      {/* WCAG 2.4.1: skip link so keyboard users can jump past the navbar. */}
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brandmark" aria-hidden="true">⌖</span>
          <span>
            <span className="brandname">SpotHunter</span>
            <span className="brandtag">YOUR NEXT GOOD BITE</span>
          </span>
        </Link>

        <div className="searchbar">
          <input
            type="search"
            className="search-input"
            data-testid="search-input"
            placeholder="Search food, place, or craving…"
            aria-label="Search food, place, or craving"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSearch();
            }}
          />
          <button type="button" className="btn primary" data-testid="search-btn" onClick={() => void handleSearch()} disabled={searching}>
            {searching ? '…' : 'Search ↗'}
          </button>
          {userLocation ? (
            <button
              type="button"
              className="btn locate-btn"
              aria-label="Center the map on my position"
              title="Center the map on your position"
              data-testid="locate-btn"
              onClick={handleShowMyLocation}
            >
              ◎ My location
            </button>
          ) : (
            <button
              type="button"
              className="btn locate-btn"
              aria-label="Use my location"
              title="Show your position on the map"
              data-testid="locate-btn"
              onClick={handleGeolocate}
            >
              ◎ My location
            </button>
          )}
          <div className="manual-loc">
            <button
              type="button"
              className="btn"
              data-testid="manual-loc-btn"
              aria-expanded={manualOpen}
              aria-label="Set location manually"
              title="Set your location by coordinates"
              onClick={() => setManualOpen((v) => !v)}
            >
              📍
            </button>
            {manualOpen && (
              <div className="manual-pop panel" data-testid="manual-loc-pop">
                <p className="muted small">
                  Type your coordinates — the browser GPS is often blocked on non-https sites.
                </p>
                <label className="row">
                  <span>Lat</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="search-input"
                    data-testid="manual-lat"
                    placeholder="-6.2349"
                    value={manualLat}
                    onChange={(e) => setManualLat(e.target.value)}
                  />
                </label>
                <label className="row">
                  <span>Lng</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="search-input"
                    data-testid="manual-lng"
                    placeholder="106.9896"
                    value={manualLng}
                    onChange={(e) => setManualLng(e.target.value)}
                  />
                </label>
                {manualError && (
                  <p className="error small" role="alert" data-testid="manual-error">
                    {manualError}
                  </p>
                )}
                <button type="button" className="btn primary block" data-testid="manual-apply" onClick={handleManualLocation}>
                  Use this location
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="topbar-actions">
          {/* One-tap capture: one icon button. The paste box stays hidden
              until the icon is tapped (navbar stays slim). */}
          <button
            type="button"
            className={`btn icon ${quickOpen ? 'active' : ''}`}
            id="paste-capture-btn"
            data-testid="paste-capture"
            title="Quick capture a pasted video link"
            aria-label="Quick capture a pasted video link"
            aria-expanded={quickOpen}
            onClick={() => {
              setQuickOpen((v) => !v);
              if (!quickOpen) window.setTimeout(() => quickRef.current?.focus(), 0);
            }}
          >
            ⚡
          </button>
          {quickOpen && (
            <input
              ref={quickRef}
              type="text"
              id="paste-link"
              data-testid="paste-link"
              className="search-input"
              placeholder="Paste TikTok / YouTube / Reels link"
              aria-label="Paste a video link to capture"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePasteLink((e.target as HTMLInputElement).value);
              }}
            />
          )}
          <button
            type="button"
            className="btn icon"
            title="Capture from clipboard"
            aria-label="Capture from clipboard"
            onClick={handleClipboardCapture}
          >
            📋
          </button>
        </div>
      </header>

      {storageError && (
        <div className="banner error" role="alert" data-testid="storage-error">
          {storageError}
        </div>
      )}
      {!online && (
        <div className="banner warn" role="status" data-testid="offline-banner">
          📴 You are offline. Saved spots and notes still work; map tiles and food
          search need a connection.
        </div>
      )}
      {geoError && (
        <div className="banner warn" role="alert" data-testid="geo-error">
          {geoError}
        </div>
      )}

      {storeLoading ? (
        <div className="panel loading-panel" data-testid="loading">
          <span className="loading-dot" aria-hidden="true" /> Loading your spots…
        </div>
      ) : (
        <main className="layout" id="main" tabIndex={-1}>
          <aside className="sidebar" data-testid="sidebar">
            <div className="sidehead">
              <div className="eyebrow">Local food discovery</div>
              <h1>Find your next favorite spot.</h1>
              <p className="sub" data-testid="location-label">
                {locationLabel}
              </p>
              <div className="tabs" role="tablist" aria-label="Sidebar sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'discover'}
                  className={`tab ${tab === 'discover' ? 'active' : ''}`}
                  data-testid="tab-discover"
                  onClick={() => setTab('discover')}
                >
                  Discover
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'saved'}
                  className={`tab ${tab === 'saved' ? 'active' : ''}`}
                  data-testid="tab-saved"
                  onClick={() => setTab('saved')}
                >
                  Saved {spots.length > 0 ? `· ${spots.length}` : ''}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'youtube'}
                  className={`tab ${tab === 'youtube' ? 'active' : ''}`}
                  data-testid="tab-youtube"
                  onClick={() => setTab('youtube')}
                >
                  YouTube notes
                </button>
              </div>
            </div>

            <div className="sidebody">
              {tab === 'discover' && (
                <DiscoverPanel
                  entries={discoverEntriesView}
                  loading={discoverLoading}
                  error={discoverError}
                  hasResults={hasDiscovered}
                  filter={discoverFilter}
                  sort={discoverSort}
                  selectedKey={selection?.kind === 'place' ? selection.entry.key : null}
                  onFilter={setDiscoverFilter}
                  onSort={setDiscoverSort}
                  onSelect={selectEntry}
                  onSave={(entry) => void saveEntry(entry)}
                  onStartExplore={handleFindNearMe}
                />
              )}
              {tab === 'saved' && (
                <div className="saved-panel">
                  {addMode === 'form' ? (
                    <SpotForm
                      initial={editing ?? pendingDraft ?? undefined}
                      onCancel={() => {
                        setAddMode('none');
                        setEditing(null);
                        setPendingDraft(null);
                      }}
                      onSave={handleSave}
                      onDelete={
                        editing
                          ? async () => {
                              await handleDelete(editing.id);
                              setAddMode('none');
                            }
                          : undefined
                      }
                    />
                  ) : null}
                  <div className="filters saved-filters">
                    <select
                      id="status-filter"
                      data-testid="status-filter"
                      aria-label="Filter by status"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value as StatusFilter)}
                    >
                      <option value="all">All</option>
                      <option value="wishlist">Wishlist</option>
                      <option value="tried">Tried</option>
                    </select>
                    <select
                      aria-label="Sort spots"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                    >
                      <option value="newest">Newest</option>
                      <option value="name">Name A–Z</option>
                      {userLocation && <option value="distance">Nearest</option>}
                    </select>
                    <button type="button" className="btn" id="add-spot-btn" data-testid="add-spot-btn" onClick={handleOpenAddSpot}>
                      + Add spot
                    </button>
                  </div>
                  <SpotList
                    spots={visible}
                    selectedId={selectedId}
                    onSelect={selectSpot}
                    onEdit={(spot) => {
                      setEditing(spot);
                      setPendingDraft(null);
                      setAddMode('form');
                    }}
                    onDelete={(id) => void handleDelete(id)}
                    onToggleStatus={(id) => void handleToggleStatus(id)}
                    onToggleFavorite={(id) => void handleToggleFavorite(id)}
                    onShare={(spot) => void handleShareSpot(spot)}
                    distanceFor={distanceFor}
                    nearbyIds={nearby}
                    onOpenMaps={(spot) => {
                      if (hasPin(spot)) window.open(mapsDirectionsUrl(spot.lat!, spot.lng!), '_blank', 'noopener');
                    }}
                    emptyHint="No spots yet — capture a link above or save a place from Discover."
                  />
                </div>
              )}
              {tab === 'youtube' && (
                <YouTubePanel
                  videos={videos}
                  onAdd={(input) => void handleAddVideo(input)}
                  onDelete={(id) => void handleDeleteVideo(id)}
                />
              )}
            </div>
          </aside>
          <section className="maparea" data-testid="maparea">
            {/* Map controls live OUTSIDE the map canvas, in a toolbar strip
                above it, so they never float over / cover the map. */}
            <div className="maptop">
              <span className="maplabel" data-testid="map-status">
                {discoverLoading ? '⌖ Finding food nearby…' : '⌖ SpotHunter · OpenStreetMap'}
              </span>
              <div className="mapactions">
                <button type="button" className="btn" data-testid="drop-pin-btn" aria-pressed={addMode === 'map-pick'} onClick={() => setAddMode((m) => (m === 'map-pick' ? 'none' : 'map-pick'))}>
                  {addMode === 'map-pick' ? '📍 Click the map…' : '📍 Drop a pin'}
                </button>
                <button type="button" className="btn" data-testid="refresh-nearby" onClick={handleRefreshNearby}>
                  ↻ Refresh nearby
                </button>
                <button type="button" className="btn" data-testid="add-spot-map" onClick={handleOpenAddSpot}>
                  ＋ Add spot
                </button>
              </div>
            </div>

            <div className="mapcanvas">
              <SpotMap
                ref={mapRef}
                spots={spots}
                selectedId={selectedId}
                onSelect={selectSpot}
                addMode={addMode === 'map-pick'}
                onMapPick={handleMapPick}
                focus={selected}
                discoverPins={discoverPins}
                onDiscoverPin={handleDiscoverPin}
                onMapSelect={handleMapSelect}
                userPosition={userLocation}
              />
            </div>

            <div className="mapbottom">
              <span className="hint">Map data © OpenStreetMap contributors</span>
            </div>

            {detail && (
              <DetailCard
                detail={detail}
                userLocation={userLocation}
                onSave={handleSaveDetail}
                onClose={() => {
                  setSelection(null);
                  if (selection?.kind === 'spot') setSelectedId(null);
                }}
              />
            )}

            {/* Toast lives inside the map area, above the floating bottom
                controls, so it never covers the Drop-a-pin / hint buttons. */}
            <div className={`toast ${toast ? 'show' : ''}`} role="status" data-testid="toast">
              {toast}
            </div>
          </section>
        </main>
      )}

      <footer className="footer">
        Made for curious eaters. Your saved places and notes stay in this browser. ·{' '}
        <Link to="/">Home</Link> · <Link to="/about">About</Link>
      </footer>
    </div>
  );
}