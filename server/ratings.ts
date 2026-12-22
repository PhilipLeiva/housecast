// Likes and dislikes of tracks, by file in the library. No names and no listener keys are kept, only a hash of each
// key, so one person counts once. The page knows a track by a random number, never by its file.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type Vote = 1 | -1;

export const VOTES_MAX = 500;
export const TRACKS_MAX = 2000;
/** Numbers given to tracks nobody has rated. Forgetting them only changes what the page calls a track. */
const NUMBERS_MAX = 5000;

interface Rated {
  id: string;
  votes: Map<string, Vote>;
  /** When somebody last chose (ms since epoch). */
  at: number;
}

const voter = (key: string) => createHash('sha256').update(key).digest('hex');
const newId = () => randomBytes(6).toString('hex');

const read = (file: string): Map<string, Rated> => {
  const tracks = new Map<string, Rated>();
  try {
    if (!file || !existsSync(file)) return tracks;
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, { id?: unknown; votes?: unknown; at?: unknown }>;
    for (const [item, value] of Object.entries(raw)) {
      if (typeof value?.id !== 'string' || !value.votes || typeof value.votes !== 'object') continue;
      const votes = new Map(
        Object.entries(value.votes as Record<string, unknown>).filter((v): v is [string, Vote] => v[1] === 1 || v[1] === -1),
      );
      tracks.set(item, { id: value.id, votes, at: Number(value.at) || 0 });
    }
  } catch (e) {
    console.error('Could not read the ratings:', (e as Error).message);
  }
  return tracks;
};

/** `file` empty keeps the ratings in memory. */
export const createRatings = (file: string) => {
  const tracks = read(file);
  const numbers = new Map<string, string>();

  const save = () => {
    if (!file) return;
    try {
      mkdirSync(dirname(file), { recursive: true });
      const plain = [...tracks].map(([item, t]) => [item, { id: t.id, votes: Object.fromEntries(t.votes), at: t.at }]);
      writeFileSync(`${file}.tmp`, JSON.stringify(Object.fromEntries(plain)));
      renameSync(`${file}.tmp`, file);
    } catch (e) {
      console.error('Could not save the ratings:', (e as Error).message);
    }
  };

  const id = (item: string): string => {
    const known = tracks.get(item)?.id ?? numbers.get(item);
    if (known) return known;
    if (numbers.size >= NUMBERS_MAX) numbers.clear();
    const fresh = newId();
    numbers.set(item, fresh);
    return fresh;
  };

  return {
    id,
    mine: (item: string, key: string): Vote | undefined => tracks.get(item)?.votes.get(voter(key)),
    totals: (item: string) => {
      const votes = [...(tracks.get(item)?.votes.values() ?? [])];
      return { up: votes.filter((v) => v === 1).length, down: votes.filter((v) => v === -1).length };
    },
    /** 0 takes the choice back. False if the track has all the votes it can hold. */
    vote: (item: string, key: string, choice: Vote | 0): boolean => {
      const who = voter(key);
      const track = tracks.get(item) ?? { id: id(item), votes: new Map<string, Vote>(), at: 0 };
      if (choice === 0) {
        if (!track.votes.delete(who)) return true;
      } else {
        if (!track.votes.has(who) && track.votes.size >= VOTES_MAX) return false;
        track.votes.set(who, choice);
      }
      track.at = Date.now();
      // Put back at the end, so the track unused for longest comes first.
      tracks.delete(item);
      if (track.votes.size) tracks.set(item, track);
      else numbers.set(item, track.id);
      while (tracks.size > TRACKS_MAX) tracks.delete([...tracks].reduce((a, b) => (b[1].at < a[1].at ? b : a))[0]);
      save();
      return true;
    },
  };
};
