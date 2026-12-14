import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeo } from './lib/seo';
import type { Spot, SpotInput } from './core/types';
import { openStore, type SpotStore } from './core/storage';
import { filterByStatus, hasPin, nearbySpots, sortSpots, type SortMode, type StatusFilter } from './core/spots';
import { distanceKm, formatDistance, mapsDirectionsUrl } from './core/geo';
import { parseSpotsDocument } from './core/validation';
import { serializeExport } from './core/export';
import { extractUrl, parseShareTarget, quickDraftFrom } from './core/share';
import SpotForm from './components/SpotForm';
import SpotList from './components/SpotList';
import SpotMap from './components/SpotMap';

type View = 'list' | 'map';
type AddMode = 'none' | 'form' | 'map-pick';

interface UserLocation {
  lat: number;
  lng: number;
}

interface AppProps {
  /** IndexedDB name override (tests inject a fresh name per run). */
  dbName?: string;
}

type Theme = 'light' | 'dark';

function resolveTheme(): Theme {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem('spothunter-theme');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // storage unavailable
  }
  return resolveTheme();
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
  const [spots, setSpots] = useState<Spot[]>([]);
  const [view, setView] = useState<View>('list');
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addMode, setAddMode] = useState<AddMode>('none');
  const [editing, setEditing] = useState<Spot | null>(null);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<SpotInput | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const importRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const quickRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    try {
      localStorage.setItem('spothunter-theme', theme);
    } catch {
      // storage unavailable
    }
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3000);
  }, []);

  const refresh = useCallback(async () => {
    if (!store) return;
    setSpots(await store.getAll());
  }, [store]);

  // One-tap quick capture: share-target URL or pasted text becomes a saved
  // spot immediately (name derived from the share title, URL as provenance).
  // The form is for *details*, never required.
  const quickCapture = useCallback(
    async (text: string | null, url: string | null) => {
      if (!store) {
        showToast('Storage not ready yet — try again in a second.');
        return;
      }
      const draft = quickDraftFrom(text, url);
      if (!draft) {
        showToast('No link found. Paste a TikTok / YouTube / Reels link.');
        return;
      }
      try {
        const saved = await store.upsert({ name: draft.name, sourceUrl: draft.sourceUrl });
        await refresh();
        setSelectedId(saved.id);
        showToast(`Saved “${saved.name}” — add a pin from the map when you're ready.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not save spot.');
      }
    },
    [store, refresh, showToast]
  );

  // Boot-time share target: capture immediately, no form.
  const bootCaptureDone = useRef(false);
  useEffect(() => {
    if (bootCaptureDone.current || !store || !initialShare.url) return;
    bootCaptureDone.current = true;
    void quickCapture(initialShare.name, initialShare.url);
  }, [store, initialShare, quickCapture]);

  // Boot: open IndexedDB, load spots, handle share-target params.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await openStore(resolvedDbName);
        if (cancelled) return;
        setStore(s);
        setSpots(await s.getAll());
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
      if (selectedId === id) setSelectedId(null);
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
      setView('list');
    },
    [selectedId, spots, store, refresh, showToast]
  );

  const handleGeolocate = useCallback(() => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSortMode('distance');
        showToast('Sorted by distance from you.');
      },
      (err) => setGeoError(err.message || 'Could not get your location.')
    );
  }, [showToast]);

  const handleExport = useCallback(() => {
    const json = serializeExport(spots);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spothunter-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [spots]);

  const handleImportFile = useCallback(
    async (file: File) => {
      if (!store) return;
      try {
        const text = await file.text();
        const doc = parseSpotsDocument(JSON.parse(text));
        if (!doc) throw new Error('Malformed spot records in file.');
        await store.replaceAll(doc);
        await refresh();
        showToast(`Imported ${doc.length} spot${doc.length === 1 ? '' : 's'}.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Import failed.');
      }
    },
    [store, refresh, showToast]
  );

  const handlePasteLink = useCallback((text: string) => {
    const url = extractUrl(text);
    if (!url) {
      showToast('No link found in that text.');
      return;
    }
    void quickCapture(text, url);
  }, [quickCapture, showToast]);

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

  const visible = useMemo(() => {
    const filtered = filterByStatus(spots, filter);
    return sortSpots(filtered, sortMode, userLocation ?? undefined);
  }, [spots, filter, sortMode, userLocation]);

  const pinned = useMemo(() => spots.filter(hasPin), [spots]);
  const selected = useMemo(() => spots.find((s) => s.id === selectedId) ?? null, [spots, selectedId]);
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

  const handleOpenMaps = useCallback((spot: Spot) => {
    if (!hasPin(spot)) return;
    window.open(mapsDirectionsUrl(spot.lat!, spot.lng!), '_blank', 'noopener');
  }, []);

  useSeo({
    title: 'SpotHunter — your viral food spots, one tap away',
    description:
      'Your personal map of viral food spots. One-tap capture from TikTok, Reels, and YouTube links. Local-first: no account, no telemetry.',
    path: '/app'
  });

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="topbar-logo" aria-label="SpotHunter home">
          <span aria-hidden="true">◉</span> SpotHunter
        </Link>
        <div className="row">
          <button
            type="button"
            className="theme-toggle"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? '☀' : '🌙'}
          </button>
          <nav className="viewswitch" aria-label="View">
          <button
            type="button"
            className={view === 'list' ? 'active' : ''}
            onClick={() => setView('list')}
          >
            List
          </button>
          <button
            type="button"
            className={view === 'map' ? 'active' : ''}
            onClick={() => setView('map')}
          >
            Map
          </button>
          </nav>
        </div>
      </header>

      {storageError && (
        <div className="banner error" role="alert">
          {storageError}
        </div>
      )}
      {geoError && (
        <div className="banner warn" role="alert">
          {geoError}
        </div>
      )}

      {storeLoading ? (
        <main className="content">
          <section className="panel loading-panel" aria-label="Loading" data-testid="loading">
            <span className="loading-dot" aria-hidden="true" />
            <p className="muted">Opening your local spot library…</p>
          </section>
        </main>
      ) : (
      <main className="content">
        {view === 'list' ? (
          <section className="panel" aria-label="Spots">
            <div className="toolbar">
              <button type="button" id="add-spot-btn" onClick={() => { setEditing(null); setAddMode('form'); }}>
                + Add spot
              </button>
              <button type="button" onClick={handleGeolocate} id="near-me-btn">
                Near me
              </button>
              <button type="button" onClick={handleExport} id="export-btn">
                Export JSON
              </button>
              <button type="button" onClick={() => importRef.current?.click()} id="import-btn">
                Import JSON
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                hidden
                data-testid="import-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="quick-capture" data-testid="quick-capture">
              <button
                type="button"
                id="paste-capture-btn"
                className="primary big"
                onClick={() => void handleClipboardCapture()}
                data-testid="paste-capture"
              >
                ⚡ Capture from clipboard
              </button>
              <p className="muted small">
                Copy a TikTok / YouTube / Reels link, tap once — the spot is saved.
                No forms, no typing.
              </p>
              <input
                ref={quickRef}
                id="paste-link"
                type="text"
                placeholder="…or paste a link here and hit Enter"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const el = e.target as HTMLInputElement;
                    handlePasteLink(el.value);
                    el.value = '';
                  }
                }}
                data-testid="paste-link"
              />
            </div>

            <div className="filters">
              <label>
                Status:{' '}
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as StatusFilter)}
                  data-testid="status-filter"
                >
                  <option value="all">All</option>
                  <option value="wishlist">Wishlist</option>
                  <option value="tried">Tried</option>
                </select>
              </label>
              <label>
                Sort:{' '}
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  data-testid="sort-mode"
                >
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                  <option value="distance">Distance</option>
                </select>
              </label>
            </div>

            {addMode === 'form' && (
              <SpotForm
                key={editing?.id ?? 'new'}
                initial={editing ?? pendingDraft ?? undefined}
                onSave={handleSave}
                onCancel={() => {
                  setAddMode('none');
                  setEditing(null);
                  setPendingDraft(null);
                }}
              />
            )}

            <SpotList
              spots={visible}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onEdit={(spot) => { setEditing(spot); setPendingDraft(null); setAddMode('form'); }}
              onDelete={handleDelete}
              onToggleStatus={handleToggleStatus}
              distanceFor={distanceFor}
              nearbyIds={nearby}
              onOpenMaps={handleOpenMaps}
              emptyHint={spots.length === 0 ? 'No spots yet. Capture a video link above — one tap, no forms.' : 'No spots match this filter.'}
            />
          </section>
        ) : (
          <section className="panel map-panel" aria-label="Map">
            <div className="toolbar">
              <button
                type="button"
                id="add-mode-btn"
                className={addMode === 'map-pick' ? 'active' : ''}
                onClick={() => setAddMode(addMode === 'map-pick' ? 'none' : 'map-pick')}
              >
                {addMode === 'map-pick' ? 'Cancel pin drop' : 'Drop a pin'}
              </button>
              {selected && !hasPin(selected) && addMode !== 'map-pick' && (
                <button
                  type="button"
                  id="place-pin-btn"
                  onClick={() => setAddMode('map-pick')}
                >
                  📍 Place pin for “{selected.name}”
                </button>
              )}
              {selected && hasPin(selected) && (
                <button type="button" onClick={() => handleOpenMaps(selected)}>
                  Maps
                </button>
              )}
              {selected && (
                <button type="button" onClick={() => { setEditing(selected); setSelectedId(null); setView('list'); }}>
                  Edit “{selected.name}”
                </button>
              )}
            </div>
            <SpotMap
              spots={pinned}
              selectedId={selectedId}
              onSelect={setSelectedId}
              addMode={addMode === 'map-pick'}
              onMapPick={handleMapPick}
              focus={selected}
            />
            {selected && (
              <div className="popup-card" data-testid="marker-popup">
                <h3>{selected.name}</h3>
                {selected.address && <p className="muted">{selected.address}</p>}
                {selected.dish && <p>Dish: {selected.dish}</p>}
                {selected.note && <p>{selected.note}</p>}
                {selected.sourceUrl && (
                  <p>
                    <a href={selected.sourceUrl} target="_blank" rel="noreferrer">
                      Source video
                    </a>
                  </p>
                )}
                <p className="muted">
                  {selected.status === 'tried'
                    ? `Tried${selected.triedOn ? ` on ${selected.triedOn}` : ''}`
                    : 'Wishlist'}
                </p>
                {!hasPin(selected) && (
                  <p className="muted small" data-testid="popup-nopin">
                    No pin yet — tap “Place pin” then tap the map.
                  </p>
                )}
                <div className="row">
                  {hasPin(selected) && (
                    <button type="button" onClick={() => handleOpenMaps(selected)}>
                      Maps
                    </button>
                  )}
                  <button type="button" onClick={() => void handleToggleStatus(selected.id)}>
                    Mark {selected.status === 'tried' ? 'wishlist' : 'tried'}
                  </button>
                  <button type="button" onClick={() => setSelectedId(null)}>Close</button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
      )}

      {toast && (
        <div className="toast" role="status" data-testid="toast">
          {toast}
        </div>
      )}

      <footer className="footer">
        Local-first: your spots live in this browser only. Map tiles need network.
        <span className="footer-links">
          {' '}<Link to="/">Home</Link> · <Link to="/about">About</Link>
        </span>
      </footer>
    </div>
  );
}