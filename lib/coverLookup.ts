// Cover artwork search: what the server answers and the UI shows. No DOM.
import type { Candidate } from './lookup.ts';

export interface CoverCandidate {
  /** Names the picture for `GET /api/cover-image`. The store's address never reaches the browser. */
  id: string;
  source: Candidate['source'];
  album: string;
  artist: string;
  titleMatches: boolean;
  artistMatches: boolean;
}

export interface CoverLookupResult {
  candidates: CoverCandidate[];
  /** Databases that could not be asked this time. */
  unavailable: string[];
}

/** Width and height in pixels of a result's full picture. */
export interface CoverSize {
  width: number;
  height: number;
}

export const coverImageUrl = (id: string, size: 'thumb' | 'full') => `/api/cover-image?id=${encodeURIComponent(id)}&size=${size}`;
