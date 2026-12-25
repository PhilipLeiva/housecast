import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { cleanTitle, rank, searchTitle } from '../lib/lookup';
import { configFromEnv, createApp, type App } from '../server/app';
import { DEFAULT_SOURCES } from '../server/lookup';

const port = (s: Server) => (s.address() as AddressInfo).port;
const listen = (s: Server) => new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));

describe('lookup matching', () => {
  it('drops video decorations but keeps versions', () => {
    expect(cleanTitle('Song (Official Music Video) [4K]')).toBe('Song');
    expect(cleanTitle('Song (Someone Remix)')).toBe('Song (Someone Remix)');
    expect(searchTitle('Band', 'Band - Song')).toBe('Song');
    expect(searchTitle('Uploader', 'Band - Song')).toBe('Band - Song');
  });
  it('takes one of several listed artists as the artist', () => {
    const found = [{ source: 'Apple' as const, tags: { title: 'Song', artist: 'Two' } }];
    expect(rank('One, Two', 'Song', found)[0].artistMatches).toBe(true);
    expect(rank('One, Three', 'Song', found)[0].artistMatches).toBe(false);
  });
  it('flags another version and prefers the album the video title names', () => {
    const c = (title: string, artist: string, album: string) => ({ source: 'Apple' as const, tags: { title, artist, album } });
    const [first] = rank('Gravagerz', 'Band - Move Me (Gravagerz REMIX)', [c('Move Me', 'Band', 'Crash')]);
    expect(first).toMatchObject({ titleMatches: false, artistMatches: false });
    const ranked = rank('Band', 'Morning - The Big Album', [
      c('Morning', 'Band', 'Best Of'),
      c('Morning', 'Band & Guest', 'The Big Album'),
    ]);
    expect(ranked.map((r) => r.tags.album)).toEqual(['The Big Album', 'Best Of']);
  });
});

describe('POST /api/lookup', () => {
  let fake: Server;
  let app: App;
  let base: string;
  const asked: string[] = [];
  const post = (body: unknown, type = 'application/json') =>
    fetch(`${base}/api/lookup`, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });

  beforeAll(async () => {
    fake = createServer((req, res) => {
      asked.push(decodeURIComponent((req.url ?? '').replaceAll('+', ' ')));
      if (req.url?.startsWith('/mb')) return res.writeHead(500).end();
      if (req.url?.startsWith('/dz')) {
        const reply = (data: unknown) => res.end(JSON.stringify(data));
        if (req.url === '/dz/track/7')
          return reply({ contributors: [{ name: 'Two' }, { name: 'Guest' }], track_position: 2, disk_number: 1, bpm: 120.4 });
        if (req.url === '/dz/album/9')
          return reply({
            artist: { name: 'Two' },
            genres: { data: [{ name: 'Pop' }] },
            label: 'Some Records',
            nb_tracks: 8,
            release_date: '2010-02-05',
          });
        // Nothing for the whole list of artists, so the first name is asked alone.
        if (req.url.includes('Other')) return reply({ data: [] });
        // Deezer says what is wrong inside a 200.
        if (!req.url.includes('q=Two+Deep')) return reply({ error: { code: 4 } });
        return reply({ data: [{ id: 7, title: 'Deep', artist: { name: 'Two' }, album: { id: 9, title: 'Down' } }] });
      }
      // Busy once, to check that a 503 is retried.
      if (asked.filter((a) => a.startsWith('/apple')).length === 1) return res.writeHead(503).end();
      res.end(
        JSON.stringify({
          results: [
            { trackName: 'Song', artistName: 'Band', collectionName: 'LP', releaseDate: '2002-03-04', trackNumber: 3, trackCount: 9 },
          ],
        }),
      );
    });
    await listen(fake);
    const at = `http://127.0.0.1:${port(fake)}`;
    app = createApp({
      ...configFromEnv({}),
      allowedHosts: ['127.0.0.1'],
      dataDir: '',
      lookupSources: { ...DEFAULT_SOURCES, apple: `${at}/apple`, musicBrainz: `${at}/mb`, deezer: `${at}/dz` },
    });
    await listen(app.server);
    base = `http://127.0.0.1:${port(app.server)}`;
  });
  afterAll(async () => {
    await app.close();
    fake.close();
  });

  it('returns matches and names the database that failed', async () => {
    const res = await post({ artist: 'Band', title: 'Song (Official Video)' });
    expect(await res.json()).toEqual({
      candidates: [
        {
          source: 'Apple',
          titleMatches: true,
          artistMatches: true,
          tags: { title: 'Song', artist: 'Band', album: 'LP', album_artist: 'Band', date: '2002', track: '3/9' },
        },
      ],
      unavailable: ['Deezer', 'MusicBrainz'],
    });
    expect(asked.join()).toContain('term=Band Song&');
  });
  it('asks again with the first of several artists, and fills in what Deezer knows', async () => {
    const res = await post({ artist: 'Two, Other', title: 'Deep' });
    const { candidates } = await res.json();
    expect(candidates[0]).toEqual({
      source: 'Deezer',
      titleMatches: true,
      artistMatches: true,
      tags: {
        title: 'Deep',
        artist: 'Two, Guest',
        album: 'Down',
        album_artist: 'Two',
        genre: 'Pop',
        date: '2010',
        track: '2/8',
        disc: '1',
        bpm: '120',
        label: 'Some Records',
      },
    });
    expect(asked).toContain('/apple?term=Two Deep&entity=song&limit=10');
  });
  it('refuses bad input and limits how often it asks', async () => {
    expect((await post({ title: 'x' }, 'text/plain')).status).toBe(415);
    expect((await post({ title: ' ' })).status).toBe(400);
    expect((await post({ title: 'x'.repeat(201) })).status).toBe(400);
    let status = 0;
    for (let i = 0; i < 16 && status !== 429; i++) status = (await post({ title: 'Song' })).status;
    expect(status).toBe(429);
  });
});
