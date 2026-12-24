import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { archiveLine, day, parseReport, webLink, type FileRecord } from '../lib/library';
import { configFromEnv, createApp, type App } from './fixtures/app';

const FAKE = resolve(__dirname, 'fixtures/fake-yt-dlp.mjs');
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
let dir = '';
let app: App | undefined;
let api = '';
const downloads = () => join(dir, 'downloads');
const saved = () => join(dir, 'data', 'library.json');

const start = async () => {
  await app?.close();
  app = createApp({
    ...configFromEnv({ DATA_DIR: join(dir, 'data'), DOWNLOAD_DIR: downloads() }),
    ytDlpBin: process.execPath,
    ytDlpPrefix: [FAKE],
  });
  await new Promise<void>((ok) => app!.server.listen(0, '127.0.0.1', ok));
  api = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api`;
};
const post = (path: string, body: unknown) =>
  fetch(`${api}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const records = async () => ((await (await fetch(`${api}/library`)).json()) as { files: Record<string, FileRecord> }).files;
const run = async (body: Record<string, unknown> = {}) => {
  const { id } = await (await post('jobs', { url: 'https://example.com/two-tracks', ...body })).json();
  for (let i = 0; i < 200; i++) {
    const job = await (await fetch(`${api}/jobs/${id}`)).json();
    if (job.status !== 'running') return job;
    await new Promise((ok) => setTimeout(ok, 50));
  }
  throw new Error('job did not finish');
};
const put = (name: string, content: string, at = new Date('2025-01-02T03:04:05Z')) => {
  writeFileSync(join(downloads(), name), content);
  utimesSync(join(downloads(), name), at, at);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dlc-library-'));
  mkdirSync(downloads());
});
afterEach(async () => {
  await app?.close();
  app = undefined;
  rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

describe('a new mp3 download', () => {
  it('has its comment moved to where Apple reads it by the time the run is done', async () => {
    await start();
    expect((await run({ url: 'https://example.com/tagged' })).status).toBe('done');
    const mp3 = readFileSync(join(downloads(), 'tagged.mp3'));
    expect(mp3.includes('COMM')).toBe(true);
    expect(mp3.includes('TXXX')).toBe(false);
  });
});

describe('what yt-dlp says about a file', () => {
  it('keeps real days and plain web links only', () => {
    expect(['20240229', '20230229', '2024', 'NA', null].map(day)).toEqual(['2024-02-29', undefined, undefined, undefined, undefined]);
    expect(webLink('https://u:p@example.com/x?a=1')).toBe('https://example.com/x?a=1');
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'x', 5, `https://x/${'a'.repeat(3000)}`])
      expect(webLink(bad)).toBeUndefined();
  });

  it('leaves out what is not known, and survives a line it cannot use', () => {
    expect(parseReport('{"filepath":"/d/a.mp3","id":null,"webpage_url":null,"upload_date":null}')).toEqual({ path: '/d/a.mp3', about: {} });
    expect(parseReport('{"filepath":"/d/a.mp3","timestamp":0,"release_date":"20200101"}')!.about).toEqual({
      ...{ uploaded: '1970-01-01', uploadedAt: '1970-01-01T00:00:00.000Z', released: '2020-01-01' },
    });
    for (const bad of ['', '{', 'null', '[]', '{"id":"x"}']) expect(parseReport(bad)).toBeUndefined();
  });
});

describe('library records', () => {
  it('records when a download was uploaded and finished, and where it came from, without the sign-in in a link', async () => {
    await start();
    const before = Date.now();
    const job = await run();
    expect(job.lines[0]).not.toMatch(/print-to-file|dlc-about/);
    const all = await records();
    expect(Object.keys(all).sort()).toEqual(['1 first.mp3', '2 second.mp3']);
    expect(all['1 first.mp3']).toMatchObject({
      uploaded: '2024-02-29',
      uploadedAt: '2024-02-29T00:00:00.000Z',
      source: { from: 'download', url: 'https://example.com/1', site: 'Example', id: 'v1', title: '1 first.mp3', channel: 'Ann' },
    });
    expect(all['1 first.mp3']).not.toHaveProperty('released');
    expect(Date.parse(all['1 first.mp3'].downloadedAt!)).toBeGreaterThanOrEqual(before);
    const kept = all['1 first.mp3'].downloadedAt;
    await run(); // again: the first download still counts
    expect((await records())['1 first.mp3'].downloadedAt).toBe(kept);
    await start(); // and after a restart
    expect((await records())['1 first.mp3'].downloadedAt).toBe(kept);
  });

  it('records the dates but no link or names when history is off', async () => {
    await start();
    await run({ keepSource: false });
    expect((await records())['1 first.mp3']).toMatchObject({ uploaded: '2024-02-29', downloadedAt: expect.any(String) });
    expect(readFileSync(saved(), 'utf8')).not.toMatch(/example\.com|Ann|v1/);
    expect((await post('jobs', { url: 'https://example.com/x', keepSource: 'no' })).status).toBe(400);
  });

  it('marks files from before, and tells them from ones that come later', async () => {
    put('old.mp3', 'old');
    put('half.f140.m4a', 'x');
    put('notes.txt', 'x');
    await start();
    expect(Object.keys(await records())).toEqual(['old.mp3']);
    put('new.mp3', 'newer');
    const all = await records();
    expect(all['old.mp3']).toMatchObject({ before: true, fileDate: '2025-01-02T03:04:05.000Z' });
    expect(all['new.mp3']).not.toHaveProperty('before');
    expect(all['new.mp3']).not.toHaveProperty('downloadedAt');
  });

  it('follows a file that is renamed, deleted and put back, and does not guess between two alike', async () => {
    await start();
    await run();
    put('a.mp3', 'same');
    put('b.mp3', 'same');
    const { downloadedAt } = (await records())['1 first.mp3'];
    mkdirSync(join(downloads(), 'Mix'));
    utimesSync(join(downloads(), '1 first.mp3'), new Date(1.7e12), new Date(1.7e12));
    await records();
    renameSync(join(downloads(), '1 first.mp3'), join(downloads(), 'Mix', 'First.mp3'));
    renameSync(join(downloads(), 'a.mp3'), join(downloads(), 'c.mp3'));
    renameSync(join(downloads(), 'b.mp3'), join(downloads(), 'd.mp3'));
    let all = await records();
    expect(all['Mix/First.mp3']).toMatchObject({ downloadedAt, source: { id: 'v1' } });
    expect(all).not.toHaveProperty(['1 first.mp3']);
    expect([all['a.mp3'].missingSince, all['c.mp3'].missingSince]).toEqual([expect.any(String), undefined]);

    const gone = await (await fetch(`${api}/file?path=${encodeURIComponent('Mix/First.mp3')}`, { method: 'DELETE' })).json();
    all = await records();
    expect(all[gone.moved]).toMatchObject({ downloadedAt, deletedAt: expect.any(String) });
    expect(all).not.toHaveProperty(['Mix/First.mp3']);
    renameSync(join(downloads(), gone.moved), join(downloads(), 'back.mp3'));
    all = await records();
    expect(all['back.mp3']).toMatchObject({ downloadedAt });
    expect(all['back.mp3']).not.toHaveProperty('deletedAt');
  });

  it('never overwrites records it cannot read, and downloads go on', async () => {
    mkdirSync(join(dir, 'data'));
    writeFileSync(saved(), '{"version":99,"files":{}}');
    await start();
    expect((await run()).status).toBe('done');
    expect((await fetch(`${api}/library`)).status).toBe(500);
    expect(readFileSync(saved(), 'utf8')).toBe('{"version":99,"files":{}}');
  });

  it.skipIf(!hasFfmpeg)(
    'reads the date and link left in the tags of older files, the link only if history is kept, and notes an edit',
    async () => {
      const made = join(dir, 'made.mp3');
      const tags = ['-metadata', 'date=2019', '-metadata', 'purl=https://example.com/old'];
      spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=1', ...tags, made]);
      copyFileSync(made, join(downloads(), 'old.mp3'));
      await start();
      expect((await records())['old.mp3']).toMatchObject({ dateTag: '2019', checked: true });
      expect((await records())['old.mp3']).not.toHaveProperty('source');
      expect((await post('tags?path=old.mp3', { tags: { title: 'New' } })).status).toBe(200);
      expect((await records())['old.mp3']).toMatchObject({ editedAt: expect.any(String), before: true });

      const entry = { at: 1, url: 'https://example.com/a', command: 'x', via: 'run' };
      expect((await post('history', { op: 'add', entry })).status).toBe(200);
      copyFileSync(made, join(downloads(), 'later.mp3'));
      expect((await records())['later.mp3'].source).toEqual({ from: 'tags', url: 'https://example.com/old' });
    },
  );

  it('keeps nothing without a data folder', async () => {
    app = createApp({ ...configFromEnv({ DOWNLOAD_DIR: downloads() }), dataDir: '' });
    await new Promise<void>((ok) => app!.server.listen(0, '127.0.0.1', ok));
    expect((await fetch(`http://127.0.0.1:${(app.server.address() as AddressInfo).port}/api/library`)).status).toBe(404);
    expect(existsSync(saved())).toBe(false);
  });
});

describe('skipping what is here already', () => {
  const song = 'https://example.com/onesong?v=abcdefghijk';
  const audio = (body: Record<string, unknown> = {}) => run({ url: song, isAudioOnly: true, ...body });
  const skipped = (job: { lines: string[] }) => job.lines.some((l) => l.includes('already been recorded in the archive'));

  it('skips the link, names the file, and keeps its record', async () => {
    await start();
    expect(skipped(await audio())).toBe(false);
    const before = (await records())['abcdefghijk.mp3'];
    const job = await audio();
    expect(job).toMatchObject({ status: 'done', files: ['abcdefghijk.mp3'] });
    expect(skipped(job)).toBe(true);
    expect(job.lines).toContainEqual(expect.stringMatching(/\/abcdefghijk\.mp3 has already been downloaded$/));
    expect(job.lines[0]).not.toContain('dlc-have');
    expect((await records())['abcdefghijk.mp3']).toEqual(before);
  });

  it('downloads when asked again, for the other kind, and after the file has gone', async () => {
    await start();
    await audio();
    const again = await audio({ again: true });
    expect(skipped(again)).toBe(false);
    expect(again.lines[0]).toContain('--force-overwrites');
    expect(skipped(await audio({ isAudioOnly: false }))).toBe(false);
    await fetch(`${api}/file?path=abcdefghijk.mp3`, { method: 'DELETE' });
    expect(skipped(await audio())).toBe(false);
  });

  it('skips what archive.txt holds as well, and adds to it', async () => {
    await start();
    await audio();
    writeFileSync(join(downloads(), 'archive.txt'), 'youtube 00000000000\n');
    const held = await audio({ url: 'https://example.com/onesong?v=00000000000', useArchive: true });
    expect(skipped(held)).toBe(true);
    await audio({ url: 'https://example.com/onesong?v=zzzzzzzzzzz', useArchive: true });
    expect(readFileSync(join(downloads(), 'archive.txt'), 'utf8')).toBe('youtube 00000000000\nyoutube zzzzzzzzzzz\n');
  });
});

describe('the archive line of a source', () => {
  it('uses the id yt-dlp told, or reads it from a YouTube link', () => {
    const from = 'download' as const;
    expect(archiveLine({ from, url: 'https://x.test/a', site: 'Vimeo', id: '123' })).toBe('vimeo 123');
    for (const url of ['https://youtu.be/dQw4w9WgXcQ?t=3', 'https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=x'])
      expect(archiveLine({ from: 'tags', url })).toBe('youtube dQw4w9WgXcQ');
    expect(archiveLine({ from, url: 'https://x.test/video.mp4', site: 'Generic', id: 'video' })).toBeUndefined();
    expect(archiveLine({ from: 'tags', url: 'https://x.test/a' })).toBeUndefined();
  });
});
