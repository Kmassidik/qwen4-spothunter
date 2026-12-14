import { AnimatePresence, motion } from 'motion/react';
import type { Spot } from '../core/types';

import { hasPin } from '../core/spots';

interface Props {
  spots: Spot[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onEdit: (spot: Spot) => void;
  onDelete: (id: string) => void;
  onToggleStatus: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onShare: (spot: Spot) => void;
  distanceFor: (spot: Spot) => string | null;
  /** Spot ids within ~2km of the user (highlighted as "nearby"). */
  nearbyIds?: Set<string>;
  /** One-tap open-in-maps for pinned spots. */
  onOpenMaps?: (spot: Spot) => void;
  emptyHint: string;
}

/** Spring config for card entrance/exit (motion reference: stiffness/damping). */
const cardSpring = { type: 'spring' as const, stiffness: 420, damping: 30, mass: 0.9 };

export default function SpotList({
  spots,
  selectedId,
  onSelect,
  onEdit,
  onDelete,
  onToggleStatus,
  onToggleFavorite,
  onShare,
  distanceFor,
  nearbyIds,
  onOpenMaps,
  emptyHint
}: Props) {
  return (
    <div data-testid="spot-list">
      {spots.length === 0 ? (
        <motion.p
          className="empty"
          data-testid="empty-hint"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={cardSpring}
        >
          {emptyHint}
        </motion.p>
      ) : (
        <ul className="spot-list">
          <AnimatePresence mode="popLayout">
            {spots.map((spot, i) => (
              <motion.li
                key={spot.id}
                layout
                className={[
                  'spot-item',
                  spot.id === selectedId ? 'selected' : '',
                  nearbyIds?.has(spot.id) ? 'nearby' : ''
                ].filter(Boolean).join(' ')}
                data-testid="spot-item"
                data-status={spot.status}
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.16 } }}
                transition={{ ...cardSpring, delay: Math.min(i, 6) * 0.045 }}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.985 }}
              >
                <button type="button" className="spot-main" onClick={() => onSelect(spot.id === selectedId ? null : spot.id)}>
                  <span className="spot-name" data-testid={`spot-name-${spot.id}`}>{spot.name}</span>
                  <span className={`badge ${spot.status}`}>{spot.status === 'tried' ? 'tried' : 'wishlist'}</span>
                  {spot.favorite && (
                    <span className="badge favorite" data-testid={`fav-${spot.id}`}>★ favorite</span>
                  )}
                  {nearbyIds?.has(spot.id) && (
                    <motion.span
                      className="badge nearby-badge"
                      data-testid={`nearby-${spot.id}`}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                    >
                      nearby
                    </motion.span>
                  )}
                  {spot.triedOn && <span className="muted small"> · {spot.triedOn}</span>}
                  {spot.dish && <span className="muted small"> · {spot.dish}</span>}
                  {spot.address && <span className="muted small block">{spot.address}</span>}
                  {distanceFor(spot) && <span className="muted small block">{distanceFor(spot)} away by km</span>}
                  {!hasPin(spot) && (
                    <span className="muted small block" data-testid={`nopin-${spot.id}`}>no pin yet — tap map to place it</span>
                  )}
                </button>
                <div className="spot-actions">
                  <button
                    type="button"
                    className={spot.favorite ? 'fav active' : 'fav'}
                    onClick={() => onToggleFavorite(spot.id)}
                    data-testid={`fav-toggle-${spot.id}`}
                    aria-pressed={spot.favorite ?? false}
                    title={spot.favorite ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    {spot.favorite ? '★ Favorited' : '☆ Favorite'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onShare(spot)}
                    data-testid={`share-${spot.id}`}
                    title="Share this place with its video link"
                  >
                    Share
                  </button>
                  {hasPin(spot) && onOpenMaps && (
                    <button
                      type="button"
                      className="maps-btn"
                      onClick={() => onOpenMaps(spot)}
                      data-testid={`maps-${spot.id}`}
                      title="Open this place in Google Maps"
                    >
                      ↗ Open in Google Maps
                    </button>
                  )}
                  <button type="button" onClick={() => onToggleStatus(spot.id)} data-testid={`toggle-${spot.id}`}>
                    {spot.status === 'tried' ? 'Move to wishlist' : 'Mark tried'}
                  </button>
                  <button type="button" onClick={() => onEdit(spot)}>Edit</button>
                  <button type="button" className="danger" onClick={() => onDelete(spot.id)}>Delete</button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}