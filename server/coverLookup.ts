// Find cover artwork for one song: Apple's iTunes Search, Deezer and the Cover Art Archive (through MusicBrainz).
// Only the artist and title are sent. The pictures are fetched by this server, so the browser never talks to a store.
import { createHash } from 'node:crypto';
import type { CoverCandidate, CoverLookupResult, CoverSize } from '../lib/coverLookup.ts';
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
/** The Cover Art Archive's pictures can take over ten seconds, and a first try may fail where the next one works. */
const PICTURE_TIMEOUT = 30_000;
const PICTURE_TRIES = 2;
/** A picture's size is named near its start, after at most some camera and color data. */
const HEADER_MAX_BYTES = 512 * 1024;
/** Where the stores keep their pictures. The Cover Art Archive redirects to archive.org. */
const PICTURE_HOSTS = ['mzstatic.com', 'dzcdn.net', 'coverartarchive.org', 'archive.org'];

/** One step towards a picture, tried again after a timeout, a dropped connection or a server's own failure. */
const askForPicture = async (url: URL): Promise<Response> => {
  for (let attempt = 1; ; attempt++) {
    try {
      // Redirects are followed by the caller, so that each step is checked.
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'manual',
        signal: AbortSignal.timeout(PICTURE_TIMEOUT),
      });
      if (res.status < 500 || attempt === PICTURE_TRIES) return res;
      await res.body?.cancel();
    } catch (e) {
      if (attempt === PICTURE_TRIES) throw e;
    }
    await new Promise((ok) => setTimeout(ok, 1000));
  }
};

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

/** Width and height from the start of a JPEG or PNG, or undefined while (or if) the bytes do not say. */
export const imageSize = (b: Buffer): CoverSize | undefined => {
  if (imageType(b) === 'image/png') {
    return b.length >= 24 ? { width: b.readUInt32BE(16), height: b.readUInt32BE(20) } : undefined;
  }
  if (imageType(b) !== 'image/jpeg') return undefined;
  // A chain of segments; the one that starts the frame (SOF) holds the size.
  for (let at = 2; at + 9 <= b.length && b[at] === 0xff;) {
    const marker = b[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5) };
    }
    at += 2 + b.readUInt16BE(at + 2);
  }
  return undefined;
};

export const createCoverSearch = (sources: LookupSources) => {
  const remembered = new Map<string, { thumb: string; full: string; size?: CoverSize }>();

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

  /** The store's answer for a picture, after its redirects, or undefined when there is none to be had. */
  const open = async (address: string | undefined): Promise<Response | undefined> => {
    let next = address;
    for (let hop = 0; next && hop <= MAX_REDIRECTS; hop++) {
      const url = new URL(next);
      if (!allowed(url)) return undefined;
      const res = await askForPicture(url);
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
      return res;
    }
    return undefined;
  };

  /** The bytes of a picture from an earlier search, or undefined when there is none to be had. */
  const picture = async (id: string, size: 'thumb' | 'full'): Promise<{ type: string; data: Buffer } | undefined> => {
    const res = await open(remembered.get(id)?.[size]);
    if (!res) return undefined;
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
  };

  /** How large the full picture is. Only as much of it is read as it takes to tell. */
  const dimensions = async (id: string): Promise<CoverSize | undefined> => {
    const entry = remembered.get(id);
    if (!entry) return undefined;
    if (entry.size) return entry.size;
    const res = await open(entry.full);
    if (!res) return undefined;
    let head = Buffer.alloc(0);
    // Leaving the loop early cancels the rest of the download.
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      head = Buffer.concat([head, chunk]);
      entry.size = imageSize(head);
      if (entry.size || head.length > HEADER_MAX_BYTES) break;
    }
    return entry.size;
  };

  return { search, picture, dimensions };
};
