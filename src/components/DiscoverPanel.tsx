import { useState } from 'react';
import type { NearbyPlace } from '../core/nearby';

/** Results per page in the discover list. */
export const PAGE_SIZE = 10;

export interface PlaceEntry {
  key: string;
  placeId: string;
  name: string;
  kind: string;
  cuisine?: string;
  address?: string;
  lat: number;
  lng: number;
  /** Distance from the search origin in meters; null for user-added spots. */
  distanceM: number | null;
  /** Already saved as a spot (deduped by placeId). */
  saved: boolean;
  /** Photo URL (gmaps-style thumbnail), when OSM has one. */
  image?: string;
  /** Opening hours, when mapped. */
  openingHours?: string;
  /** Phone, when mapped. */
  phone?: string;
  /** Website, when mapped. */
  website?: string;
}

export type DiscoverFilter = 'all' | 'restaurant' | 'cafe' | 'fast_food' | 'bar';

export type DiscoverSort = 'distance' | 'name';

export const FILTER_CHIPS: Array<{ value: DiscoverFilter; label: string }> = [
  { value: 'all', label: 'All food' },
  { value: 'restaurant', label: 'Restaurants' },
  { value: 'cafe', label: 'Cafes' },
  { value: 'fast_food', label: 'Quick bites' },
  { value: 'bar', label: 'Bars' }
];

export function kindLabel(kind: string): string {
  return kind.replace(/_/g, ' ');
}

export function formatKm(distanceM: number | null): string {
  if (distanceM === null) return 'added by you';
  if (distanceM < 1000) return `${Math.round(distanceM)} m away by km`;
  return `${(distanceM / 1000).toFixed(1)} km away by km`;
}

export function matchesFilter(entry: PlaceEntry, filter: DiscoverFilter): boolean {
  if (filter === 'all') return true;
  return entry.kind === filter;
}

export function sortEntries(entries: PlaceEntry[], sort: DiscoverSort): PlaceEntry[] {
  const copy = [...entries];
  if (sort === 'name') {
    return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  return copy.sort((a, b) => (a.distanceM ?? 99_999_999) - (b.distanceM ?? 99_999_999));
}

export function toPlaceEntry(place: NearbyPlace, savedPlaceIds: Set<string>): PlaceEntry {
  return {
    key: place.id,
    placeId: place.id,
    name: place.name,
    kind: place.kind,
    cuisine: place.cuisine,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    distanceM: place.distanceM,
    saved: savedPlaceIds.has(place.id),
    image: place.image,
    openingHours: place.openingHours,
    phone: place.phone,
    website: place.website
  };
}

interface Props {
  entries: PlaceEntry[];
  loading: boolean;
  error: string | null;
  hasResults: boolean;
  filter: DiscoverFilter;
  sort: DiscoverSort;
  selectedKey: string | null;
  onFilter: (filter: DiscoverFilter) => void;
  onSort: (sort: DiscoverSort) => void;
  onSelect: (entry: PlaceEntry) => void;
  onSave: (entry: PlaceEntry) => void;
  onStartExplore: () => void;
}

/**
 * Discover tab: Nominatim food results with category chips, sort, and
 * per-place Save (the prototype's #discoverPanel).
 */
export default function DiscoverPanel({
  entries,
  loading,
  error,
  hasResults,
  filter,
  sort,
  selectedKey,
  onFilter,
  onSort,
  onSelect,
  onSave,
  onStartExplore
}: Props) {
  const [page, setPage] = useState(1);

  const visible = sortEntries(
    entries.filter((e) => matchesFilter(e, filter)),
    sort
  );

  // Page is clamped at render time (never via effect): if the result set
  // shrinks below the current page, snap to the last valid page.
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="discover-panel" data-testid="discover-panel">
      <div className="filters" role="group" aria-label="Food categories">
        {FILTER_CHIPS.map((chip) => (
          <button
            key={chip.value}
            type="button"
            className={`chip ${filter === chip.value ? 'active' : ''}`}
            data-testid={`filter-${chip.value}`}
            aria-pressed={filter === chip.value}
            onClick={() => onFilter(chip.value)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="sortrow">
        <span data-testid="result-count">
          {loading
            ? 'Finding food nearby…'
            : hasResults
              ? `${visible.length} place${visible.length === 1 ? '' : 's'} found`
              : 'Ready to explore'}
        </span>
        <select
          value={sort}
          aria-label="Sort results"
          data-testid="sort-select"
          onChange={(e) => onSort(e.target.value as DiscoverSort)}
        >
          <option value="distance">Nearest first</option>
          <option value="name">Name A–Z</option>
        </select>
      </div>

      <div className="results" data-testid="discover-results" data-page={safePage}>
        {loading && (
          <p className="empty muted" data-testid="discover-loading">
            Searching food places around you… this takes a few seconds.
          </p>
        )}
        {!loading && error && (
          <p className="empty error" data-testid="discover-error">
            {error}
          </p>
        )}
        {!loading && !error && !hasResults && (
          <div className="empty" data-testid="discover-empty">
            <div className="empty-emoji" aria-hidden="true">🍜</div>
            <b>Your food map starts here.</b>
            <p>Use your location or search a place to discover nearby food.</p>
            <button type="button" className="btn primary" data-testid="start-explore" onClick={onStartExplore}>
              Find food near me
            </button>
          </div>
        )}
        {!loading && !error && hasResults && visible.length === 0 && (
          <p className="empty" data-testid="discover-none">
            No places in this filter. Try another category or search area.
          </p>
        )}
        {pageItems.map((entry) => (
          <article
            key={entry.key}
            className={`place ${selectedKey === entry.key ? 'selected' : ''}`}
            data-testid={`place-${entry.placeId}`}
            onClick={() => onSelect(entry)}
          >
            {entry.image && (
              <img
                className="thumb"
                src={entry.image}
                alt={entry.name}
                loading="lazy"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            )}
            <div>
              <h3>{entry.name}</h3>
              <div className="meta">
                {kindLabel(entry.kind)} · {formatKm(entry.distanceM)}
              </div>
              <div className="meta">{entry.address || 'Address not available'}</div>
              <div className="tags">
                <span className="tag">Nearby find</span>
                {entry.cuisine && <span className="tag">{entry.cuisine}</span>}
                {entry.openingHours && <span className="tag">{entry.openingHours}</span>}
              </div>
            </div>
            <button
              type="button"
              className={`save ${entry.saved ? 'saved' : ''}`}
              data-testid={`save-${entry.placeId}`}
              aria-pressed={entry.saved}
              onClick={(e) => {
                e.stopPropagation();
                if (!entry.saved) onSave(entry);
              }}
            >
              {entry.saved ? '✓ Saved' : '+ Save'}
            </button>
          </article>
        ))}
        {pageCount > 1 && (
          <div className="pager" data-testid="discover-pager">
            <button
              type="button"
              className="btn"
              data-testid="page-prev"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              ← Prev
            </button>
            <span className="tiny">
              Page {safePage} / {pageCount}
            </span>
            <button
              type="button"
              className="btn"
              data-testid="page-next"
              disabled={safePage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}