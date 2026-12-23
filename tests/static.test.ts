import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, get, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { embedFor } from '../lib/embed';
import { sendStream } from '../server/http';
import { createStatic, PAGE_CSP } from '../server/static';

let dir: string;
let server: Server;
const PAGE = `<!doctype html><title>x</title>${'<p>text</p>'.repeat(200)}`;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'dlc-static-'));
  const dist = join(dir, 'dist');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'secret.txt'), 'secret');
  writeFileSync(join(dist, 'index.html'), PAGE);
  writeFileSync(join(dist, 'assets', 'index-abc.js'), `// ${'x'.repeat(3000)}`);
  writeFileSync(join(dist, 'icon.png'), Buffer.alloc(3000));
  const serve = createStatic(dist);
  server = createServer((req, res) => {
    if (req.url === '/broken') {
      res.writeHead(200, { 'Content-Length': 10 });
      return sendStream(res, join(dir, 'gone.mp3'));
    }
    void serve(req, res, req.url!);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Plain `http`, which neither unpacks nor cleans up the path. */
const ask = (path: string, headers: Record<string, string> = {}) =>
  new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((ok, fail) => {
    get({ host: '127.0.0.1', port: (server.address() as AddressInfo).port, path, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('error', fail);
      res.on('end', () => ok({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', fail);
  });

describe('the page and its files', () => {
  it('is protected, and asked for again on every visit', async () => {
    const page = await ask('/');
    expect(page.body.toString()).toBe(PAGE);
    expect(page.headers).toMatchObject({
      'content-security-policy': PAGE_CSP,
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-cache',
    });
    const again = await ask('/', { 'If-None-Match': page.headers.etag! });
    expect([again.status, again.body.length]).toEqual([304, 0]);
    writeFileSync(join(dir, 'dist', 'index.html'), 'new version');
    const after = await ask('/', { 'If-None-Match': page.headers.etag! });
    expect([after.status, after.body.toString()]).toEqual([200, 'new version']);
  });

  it('keeps built files for good, and says so when one is gone instead of sending the page', async () => {
    expect((await ask('/assets/index-abc.js')).headers['cache-control']).toContain('immutable');
    expect((await ask('/assets/index-old.js')).status).toBe(404);
    expect((await ask('/some/page')).body.toString()).toBe(PAGE);
  });

  it('packs text for a browser that takes it, and nothing else', async () => {
    const packed = await ask('/', { 'Accept-Encoding': 'gzip, br' });
    expect(packed.headers).toMatchObject({ 'content-encoding': 'gzip', vary: 'Accept-Encoding' });
    expect(gunzipSync(packed.body).toString()).toBe(PAGE);
    for (const accept of ['', 'br', 'gzip;q=0']) {
      expect((await ask('/', { 'Accept-Encoding': accept })).headers['content-encoding'], accept).toBeUndefined();
    }
    expect((await ask('/icon.png', { 'Accept-Encoding': 'gzip' })).headers['content-encoding']).toBeUndefined();
  });

  it('gives nothing from outside its folder', async () => {
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/..%5csecret.txt', '/x%00.js', '/%']) {
      expect((await ask(path)).body.toString(), path).not.toContain('secret');
    }
  });

  it('lets in the players of the link preview, and has nothing inline in the page', () => {
    for (const link of ['https://youtu.be/dQw4w9WgXcQ', 'https://vimeo.com/76979871', 'https://soundcloud.com/someone/a-track']) {
      expect(PAGE_CSP).toContain(new URL(embedFor(link)!.src).origin);
    }
    const page = readFileSync('index.html', 'utf8');
    expect(page).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/);
  });
});

it('a file that cannot be read ends that answer, not the server', async () => {
  await expect(ask('/broken')).rejects.toThrow();
  expect((await ask('/')).status).toBe(200);
});
