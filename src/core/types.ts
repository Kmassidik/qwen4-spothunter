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
  /** OSM place id this spot was saved from (dedupes discover saves). */
  placeId?: string;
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
  placeId?: string;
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

/**
 * A saved YouTube food video with the user's own notes (prototype's
 * "YouTube notes" tab). Stored in its own IndexedDB object store.
 */
export interface VideoNote {
  id: string;
  /** The 11-char YouTube video id parsed from the URL. */
  videoId: string;
  /** Canonical watch URL. */
  url: string;
  title: string;
  notes: string;
  /** Epoch milliseconds. */
  created: number;
  /**
   * Insertion sequence (monotonic). Date.now() alone collides when two
   * notes are added in the same millisecond; this breaks the tie so
   * "newest first" ordering is deterministic.
   */
  seq?: number;
}

/** Default map view: Bekasi, Indonesia (the prototype's home area). */
export const DEFAULT_CENTER: [number, number] = [106.9896, -6.2349];
export const DEFAULT_ZOOM = 12;