// Find cover artwork for one song: Apple's iTunes Search, Deezer and the Cover Art Archive (through MusicBrainz).
// Only the artist and title are sent. The pictures are fetched by this server, so the browser never talks to a store.
import { createHash } from 'node:crypto';
import type { CoverCandidate, CoverLookupResult } from '../lib/coverLookup.ts';
import { normalize, rank, searchTitle, type Candidate } from '../lib/lookup.ts';
import { askAgain, askDeezer, getJson, USER_AGENT, type LookupSources } from './lookup.ts';
import { ARTWORK_MAX_BYTES, imageType } from './tags.ts';

interface Found {
  source: Candidate['source'];
  tags: { title?: string; artist?: string; album?: string };
  thumb: string;
  full: string;
}

const PER_SOURCE = 4;
/** How many pictures are remembered: enough for many searches, and it cannot grow without end. */
const REMEMBERED = 300;
const MAX_REDIRECTS = 4;
/** Where the stores keep their pictures. The Cover Art Archive redirects to archive.org. */
const PICTURE_HOSTS = ['mzstatic.com', 'dzcdn.net', 'coverartarchive.org', 'archive.org'];

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

const fromApple = async (base: string, artist: string, title: string): Promise<Found[]> => {
  const query = new URLSearchParams({ term: `${artist} ${title}`.trim(), entity: 'song', limit: '15' });
  const data = (await getJson(`${base}?${query}`)) as { results?: Record<string, unknown>[] };
  return (data.results ?? []).flatMap((s) => {
    const small = text(s.artworkUrl100);
    // The address names the size; the same picture is served larger.
    const sized = (px: number) => small.replace(/\/\d+x\d+(bb)?\./, `/${px}x${px}bb.`);
    const tags = { title: text(s.trackName), artist: text(s.artistName), album: text(s.collectionName) };
    return small ? [{ source: 'Apple' as const, tags, thumb: sized(250), full: sized(1200) }] : [];
  });
};

interface DeezerHit {
  title?: unknown;
  artist?: { name?: unknown };
  album?: { title?: unknown; cover_medium?: unknown; cover_xl?: unknown };
}

const fromDeezer = async (base: string, artist: string, title: string): Promise<Found[]> => {
  const query = new URLSearchParams({ q: `${artist} ${title}`.trim(), limit: '15' });
  const { data = [] } = await askDeezer<{ data?: DeezerHit[] }>(`${base}/search?${query}`);
  return data.flatMap((hit) => {
    const thumb = text(hit.album?.cover_medium);
    const full = text(hit.album?.cover_xl);
    const tags = { title: text(hit.title), artist: text(hit.artist?.name), album: text(hit.album?.title) };
    return thumb && full ? [{ source: 'Deezer' as const, tags, thumb, full }] : [];
  });
};

interface Recording {
  title?: unknown;
  'artist-credit'?: { name?: string; joinphrase?: string }[];
  releases?: { title?: unknown; 'release-group'?: { id?: unknown; 'primary-type'?: string; 'secondary-types'?: string[] } }[];
}

/** MusicBrainz names the releases; the Cover Art Archive holds a front cover for many of them, not all. */
const fromMusicBrainz = async (base: string, archive: string, artist: string, title: string): Promise<Found[]> => {
  const phrase = (s: string) => `"${s.replace(/["\\]/g, '\\$&')}"`;
  const lucene = [`recording:${phrase(title)}`, artist && `artist:${phrase(artist)}`].filter(Boolean).join(' AND ');
  const data = (await getJson(`${base}?${new URLSearchParams({ query: lucene, fmt: 'json', limit: '10' })}`)) as {
    recordings?: Recording[];
  };
  return (data.recordings ?? []).flatMap((r) => {
    const credit = (r['artist-credit'] ?? []).map((c) => `${c.name ?? ''}${c.joinphrase ?? ''}`).join('');
    // Studio albums first: a compilation's cover is rarely the one wanted.
    const plain = (x: NonNullable<Recording['releases']>[number]) =>
      x['release-group']?.['primary-type'] === 'Album' && !x['release-group']['secondary-types']?.length ? 0 : 1;
    return [...(r.releases ?? [])]
      .sort((a, b) => plain(a) - plain(b))
      .flatMap((release) => {
        const id = text(release['release-group']?.id);
        if (!/^[\w-]+$/.test(id)) return [];
        const at = `${archive}/release-group/${id}`;
        const tags = { title: text(r.title), artist: credit, album: text(release.title) };
        return [{ source: 'MusicBrainz' as const, tags, thumb: `${at}/front-250`, full: `${at}/front-1200` }];
      });
  });
};

export const createCoverSearch = (sources: LookupSources) => {
  const remembered = new Map<string, { thumb: string; full: string }>();

  const remember = ({ thumb, full }: Found) => {
    const id = createHash('sha256').update(full).digest('hex').slice(0, 24);
    remembered.delete(id);
    remembered.set(id, { thumb, full });
    while (remembered.size > REMEMBERED) remembered.delete(remembered.keys().next().value!);
    return id;
  };

  const search = async (artist: string, title: string, album: string): Promise<CoverLookupResult> => {
    const wanted = searchTitle(artist, title);
    const asked = await Promise.allSettled([
      askAgain((who) => fromApple(sources.apple, who, wanted), artist, title),
      askAgain((who) => fromDeezer(sources.deezer, who, wanted), artist, title),
      fromMusicBrainz(sources.musicBrainz, sources.coverArtArchive, artist, wanted),
    ]);
    const names = ['Apple', 'Deezer', 'Cover Art Archive'];
    const onAlbum = (c: Found) => (album && normalize(c.tags.album ?? '') === normalize(album) ? 0 : 1);
    const lists = asked.map((a) => {
      if (a.status !== 'fulfilled') return [];
      const ranked = rank(artist, title, a.value) as unknown as (Found & Candidate)[];
      // One picture for each album of each artist, the album the file already names first.
      const albums = new Map<string, Found & Candidate>();
      for (const c of [...ranked].sort((x, y) => onAlbum(x) - onAlbum(y))) {
        const key = `${normalize(c.tags.album ?? '')}|${normalize(c.tags.artist ?? '')}`;
        if (!albums.has(key)) albums.set(key, c);
      }
      return [...albums.values()].slice(0, PER_SOURCE);
    });
    // Taken in turns, so that one store does not fill the first row.
    const found = Array.from({ length: PER_SOURCE }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();
    const fits = (c: Candidate) => (c.titleMatches ? 2 : 0) + (c.artistMatches ? 1 : 0);
    const candidates: CoverCandidate[] = found
      .sort((a, b) => fits(b) - fits(a) || onAlbum(a) - onAlbum(b))
      .map((c) => ({
        id: remember(c),
        source: c.source,
        album: c.tags.album ?? '',
        artist: c.tags.artist ?? '',
        titleMatches: c.titleMatches,
        artistMatches: c.artistMatches,
      }));
    return { candidates, unavailable: names.filter((_, i) => asked[i].status === 'rejected') };
  };

  /** A source's address may be changed (tests do); pictures may also come from those. */
  const allowed = (url: URL) =>
    Object.values(sources).some((s) => new URL(s).origin === url.origin) ||
    (url.protocol === 'https:' && PICTURE_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`)));

  /** The bytes of a picture from an earlier search, or undefined when there is none to be had. */
  const picture = async (id: string, size: 'thumb' | 'full'): Promise<{ type: string; data: Buffer } | undefined> => {
    let next = remembered.get(id)?.[size];
    for (let hop = 0; next && hop <= MAX_REDIRECTS; hop++) {
      const url = new URL(next);
      if (!allowed(url)) return undefined;
      // Redirects are followed here, so that each step is checked.
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'manual', signal: AbortSignal.timeout(20_000) });
      if (res.status >= 300 && res.status < 400) {
        const to = res.headers.get('location');
        next = to ? new URL(to, url).href : undefined;
        await res.body?.cancel();
        continue;
      }
      if (!res.ok || !res.body || Number(res.headers.get('content-length')) > ARTWORK_MAX_BYTES) {
        await res.body?.cancel();
        return undefined;
      }
      const chunks: Uint8Array[] = [];
      let length = 0;
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        length += chunk.length;
        if (length > ARTWORK_MAX_BYTES) return undefined;
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      const type = imageType(data);
      return type ? { type, data } : undefined;
    }
    return undefined;
  };

  return { search, picture };
};
