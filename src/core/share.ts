/**
 * Share-sheet / paste-link bridge.
 *
 * When a user shares a video URL (TikTok/YouTube/Reels/anything) into the app
 * — via the Web Share Target API (?url=...&title=...) or by pasting text into
 * the "add from link" box — we extract the URL and pre-fill a spot draft.
 *
 * No scraping, no extraction of place names: the URL is stored verbatim as
 * provenance and the user confirms the place manually (SPEC §3).
 */

/** Matches http(s) URLs; stops at whitespace or common trailing punctuation. */
const URL_RE = /https?:\/\/[^\s<>"'()]+[^\s<>"'(),.!?]/i;

/**
 * Extract the first plausible http(s) URL from arbitrary pasted/shared text.
 * Returns the URL, or null when none is found.
 */
export function extractUrl(text: string): string | null {
  const m = URL_RE.exec(text);
  return m ? m[0] : null;
}

/**
 * Parse incoming share-target query params (from the Web Share Target API or
 * a manually-constructed URL) into a spot draft pre-fill.
 */
export function parseShareTarget(params: URLSearchParams): { url: string | null; name: string | null } {
  const url = params.get('url');
  // The Web Share Target manifest maps the share title to `name` (Chrome/
  // Android) or `title`; `text` carries the shared body.
  const title = params.get('name') ?? params.get('title') ?? params.get('text');
  return {
    url: url && URL_RE.test(url) ? url : extractUrl(params.toString()),
    name: title && title.trim().length > 0 ? title.trim() : null
  };
}

/** Is this URL a known video platform? (UI hint only, never blocking.) */
export function isKnownVideoPlatform(url: string): boolean {
  return /(?:^|\.)?(?:tiktok\.com|youtu\.be|youtube\.com|instagram\.com|facebook\.com|fb\.watch)\//i.test(url);
}

/**
 * Extract the 11-char video id from a YouTube URL (watch, youtu.be, embed,
 * shorts). Used by the "YouTube notes" tab; null when not a YouTube video.
 */
export function parseYouTubeVideoId(url: string): string | null {
  const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(url);
  return m ? m[1] : null;
}

/**
 * Derive a default spot name from a share target or pasted text, so quick
 * capture needs zero typing. Strips platform chrome and trailing junk.
 * Falls back to the platform name, then "Saved spot".
 */
export function nameFromShareText(text: string | null | undefined, url: string | null): string {
  const t = (text ?? '').trim();
  if (t.length > 0) {
    // Common share-sheet prefixes: "Ramen spot - TikTok", "Check out ... | TikTok"
    const cleaned = t
      .replace(/\s*[-–|—]\s*(tiktok|instagram|youtube|reels|shorts|facebook)\s*$/i, '')
      .replace(/\s*\|\s*(tiktok|instagram|youtube|reels|shorts|facebook)\s*$/i, '')
      .trim();
    if (cleaned.length > 0) return cleaned.slice(0, 120);
  }
  if (url) {
    const m = /(?:^|\.)?(?:tiktok|youtube|youtu\.be|instagram|facebook|fb\.watch)(?:\.|\/)/i.exec(url);
    if (m) {
      const host = m[0].replace(/^(?:www\.)?/, '').replace(/\/$/, '').replace(/\.(?:be|watch)$/, '');
      return `${host.replace(/\./g, '')} spot`;
    }
  }
  return 'Saved spot';
}

/** One-tap capture draft from a share-target URL or pasted text. */
export interface QuickDraft {
  name: string;
  sourceUrl?: string;
  note?: string;
}

/**
 * Build a quick-capture draft: name from title (or derived), URL stored as
 * provenance. No form fields required — the spot is valid with just a name.
 *
 * `text` is share-sheet text; when it merely *contains* the URL (a pasted
 * link with surrounding words), the URL is not a title — derive the name
 * from the URL instead.
 */
export function quickDraftFrom(text: string | null | undefined, url: string | null): QuickDraft | null {
  if (!url) return null;
  const t = (text ?? '').trim();
  const titleOnly = t.length > 0 && !t.includes(url) ? t : null;
  return { name: nameFromShareText(titleOnly, url), sourceUrl: url };
}