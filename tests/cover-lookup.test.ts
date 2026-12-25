import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { configFromEnv, createApp, type App } from '../server/app';
import { imageSize } from '../server/coverLookup';

const port = (s: Server) => (s.address() as AddressInfo).port;
const listen = (s: Server) => new Promise<void>((ok) => s.listen(0, '127.0.0.1', ok));
// An APP0 segment, then the start of a frame 600 high and 800 wide.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, 2, 88, 3, 32, 1, 1, 0x11, 0]);

describe('cover lookup', () => {
  let fake: Server;
  let app: App;
  let base: string;
  let at: string;
  let busy = 2;
  let broken = 1;
  const post = (body: unknown, type = 'application/json') =>
    fetch(`${base}/api/cover-lookup`, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) });
  const image = (id: string, size = 'thumb') => fetch(`${base}/api/cover-image?id=${id}&size=${size}`);

  beforeAll(async () => {
    fake = createServer((req, res) => {
      const url = req.url ?? '';
      const reply = (data: unknown) => res.end(JSON.stringify(data));
      if (url.startsWith('/apple')) {
        const song = (album: string, art: string) => ({ trackName: 'Song', artistName: 'Band', collectionName: album, artworkUrl100: art });
        return reply({
          results: [
            song('Other Album', `${at}/art/100x100bb.jpg`),
            song('LP', `${at}/moved/100x100bb.jpg`),
            song('Away', 'http://192.0.2.1/100x100bb.jpg'),
            song('Page', `${at}/page/100x100bb.jpg`),
          ],
        });
      }
      if (url.startsWith('/dz')) return res.writeHead(500).end();
      if (url.startsWith('/mb')) {
        // Busy twice running, which MusicBrainz often is.
        if (busy-- > 0) return res.writeHead(503, { 'Retry-After': '1' }).end();
        return reply({
          recordings: [
            { title: 'Song', 'artist-credit': [{ name: 'Band' }], releases: [{ title: 'LP', 'release-group': { id: 'ab-1' } }] },
          ],
        });
      }
      if (url.startsWith('/moved/')) return res.writeHead(307, { Location: url.replace('/moved/', '/art/') }).end();
      if (url.startsWith('/page/')) return res.end('<html>');
      // The first request for a picture fails.
      if (url.startsWith('/art/') && broken-- > 0) return res.writeHead(502).end();
      if (url.startsWith('/art/') || url === '/caa/release-group/ab-1/front-250') return res.end(JPEG);
      res.writeHead(404).end();
    });
    await listen(fake);
    at = `http://127.0.0.1:${port(fake)}`;
    app = createApp({
      ...configFromEnv({}),
      allowedHosts: ['127.0.0.1'],
      dataDir: '',
      lookupSources: { apple: `${at}/apple`, musicBrainz: `${at}/mb`, deezer: `${at}/dz`, coverArtArchive: `${at}/caa`, lrclib: at },
    });
    await listen(app.server);
    base = `http://127.0.0.1:${port(app.server)}`;
  });
  afterAll(async () => {
    await app.close();
    fake.close();
  });

  it('lists covers without their addresses, the album of the file first, and serves the pictures', { timeout: 20_000 }, async () => {
    const res = await post({ artist: 'Band', title: 'Song', album: 'LP' });
    const text = await res.text();
    expect(text).not.toContain('http');
    const { candidates, unavailable } = JSON.parse(text);
    expect(unavailable).toEqual(['Deezer']);
    expect(candidates.map((c: { source: string; album: string }) => `${c.source} ${c.album}`)).toEqual([
      'Apple LP',
      'MusicBrainz LP',
      'Apple Other Album',
      'Apple Away',
      'Apple Page',
    ]);
    const [apple, archive, , away, page] = candidates;
    // A redirect is followed, and the larger size is asked for by name.
    const got = await image(apple.id, 'full');
    expect(got.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await got.arrayBuffer())).toEqual(JPEG);
    expect((await image(archive.id)).status).toBe(200);
    expect((await image(archive.id, 'full')).status).toBe(404);
    expect(await (await fetch(`${base}/api/cover-size?id=${apple.id}`)).json()).toEqual({ width: 800, height: 600 });
    expect((await fetch(`${base}/api/cover-size?id=${away.id}`)).status).toBe(404);
    // Neither a host that is no store, nor something that is no picture.
    expect((await image(away.id)).status).toBe(404);
    expect((await image(page.id)).status).toBe(404);
    expect((await image('nothing')).status).toBe(404);
  });

  it('reads the size of a PNG, and says nothing of a picture cut short', () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452000004b0000003e8', 'hex');
    expect(imageSize(png)).toEqual({ width: 1200, height: 1000 });
    expect(imageSize(png.subarray(0, 20))).toBeUndefined();
    expect(imageSize(JPEG.subarray(0, 12))).toBeUndefined();
  });

  it('takes only a JSON request with a title', async () => {
    expect((await post({ title: 'Song' }, 'text/plain')).status).toBe(415);
    expect((await post({ artist: 'Band' })).status).toBe(400);
  });
});
