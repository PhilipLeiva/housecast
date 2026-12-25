// Ask Apple's iTunes Search, Deezer and MusicBrainz about one song. Only the artist and title are sent.
// Text fields only here; cover pictures are asked for separately (coverLookup.ts). No keys or accounts.
import { artistNames, MAX_QUERY_LENGTH, rank, searchTitle, type Candidate, type LookupResult } from '../lib/lookup.ts';
import { MAX_TAG_LENGTH, type TagKey, type Tags } from '../lib/tags.ts';

export interface LookupSources {
  apple: string;
  musicBrainz: string;
  deezer: string;
  /** Front covers of the releases MusicBrainz names (see coverLookup.ts). */
  coverArtArchive: string;
  /** Lyrics (see lyricsLookup.ts). */
  lrclib: string;
}

export const DEFAULT_SOURCES: LookupSources = {
  apple: 'https://itunes.apple.com/search',
  musicBrainz: 'https://musicbrainz.org/ws/2/recording/',
  lrclib: 'https://lrclib.net/api/search',
  deezer: 'https://api.deezer.com',
  coverArtArchive: 'https://coverartarchive.org',
};

export const USER_AGENT = 'media-tag-lookup/1.0';
const MAX_RESULTS = 8;
/** Deezer's search names only title, artist and album; this many of its matches are asked for the rest. */
const DEEZER_DETAILED = 3;

type Found = Pick<Candidate, 'source' | 'tags'>;

/** Keep non-empty strings only: the answers come from outside. */
const tagsFrom = (values: Partial<Record<TagKey, unknown>>): Tags => {
  const out: Tags = {};
  for (const [key, value] of Object.entries(values)) {
    if (typeof value !== 'string') continue;
    const clean = value.replaceAll('\0', '').trim().slice(0, MAX_TAG_LENGTH);
    if (clean) out[key as TagKey] = clean;
  }
  return out;
};

export const getJson = async (url: string): Promise<unknown> => {
  const ask = () => fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10_000) });
  let res = await ask();
  // MusicBrainz is often "temporarily unavailable", even to a first request, and sometimes twice running. Wait out its
  // one-request-a-second limit (longer if it says so) and try again.
  for (let again = 0; again < 3 && res.status === 503; again++) {
    const asked = Number(res.headers.get('retry-after')) || 0;
    await res.body?.cancel();
    await new Promise((ok) => setTimeout(ok, Math.min(Math.max(asked, 1.5), 3) * 1000));
    res = await ask();
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

const year = (date: unknown) => (typeof date === 'string' ? date.slice(0, 4) : undefined);

interface AppleSong {
  trackName?: unknown;
  artistName?: unknown;
  collectionName?: unknown;
  collectionArtistName?: unknown;
  primaryGenreName?: unknown;
  releaseDate?: unknown;
  trackNumber?: number;
  trackCount?: number;
  discNumber?: number;
  discCount?: number;
}

const fromApple = async (base: string, artist: string, title: string): Promise<Found[]> => {
  const query = new URLSearchParams({ term: `${artist} ${title}`.trim(), entity: 'song', limit: '10' });
  const data = (await getJson(`${base}?${query}`)) as { results?: AppleSong[] };
  return (data.results ?? []).map((s) => ({
    source: 'Apple',
    tags: tagsFrom({
      title: s.trackName,
      artist: s.artistName,
      album: s.collectionName,
      album_artist: s.collectionArtistName ?? s.artistName,
      genre: s.primaryGenreName,
      date: year(s.releaseDate),
      track: s.trackNumber ? [s.trackNumber, s.trackCount].filter(Boolean).join('/') : undefined,
      disc: s.discNumber ? [s.discNumber, s.discCount].filter(Boolean).join('/') : undefined,
    }),
  }));
};

interface Release {
  title?: unknown;
  date?: string;
  'release-group'?: { 'primary-type'?: string; 'secondary-types'?: string[] };
  media?: { track?: { number?: unknown }[] }[];
}
interface Recording {
  title?: unknown;
  releases?: Release[];
  'artist-credit'?: { name?: string; joinphrase?: string }[];
}

/** A studio album before a single, a compilation or a live set; then the oldest. */
const bestRelease = (releases: Release[]): Release | undefined => {
  const studioAlbum = (r: Release) =>
    r['release-group']?.['primary-type'] === 'Album' && !r['release-group']['secondary-types']?.length ? 0 : 1;
  return [...releases].sort((a, b) => studioAlbum(a) - studioAlbum(b) || (a.date || '9999').localeCompare(b.date || '9999'))[0];
};

const fromMusicBrainz = async (base: string, artist: string, title: string): Promise<Found[]> => {
  const phrase = (s: string) => `"${s.replace(/["\\]/g, '\\$&')}"`;
  const lucene = [`recording:${phrase(title)}`, artist && `artist:${phrase(artist)}`].filter(Boolean).join(' AND ');
  const data = (await getJson(`${base}?${new URLSearchParams({ query: lucene, fmt: 'json', limit: '10' })}`)) as {
    recordings?: Recording[];
  };
  return (data.recordings ?? []).map((r) => {
    const release = bestRelease(r.releases ?? []);
    const credit = (r['artist-credit'] ?? []).map((c) => `${c.name ?? ''}${c.joinphrase ?? ''}`).join('');
    return {
      source: 'MusicBrainz',
      tags: tagsFrom({
        title: r.title,
        artist: credit,
        album: release?.title,
        date: year(release?.date),
        track: release?.media?.[0]?.track?.[0]?.number,
      }),
    };
  });
};

interface DeezerHit {
  id?: unknown;
  title?: unknown;
  artist?: { name?: unknown };
  album?: { id?: unknown; title?: unknown };
}
interface DeezerTrack {
  contributors?: { name?: unknown }[];
  track_position?: unknown;
  disk_number?: unknown;
  bpm?: unknown;
}
interface DeezerAlbum {
  artist?: { name?: unknown };
  genres?: { data?: { name?: unknown }[] };
  label?: unknown;
  nb_tracks?: unknown;
  release_date?: unknown;
}

/** Deezer reports its errors inside a 200. */
export const askDeezer = async <T>(url: string): Promise<T> => {
  const data = (await getJson(url)) as T & { error?: unknown };
  if (data.error) throw new Error('Deezer refused the request');
  return data;
};

const count = (n: unknown): number => (typeof n === 'number' && n > 0 ? Math.round(n) : 0);

const fromDeezer = async (base: string, artist: string, title: string): Promise<Found[]> => {
  const query = new URLSearchParams({ q: `${artist} ${title}`.trim(), limit: '10' });
  const { data = [] } = await askDeezer<{ data?: DeezerHit[] }>(`${base}/search?${query}`);
  const hits = data.map((hit) => ({
    source: 'Deezer' as const,
    tags: tagsFrom({ title: hit.title, artist: hit.artist?.name, album: hit.album?.title }),
    hit,
  }));
  // Ask for details of the best fits only. One that cannot be had leaves that match with what the search said.
  const best = rank(artist, title, hits).slice(0, DEEZER_DETAILED) as unknown as typeof hits;
  return Promise.all(
    best.map(async ({ tags, hit }) => {
      const [track, album] = await Promise.all([
        typeof hit.id === 'number' ? askDeezer<DeezerTrack>(`${base}/track/${hit.id}`).catch(() => null) : null,
        typeof hit.album?.id === 'number' ? askDeezer<DeezerAlbum>(`${base}/album/${hit.album.id}`).catch(() => null) : null,
      ]);
      const everyone = (track?.contributors ?? []).map((c) => c.name).filter((name) => typeof name === 'string');
      const position = count(track?.track_position);
      return {
        source: 'Deezer',
        tags: {
          ...tags,
          ...tagsFrom({
            artist: everyone.join(', '),
            album_artist: album?.artist?.name,
            genre: album?.genres?.data?.[0]?.name,
            date: year(album?.release_date),
            track: position ? [position, count(album?.nb_tracks)].filter(Boolean).join('/') : undefined,
            disc: count(track?.disk_number) ? String(count(track?.disk_number)) : undefined,
            bpm: count(track?.bpm) ? String(count(track?.bpm)) : undefined,
            label: album?.label,
          }),
        },
      };
    }),
  );
};

/**
 * A tag naming several artists ("One, Two, Three") often finds nothing, or only other songs. Then ask once more with the
 * first name alone.
 */
export const askAgain = async <T extends Pick<Candidate, 'source' | 'tags'>>(
  ask: (artist: string) => Promise<T[]>,
  artist: string,
  title: string,
): Promise<T[]> => {
  const found = await ask(artist);
  const [first, second] = artistNames(artist);
  if (!second || rank(artist, title, found).some((c) => c.titleMatches && c.artistMatches)) return found;
  return [...(await ask(first).catch(() => [])), ...found];
};

export const parseLookup = (body: unknown): { artist: string; title: string } => {
  const { artist = '', title } = (body ?? {}) as { artist?: unknown; title?: unknown };
  if (typeof title !== 'string' || !title.trim()) throw new Error('Enter a title to look up');
  if (typeof artist !== 'string' || artist.length > MAX_QUERY_LENGTH || title.length > MAX_QUERY_LENGTH) {
    throw new Error('Artist or title is too long');
  }
  return { artist: artist.trim(), title: title.trim() };
};

export const lookup = async (sources: LookupSources, artist: string, title: string): Promise<LookupResult> => {
  const wanted = searchTitle(artist, title);
  const asked = await Promise.allSettled([
    askAgain((who) => fromApple(sources.apple, who, wanted), artist, title),
    askAgain((who) => fromDeezer(sources.deezer, who, wanted), artist, title),
    fromMusicBrainz(sources.musicBrainz, artist, wanted),
  ]);
  const names = ['Apple', 'Deezer', 'MusicBrainz'];
  // Taken in turns, so that one database's ten answers do not push the others off the list.
  const lists = asked.map((a) => (a.status === 'fulfilled' ? a.value : []));
  const found = Array.from({ length: Math.max(...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();
  // The same release often appears several times; show it once.
  const unique = new Map(found.filter((c) => c.tags.title).map((c) => [JSON.stringify(c), c]));
  return {
    candidates: rank(artist, title, [...unique.values()]).slice(0, MAX_RESULTS),
    unavailable: names.filter((_, i) => asked[i].status === 'rejected'),
  };
};
