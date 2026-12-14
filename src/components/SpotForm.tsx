import { useState } from 'react';
import type { SpotInput } from '../core/types';

interface Props {
  initial?: Partial<SpotInput>;
  onSave: (draft: SpotInput) => void;
  onCancel: () => void;
  /** Edit mode: shown alongside Save/Cancel to delete the spot. */
  onDelete?: () => void;
}

export default function SpotForm({ initial, onSave, onCancel, onDelete }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [dish, setDish] = useState(initial?.dish ?? '');
  const [lat, setLat] = useState(initial?.lat !== undefined ? String(initial.lat) : '');
  const [lng, setLng] = useState(initial?.lng !== undefined ? String(initial.lng) : '');
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Name is required.');
      return;
    }
    const latN = lat.trim() === '' ? undefined : Number(lat);
    const lngN = lng.trim() === '' ? undefined : Number(lng);
    if ((lat.trim() === '') !== (lng.trim() === '')) {
      setError('Give both latitude and longitude, or neither.');
      return;
    }
    if (latN !== undefined && (!Number.isFinite(latN) || !Number.isFinite(lngN))) {
      setError('Coordinates must be numbers.');
      return;
    }
    onSave({
      id: initial?.id,
      name: name.trim(),
      address: address.trim(),
      sourceUrl: sourceUrl.trim(),
      note: note.trim(),
      dish: dish.trim(),
      lat: latN,
      lng: lngN,
      placeId: initial?.placeId,
      createdAt: initial?.createdAt,
      updatedAt: initial?.updatedAt
    });
  };

  return (
    <form className="spot-form" onSubmit={submit} data-testid="spot-form">
      <h2>{initial?.id ? 'Edit spot' : 'Add spot'}</h2>
      {error && <p className="error" role="alert">{error}</p>}

      <label>
        Name *
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ichiran Ramen"
          data-testid="spot-name"
          required
        />
      </label>

      <label>
        Address / location note
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="12-1 Ramen Alley, Tokyo"
          data-testid="spot-address"
        />
      </label>

      <label>
        Source video link
        <input
          value={sourceUrl}
          onChange={(e) => setSourceUrl(e.target.value)}
          placeholder="https://www.tiktok.com/@…/video/…"
          data-testid="spot-url"
        />
      </label>

      <label>
        Dish you came for
        <input
          value={dish}
          onChange={(e) => setDish(e.target.value)}
          placeholder="the 30-cheese ramen"
          data-testid="spot-dish"
        />
      </label>

      <label>
        Note
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Queue opens at 18:00, cash only…"
          data-testid="spot-note"
        />
      </label>

      <div className="row coords">
        <label>
          Lat
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="35.6812"
            inputMode="decimal"
            data-testid="spot-lat"
          />
        </label>
        <label>
          Lng
          <input
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="139.7671"
            inputMode="decimal"
            data-testid="spot-lng"
          />
        </label>
      </div>
      <p className="muted small">
        No pin yet? Use “Drop a pin” on the map view, then fill the rest here.
      </p>

      <div className="row">
        <button type="submit" data-testid="spot-save">Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
        {onDelete && (
          <button type="button" className="danger" data-testid="spot-delete" onClick={onDelete}>
            Delete spot
          </button>
        )}
      </div>
    </form>
  );
}