import type { Spot } from '../core/types';
import { formatDistance, distanceKm, mapsDirectionsUrl } from '../core/geo';
import { hasPin } from '../core/spots';
import type { PlaceEntry } from './DiscoverPanel';

/** Unified selection: a saved spot or a discover result. */
export type Selection =
  | { kind: 'spot'; spot: Spot }
  | { kind: 'place'; entry: PlaceEntry };

export interface DetailInfo {
  name: string;
  meta: string;
  address: string;
  lat: number;
  lng: number;
  saved: boolean;
  hasPin: boolean;
  sourceUrl?: string;
  /** Photo (gmaps-style thumbnail), when known. */
  image?: string;
  /** Opening hours, when mapped. */
  openingHours?: string;
  /** Phone, when mapped. */
  phone?: string;
  /** Website, when mapped. */
  website?: string;
}

export function detailFromSpot(spot: Spot): DetailInfo {
  return {
    name: spot.name,
    meta: spot.sourceUrl ? 'saved from a link' : 'your spot',
    address: spot.address || 'Address not added',
    lat: spot.lat ?? 0,
    lng: spot.lng ?? 0,
    saved: true,
    hasPin: hasPin(spot),
    sourceUrl: spot.sourceUrl
  };
}

export function detailFromEntry(entry: PlaceEntry): DetailInfo {
  return {
    name: entry.name,
    meta: entry.kind.replace(/_/g, ' '),
    address: entry.address || 'Address not available',
    lat: entry.lat,
    lng: entry.lng,
    saved: entry.saved,
    hasPin: true,
    image: entry.image,
    openingHours: entry.openingHours,
    phone: entry.phone,
    website: entry.website
  };
}

interface Props {
  detail: DetailInfo;
  userLocation: { lat: number; lng: number } | null;
  onSave: () => void;
  onClose: () => void;
}

/**
 * Detail card floating over the map (prototype's #detailCard): name, meta,
 * address, Save toggle, and one-tap directions.
 */
export default function DetailCard({ detail, userLocation, onSave, onClose }: Props) {
  const distance =
    userLocation && hasPin({ lat: detail.lat, lng: detail.lng } as Spot)
      ? ` · ${formatDistance(distanceKm(userLocation.lat, userLocation.lng, detail.lat, detail.lng))}`
      : '';

  return (
    <div className="detail show" data-testid="detail-card">
      <div className="detailtop">
        <div>
          <h2 data-testid="detail-name">{detail.name}</h2>
          <p data-testid="detail-meta">
            {detail.meta}
            {distance}
          </p>
        </div>
        <button type="button" className="btn icon" aria-label="Close details" data-testid="detail-close" onClick={onClose}>
          ×
        </button>
      </div>
      <p data-testid="detail-address">{detail.address}</p>
      {detail.image && (
        <img
          className="detail-img"
          src={detail.image}
          alt={detail.name}
          loading="lazy"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      )}
      {detail.openingHours && (
        <p className="muted small" data-testid="detail-hours">
          🕒 {detail.openingHours}
        </p>
      )}
      {(detail.phone || detail.website) && (
        <p className="muted small">
          {detail.phone && <span data-testid="detail-phone">☎ {detail.phone}</span>}
          {detail.phone && detail.website && ' · '}
          {detail.website && (
            <a href={detail.website} target="_blank" rel="noreferrer" data-testid="detail-website">
              Website ↗
            </a>
          )}
        </p>
      )}
      {detail.sourceUrl && (
        <p>
          <a href={detail.sourceUrl} target="_blank" rel="noreferrer">
            Source video ↗
          </a>
        </p>
      )}
      <div className="actions">
        {!detail.saved && (
          <button type="button" className="btn primary" data-testid="detail-save" onClick={onSave}>
            ☆ Save place
          </button>
        )}
        {detail.saved && (
          <button type="button" className="btn" data-testid="detail-saved" aria-pressed="true">
            ✓ Saved
          </button>
        )}
        {hasPin({ lat: detail.lat, lng: detail.lng } as Spot) && (
          <button
            type="button"
            className="btn primary"
            data-testid="detail-directions"
            title="Open this place in Google Maps"
            onClick={() => window.open(mapsDirectionsUrl(detail.lat, detail.lng), '_blank', 'noopener')}
          >
            ↗ Open in Google Maps
          </button>
        )}
      </div>
    </div>
  );
}