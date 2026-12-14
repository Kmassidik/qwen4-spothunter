import type { Spot } from '../core/types';

import { hasPin } from '../core/spots';

interface Props {
  spots: Spot[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (spot: Spot) => void;
  onDelete: (id: string) => void;
  onToggleStatus: (id: string) => void;
  distanceFor: (spot: Spot) => string | null;
  /** Spot ids within ~2km of the user (highlighted as "nearby"). */
  nearbyIds?: Set<string>;
  /** One-tap open-in-maps for pinned spots. */
  onOpenMaps?: (spot: Spot) => void;
  emptyHint: string;
}

export default function SpotList({
  spots,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
  onToggleStatus,
  distanceFor,
  nearbyIds,
  onOpenMaps,
  emptyHint
}: Props) {
  return (
    <div data-testid="spot-list">
      {spots.length === 0 ? (
        <p className="empty" data-testid="empty-hint">
          {emptyHint}
        </p>
      ) : (
        <ul className="spot-list">
          {spots.map((spot) => (
            <li
              key={spot.id}
              className={[
                'spot-item',
                spot.id === selectedId ? 'selected' : '',
                nearbyIds?.has(spot.id) ? 'nearby' : ''
              ].filter(Boolean).join(' ')}
              data-testid="spot-item"
              data-status={spot.status}
            >
              <button type="button" className="spot-main" onClick={() => onSelect(spot.id === selectedId ? null : spot.id)}>
                <span className="spot-name" data-testid={`spot-name-${spot.id}`}>{spot.name}</span>
                <span className={`badge ${spot.status}`}>{spot.status === 'tried' ? 'tried' : 'wishlist'}</span>
                {nearbyIds?.has(spot.id) && (
                  <span className="badge nearby-badge" data-testid={`nearby-${spot.id}`}>nearby</span>
                )}
                {spot.triedOn && <span className="muted small"> · {spot.triedOn}</span>}
                {spot.dish && <span className="muted small"> · {spot.dish}</span>}
                {spot.address && <span className="muted small block">{spot.address}</span>}
                {distanceFor(spot) && <span className="muted small block">{distanceFor(spot)} away</span>}
                {!hasPin(spot) && (
                  <span className="muted small block" data-testid={`nopin-${spot.id}`}>no pin yet — tap map to place it</span>
                )}
              </button>
              <div className="spot-actions">
                {hasPin(spot) && onOpenMaps && (
                  <button type="button" onClick={() => onOpenMaps(spot)} data-testid={`maps-${spot.id}`}>
                    Maps
                  </button>
                )}
                <button type="button" onClick={() => onToggleStatus(spot.id)} data-testid={`toggle-${spot.id}`}>
                  {spot.status === 'tried' ? 'Move to wishlist' : 'Mark tried'}
                </button>
                <button type="button" onClick={() => onEdit(spot)}>Edit</button>
                <button type="button" className="danger" onClick={() => onDelete(spot.id)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}