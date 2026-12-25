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

/** The longest side of a stored cover: larger pictures are scaled down when saved. */
export const COVER_PIXELS = 1200;

/** How many pixels a picture of this size keeps once it is in a file. */
const savedPixels = ({ width, height }: CoverSize) => width * height * Math.min(1, COVER_PIXELS / Math.max(width, height)) ** 2;

/** Sizes this close look the same, such as 600 × 595 and 600 × 600. */
const SAME = 0.02;

/** A search result's picture against the cover in the file now. */
export const compareCover = (size: CoverSize, current: CoverSize): 'higher' | 'same' | 'lower' => {
  const ratio = savedPixels(size) / (current.width * current.height);
  return ratio > 1 + SAME ? 'higher' : ratio < 1 - SAME ? 'lower' : 'same';
};

/** The ids of the results that would keep the most pixels; none when they are all alike, as then none stands out. */
export const largestCovers = (sizes: readonly (readonly [string, CoverSize])[]): ReadonlySet<string> => {
  const most = Math.max(0, ...sizes.map(([, size]) => savedPixels(size)));
  const top = sizes.filter(([, size]) => savedPixels(size) >= most * (1 - SAME));
  return new Set(top.length < sizes.length ? top.map(([id]) => id) : []);
};

export const coverImageUrl = (id: string, size: 'thumb' | 'full') => `/api/cover-image?id=${encodeURIComponent(id)}&size=${size}`;
