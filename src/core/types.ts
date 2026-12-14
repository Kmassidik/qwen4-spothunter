/** Core data model for SpotHunter. Mirrors SPEC.md §5. */

export type SpotStatus = 'wishlist' | 'tried';

export interface Spot {
  id: string;
  name: string;
  /** Optional: quick-captured spots may have no address/pin yet. */
  address?: string;
  /** Optional: quick-captured spots may have no pin yet. */
  lat?: number;
  /** Optional: quick-captured spots may have no pin yet. */
  lng?: number;
  sourceUrl?: string;
  note?: string;
  dish?: string;
  status: SpotStatus;
  triedOn?: string; // ISO date (YYYY-MM-DD), set when status flips to 'tried'
  favorite?: boolean; // bookmarked by the user
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

/** Spot shape as it may arrive from external data (import, share target). */
export interface SpotInput {
  id?: string;
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  sourceUrl?: string;
  note?: string;
  dish?: string;
  status?: SpotStatus;
  triedOn?: string;
  favorite?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface NewSpotDraft {
  name: string;
  address?: string;
  lat?: number;
  lng?: number;
  sourceUrl?: string;
  note?: string;
  dish?: string;
}

/** Default map view: world-ish, Europe-centered fallback. */
export const DEFAULT_CENTER: [number, number] = [10.0, 51.5];
export const DEFAULT_ZOOM = 2;