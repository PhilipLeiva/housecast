// Looking up many tracks at once: which match is sure enough to offer, and what it would change. No DOM.
import type { Candidate } from './lookup.ts';
import { normalize } from './lookup.ts';
import { canKeep, type TagKey, type Tags } from './tags.ts';

/** What a batch may write. Never the title or artist: the match was found by them. */
const FILLED: readonly TagKey[] = ['album', 'album_artist', 'genre', 'date', 'track', 'disc', 'bpm', 'label'];
/** These are only true of one release, so they are not mixed with a different album the file already names. */
const OF_THE_ALBUM: ReadonlySet<TagKey> = new Set<TagKey>(['album_artist', 'date', 'track', 'disc', 'label']);

/** A track that already has these (as far as its kind of file keeps them) can be skipped. */
export const isComplete = (path: string, tags: Tags): boolean =>
  (['album', 'genre', 'date'] as const).every((key) => !canKeep(path, key) || Boolean(tags[key]?.trim()));

/** The match to offer: title and artist both agree, on the album the file names when there is one. */
export const sureMatch = (tags: Tags, candidates: readonly Candidate[]): Candidate | undefined => {
  const sure = candidates.filter((c) => c.titleMatches && c.artistMatches);
  const album = normalize(tags.album ?? '');
  return sure.find((c) => album !== '' && normalize(c.tags.album ?? '') === album) ?? sure[0];
};

/** The tags a match would write: the empty ones, and with `replace` also those that say something else. */
export const changesFrom = (path: string, tags: Tags, found: Tags, replace: boolean): Tags => {
  const album = normalize(tags.album ?? '');
  const otherAlbum = !replace && album !== '' && album !== normalize(found.album ?? '');
  const changes: Tags = {};
  for (const key of FILLED) {
    const value = found[key];
    const now = tags[key]?.trim() ?? '';
    if (!value || !canKeep(path, key) || (now && !replace) || (otherAlbum && OF_THE_ALBUM.has(key))) continue;
    // "2010-02-05" already says 2010.
    if (now === value || (key === 'date' && now.startsWith(value))) continue;
    changes[key] = value;
  }
  return changes;
};
