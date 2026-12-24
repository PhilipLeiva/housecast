import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configFromEnv, createApp, type App } from '../server/app';
import type { Plugin } from '../server/plugin';

let dir: string;
let app: App;
let base: string;
const listen = async (server: Server) => {
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const start = async (plugins: Plugin[] = [], env: NodeJS.ProcessEnv = {}) => {
  app = createApp(
    {
      ...configFromEnv({ DATA_DIR: join(dir, 'data'), DOWNLOAD_DIR: join(dir, 'music'), ...env }),
      icecastUrl: 'http://127.0.0.1:9',
      icecastPassword: 'pw',
    },
    plugins,
  );
  base = await listen(app.server);
};
const call = async (path: string, body?: unknown) => {
  const r = await fetch(
    `${base}/api/${path}`,
    body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  );
  return { status: r.status, data: await r.json() };
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hc-alone-'));
  mkdirSync(join(dir, 'music'));
  mkdirSync(join(dir, 'data'));
});
afterEach(async () => {
  await app.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

describe('the app without the download plugin', () => {
  it('has the library, but none of the download addresses', async () => {
    writeFileSync(join(dir, 'music/song.mp3'), 'x');
    await start();
    expect((await call('health')).data).toMatchObject({ ok: true, loggedIn: true, stream: true, plugins: {} });
    expect((await call('files')).data).toMatchObject([{ path: 'song.mp3' }]);
    expect(Object.keys((await call('library')).data.files)).toEqual(['song.mp3']);
    for (const path of ['jobs', 'history', 'cookies', 'cookies/refresh', 'thumb?id=x']) expect((await call(path)).status, path).toBe(404);
    for (const path of ['jobs', 'history', 'linkinfo']) expect((await call(path, { url: 'https://example.com/' })).status, path).toBe(404);
  });

  it('leaves the data of the plugin as it was', async () => {
    const kept = { 'history.json': '[{"at":1}]', 'jobs.json': '[]', 'notes.json': '{"text":"https://example.com/"}' };
    for (const [name, text] of Object.entries(kept)) writeFileSync(join(dir, 'data', name), text);
    await start();
    await call('library');
    for (const [name, text] of Object.entries(kept)) expect(readFileSync(join(dir, 'data', name), 'utf8')).toBe(text);
    expect(readdirSync(join(dir, 'data'))).not.toContain('history-upgraded');
  });

  it('does not offer requests, and keeps the switch of the host for later', async () => {
    await start();
    const open = await listen(app.listener!);
    const { pagePath } = (await call('stream')).data as { pagePath: string };
    const page = open + pagePath.replace(/\/$/, '');
    const k = 'a'.repeat(32);
    const stop = new AbortController();
    const events = await fetch(`${page}.events?k=${k}`, { signal: stop.signal });
    const reader = events.body!.getReader();
    let text = '';
    while (!text.includes('event: room\n') || !text.split('event: room\n')[1].includes('\n\n'))
      text += new TextDecoder().decode((await reader.read()).value);
    expect(JSON.parse(text.split('event: room\ndata: ')[1].split('\n')[0])).toMatchObject({ requests: false, chat: true });
    const asked = await fetch(`${page}.say`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ k, type: 'request', text: 'A song' }),
    });
    expect(asked.status).toBe(403);
    stop.abort();

    const { data } = await call('party');
    expect(data).toMatchObject({ canRequest: false, settings: { requests: true } });
    await call('party', { action: 'settings', settings: { ...data.settings, chat: false } });
    expect(JSON.parse(readFileSync(join(dir, 'data/party.json'), 'utf8'))).toMatchObject({ chat: false, requests: true });
  });
});

describe('a plugin', () => {
  it('answers its own addresses, only to someone signed in, and never those of the app', async () => {
    const seen: string[] = [];
    let closed = 0;
    const plugin: Plugin = {
      id: 'test',
      name: 'Test',
      create: ({ folders }) => {
        expect(folders.dataDir).toBe(join(dir, 'data'));
        return {
          handle: (_req, res, path) => {
            seen.push(path);
            if (path !== '/api/hello') return false;
            res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"hello":true}');
            return true;
          },
          health: () => ({ version: 3 }),
          close: () => void closed++,
        };
      },
    };
    await start([plugin]);
    expect((await call('hello')).data).toEqual({ hello: true });
    expect((await call('nothing')).status).toBe(404);
    await call('files');
    expect(seen).toEqual(['/api/hello', '/api/nothing']);
    expect((await call('health')).data.plugins).toEqual({ test: { name: 'Test', version: 3 } });
    await app.close();
    expect(closed).toBe(1);

    await start([plugin], { AUTH_TOKEN: 'secret' });
    expect((await call('hello')).status).toBe(401);
    expect((await call('health')).data.plugins).toBeUndefined();
    expect(existsSync(join(dir, 'data'))).toBe(true);
  });
});
