import type { Spot } from './types';

export interface ExportDocument {
  app: 'spothunter';
  version: 1;
  exportedAt: string;
  spots: Spot[];
}

/** Build the export document for all spots. */
export function buildExport(spots: Spot[], now = new Date()): ExportDocument {
  return {
    app: 'spothunter',
    version: 1,
    exportedAt: now.toISOString(),
    spots
  };
}

/** Serialize for download/clipboard. */
export function serializeExport(spots: Spot[], now = new Date()): string {
  return JSON.stringify(buildExport(spots, now), null, 2);
}

/**
 * Parse a JSON string as an export document. Throws Error with a
 * user-readable message when the document is malformed.
 */
export function parseExport(json: string): ExportDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('That is not valid JSON.');
  }
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Export file must be a JSON object.');
  }
  const r = raw as Record<string, unknown>;
  if (r.app !== undefined && r.app !== 'spothunter') {
    throw new Error('This file is not a SpotHunter export.');
  }
  if (!Array.isArray(r.spots)) {
    throw new Error('Export file has no "spots" array.');
  }
  return raw as ExportDocument;
}