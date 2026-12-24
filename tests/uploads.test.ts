import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FileRecord } from '../lib/library';
import { cleanName, fileSize, type UploadInfo } from '../lib/uploads';
import { configFromEnv, createApp, type App } from './fixtures/app';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
let dir = '';
let app: App | undefined;
let port = 0;
const api = (path: string) => `http://127.0.0.1:${port}/api/${path}`;
const downloads = () => join(dir, 'downloads');

const start = async (env: Record<string, string> = {}) => {
  await app?.close();
  app = createApp(configFromEnv({ DATA_DIR: join(dir, 'data'), DOWNLOAD_DIR: downloads(), ...env }));
  await new Promise<void>((ok) => app!.server.listen(0, '127.0.0.1', ok));
  port = (app.server.address() as AddressInfo).port;
};
const upload = (name: string, body: Buffer | string, { batch = 'batch-0001', type = 'application/octet-stream', more = '' } = {}) =>
  fetch(api(`upload?name=${encodeURIComponent(name)}&batch=${batch}${more}`), {
    method: 'POST',
    headers: { 'Content-Type': type },
    body: typeof body === 'string' ? body : new Uint8Array(body),
  });
const uploads = async () => (await (await fetch(api('uploads'))).json()) as UploadInfo;
const until = async (ready: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 1000; i++) {
    if (await ready()) return;
    await new Promise((ok) => setTimeout(ok, 25));
  }
  throw new Error('did not happen');
};
/** A short sound; another pitch is another file. */
const sound = (pitch: number, args: string[] = []) => {
  const out = join(dir, `s${pitch}.mp3`);
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=${pitch}:duration=1`, ...args, out]);
  return readFileSync(out);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'dlc-uploads-'));
  mkdirSync(downloads());
});
afterEach(async () => {
  await app?.close();
  app = undefined;
  rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

describe('names of uploaded files', () => {
  it('keeps what is safe and drops folders, hidden names and what a disk refuses', () => {
    expect(cleanName('My Song.MP3')).toBe('My Song.mp3');
    expect(cleanName('../../etc/evil.mp3')).toBe('evil.mp3');
    expect(cleanName('C:\\Users\\me\\a.flac')).toBe('a.flac');
    expect(cleanName('.dlc-edit-x.mp3')).toBe('dlc-edit-x.mp3');
    expect(cleanName('a<b>:"|?*\u0000\u202ec.mp3')).toBe('abc.mp3');
    expect(cleanName('  ...  .mp3')).toBe('Upload.mp3');
    expect(cleanName('CON.mp3')).toBe('_CON.mp3');
    expect(cleanName('أغنية.mp3')).toBe('أغنية.mp3');
    for (const bad of ['a.txt', 'a', 'a.mp3.exe', 'a.html', '']) expect(cleanName(bad)).toBeUndefined();
    const long = cleanName(`${'é'.repeat(300)}.mp3`)!;
    expect(Buffer.byteLength(long)).toBeLessThan(200);
    expect(long).toMatch(/^é+\.mp3$/);
  });
  it('says sizes for people', () => {
    expect([1, 500_000, 4_404_019, 2 * 1024 ** 3].map(fileSize)).toEqual(['1 KB', '489 KB', '4.2 MB', '2 GB']);
  });
});

describe('refused uploads', () => {
  it('takes only the types it knows, sent in the way a page elsewhere cannot', async () => {
    await start({ UPLOAD_MAX_MB: '1' });
    expect((await upload('a.mp3', 'x', { type: 'text/plain' })).status).toBe(415);
    expect((await upload('a.mp3', 'x', { batch: '../x' })).status).toBe(400);
    expect((await upload('a.txt', 'x')).status).toBe(415);
    expect((await upload('a.mp3', '')).status).toBe(400);
    const big = await upload('big.mp3', Buffer.alloc(1_100_000));
    expect([big.status, (await big.json()).error]).toEqual([413, 'Larger than 1 MB, the most for one file.']);
    expect(readdirSync(downloads())).toEqual([]);
    const { entries, maxBytes } = await uploads();
    expect(maxBytes).toBe(1_048_576);
    expect(entries.map((e) => [e.name, e.status])).toEqual([
      ['big.mp3', 'failed'],
      ['a.mp3', 'failed'],
      ['a.txt', 'failed'],
    ]);
  });

  it('needs a sign-in and the right origin', async () => {
    await start({ AUTH_TOKEN: 'test-token' });
    expect((await upload('a.mp3', 'x')).status).toBe(401);
    expect((await fetch(api('uploads'))).status).toBe(401);
    await start();
    const res = await fetch(api('upload?name=a.mp3&batch=batch-0001'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', Origin: 'https://elsewhere.example' },
      body: 'x',
    });
    expect(res.status).toBe(403);
  });

  it('leaves nothing behind when an upload stops, nor after a restart in the middle of one', async () => {
    writeFileSync(join(downloads(), '.dlc-upload-old.part'), 'half');
    writeFileSync(join(downloads(), 'mine.part'), 'not ours');
    await start();
    expect(readdirSync(downloads())).toEqual(['mine.part']);
    const req = request(api('upload?name=a.mp3&batch=batch-0001'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': 1000 },
    });
    req.on('error', () => undefined);
    req.write('some');
    await until(() => readdirSync(downloads()).length === 2);
    expect(await (await fetch(api('files'))).json()).toHaveLength(0);
    req.destroy();
    await until(async () => (await uploads()).entries[0]?.status === 'cancelled');
    expect(readdirSync(downloads())).toEqual(['mine.part']);
  });
});

describe.skipIf(!hasFfmpeg)('uploads into the library', () => {
  it('adds a file, never over another, and never the same content twice', async () => {
    await start();
    const [one, two] = [sound(440), sound(880)];
    expect(await (await upload('dir/Song.mp3', one)).json()).toEqual({ status: 'added', path: 'Song.mp3' });
    expect(await (await upload('Song.mp3', two)).json()).toEqual({ status: 'added', path: 'Song (2).mp3' });
    expect(await (await upload('Other.mp3', one)).json()).toEqual({ status: 'duplicate', path: 'Song.mp3' });
    const hash = (b: Buffer) => createHash('sha256').update(b).digest('hex');
    expect(hash(readFileSync(join(downloads(), 'Song.mp3')))).toBe(hash(one));
    expect(hash(readFileSync(join(downloads(), 'Song (2).mp3')))).toBe(hash(two));
    expect(readdirSync(downloads()).sort()).toEqual(['Song (2).mp3', 'Song.mp3']);

    // sent at the same moment, one of the two is the copy
    const three = sound(660);
    const both = await Promise.all(['x.mp3', 'y.mp3'].map(async (n) => (await upload(n, three)).json()));
    expect(both.map((r) => r.status).sort()).toEqual(['added', 'duplicate']);
  });

  it('refuses what only looks like sound', async () => {
    await start();
    writeFileSync(join(dir, 'secret.mp3'), sound(440));
    const list = `ffconcat version 1.0\nfile '${join(dir, 'secret.mp3').replaceAll('\\', '/')}'\n`;
    const hls = '#EXTM3U\n#EXTINF:1,\nsecret.mp3\n#EXT-X-ENDLIST\n';
    for (const body of ['just text', list, hls, '<html><script>1</script></html>']) {
      const res = await upload('fake.mp3', body);
      expect([res.status, (await res.json()).error]).toEqual([415, 'No sound or video was found in this file.']);
    }
    expect(readdirSync(downloads())).toEqual([]);
  });

  it('records it as uploaded, with the link its tags hold, and keeps the history that is asked for', async () => {
    await start();
    mkdirSync(join(dir, 'data'), { recursive: true });
    writeFileSync(join(dir, 'data', 'history.json'), JSON.stringify([{ at: 1, url: 'https://example.com', command: 'c', via: 'copy' }]));
    await upload('A.mp3', sound(440, ['-metadata', 'comment=https://example.com/a']), { batch: 'batch-aaaa' });
    await upload('B.mp3', sound(550), { batch: 'batch-bbbb' });
    await upload('C.mp3', sound(660), { batch: 'batch-cccc', more: '&keep=0' });
    const { files } = (await (await fetch(api('library'))).json()) as { files: Record<string, FileRecord> };
    expect(files['A.mp3'].source).toEqual({ from: 'upload', url: 'https://example.com/a' });
    expect(files['B.mp3'].source).toEqual({ from: 'upload' });
    expect(files['B.mp3'].addedAt).toBeTruthy();
    expect(files['B.mp3'].uploadedAt).toBeUndefined();

    renameSync(join(downloads(), 'A.mp3'), join(dir, 'away.mp3'));
    const { entries } = await uploads();
    expect(entries.map((e) => [e.name, e.status, e.gone])).toEqual([
      ['B.mp3', 'added', undefined],
      ['A.mp3', 'added', true],
    ]);
    const left = (await (await fetch(api('uploads?batch=batch-aaaa'), { method: 'DELETE' })).json()) as UploadInfo;
    expect(left.entries.map((e) => e.name)).toEqual(['B.mp3']);
    await fetch(api('uploads'), { method: 'DELETE' });
    expect((await uploads()).entries).toEqual([]);
    expect(existsSync(join(downloads(), 'B.mp3'))).toBe(true);
  });

  it('does not write over a history it cannot read, and still takes the file', async () => {
    mkdirSync(join(dir, 'data'));
    writeFileSync(join(dir, 'data', 'uploads.json'), '{broken');
    await start();
    expect((await upload('A.mp3', sound(440))).status).toBe(200);
    expect(readFileSync(join(dir, 'data', 'uploads.json'), 'utf8')).toBe('{broken');
  });
});
