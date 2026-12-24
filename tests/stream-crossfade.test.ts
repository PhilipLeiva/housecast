import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { get, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Party } from '../server/party';
import { createListenServer, createStation, type Station, type StationOptions } from '../server/stream';
import { fakeIcecast, listen, port, until } from './fixtures/fake-icecast';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const RATE = 8000;
const FADE = 3;

let dir = '';
let ice: ReturnType<typeof fakeIcecast> | undefined;
let station: Station | undefined;
let door: Server | undefined;

afterEach(async () => {
  station?.stop();
  door?.closeAllConnections();
  door?.close();
  ice?.close();
  [station, door, ice] = [undefined, undefined, undefined];
  await rm(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
});

/** One tone per track, so that a recording of the stream shows which of them sound at any moment. */
const songs = (...all: [name: string, hertz: number, seconds: number][]) => {
  dir = mkdtempSync(join(tmpdir(), 'dlc-fade-'));
  for (const [name, hertz, seconds] of all)
    spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `sine=f=${hertz}:duration=${seconds}`, join(dir, `${name}.mp3`)]);
};

const open = async (opts: Partial<StationOptions> = {}) => {
  ice?.close();
  door?.close();
  ice = fakeIcecast({ fromStart: true });
  await listen(ice.server);
  station = createStation({
    ...{ ffmpeg: 'ffmpeg', icecastUrl: `http://127.0.0.1:${port(ice.server)}`, password: 'pw', tokenFile: join(dir, 'stream.json') },
    ...{ showFile: join(dir, 'onair.json'), resolve: async (item) => join(dir, item), ...opts },
  });
  door = createListenServer(station);
  await listen(door);
};
const page = async () => (await fetch(`http://127.0.0.1:${port(door!)}${station!.status().pagePath}.json`)).json();

/** Records the stream from its first second. */
const record = () => {
  const parts: Buffer[] = [];
  get(`http://127.0.0.1:${port(door!)}${station!.status().path}`, (res) => res.on('data', (d: Buffer) => parts.push(d))).on(
    'error',
    () => undefined,
  );
  const seconds = () => Buffer.concat(parts).length / 16_000;
  /** How loud a tone is during the fifth of a second from there on. */
  const loudness = () => {
    const file = join(dir, 'recording.mp3');
    writeFileSync(file, Buffer.concat(parts));
    const { stdout } = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 's16le', '-ar', `${RATE}`, '-ac', '1', 'pipe:1'], {
      maxBuffer: 1e8,
    });
    return (hertz: number, at: number) => {
      let [re, im] = [0, 0];
      const n = RATE / 5;
      for (let i = 0; i < n; i++) {
        const v = stdout.readInt16LE((Math.round(at * RATE) + i) * 2);
        re += v * Math.cos((2 * Math.PI * hertz * i) / RATE);
        im += v * Math.sin((2 * Math.PI * hertz * i) / RATE);
      }
      return (2 * Math.hypot(re, im)) / n;
    };
  };
  return { seconds, loudness };
};

describe.skipIf(!hasFfmpeg)('crossfade on air', () => {
  it('blends two tracks, and the page changes halfway', async () => {
    songs(['one', 440, 10], ['two', 1000, 60]);
    await open();
    expect([station!.setCrossfade(4), station!.setCrossfade(FADE)]).toEqual([false, true]);
    station!.start('Mix', ['one.mp3', 'two.mp3', 'one.mp3'], 'p');
    const heard = record();
    await until(async () => (await page()).title === 'one' && station!.status().health?.state === 'good');
    await until(() => heard.seconds() > 12);
    const loud = heard.loudness();
    const [one, two] = [loud(440, 5), loud(1000, 11)];
    expect(loud(1000, 5)).toBeLessThan(one / 50);
    expect(loud(440, 11)).toBeLessThan(two / 50);
    // Halfway through the fade, 8.5 s into the show, both are there at about 71%.
    expect(loud(440, 8.4) / one).toBeGreaterThan(0.55);
    expect(loud(440, 8.4) / one).toBeLessThan(0.85);
    expect(loud(1000, 8.4) / two).toBeGreaterThan(0.55);
    expect(loud(1000, 8.4) / two).toBeLessThan(0.85);

    let before = await page();
    await until(async () => {
      const now = await page();
      if (now.title === 'two') return true;
      before = now;
      return false;
    });
    expect(before.recent).toEqual([]);
    const now = await page();
    // Its own time, for the timed lyrics: the first half of the fade has gone by.
    expect(now.elapsed).toBeGreaterThan(FADE / 2 - 0.1);
    expect(now.elapsed).toBeLessThan(FADE / 2 + 1);
    expect(now.recent.map((s: { title: string }) => s.title)).toEqual(['one']);
    expect(station!.status().health!.problems).toEqual([]);
  }, 30_000);

  it('plays the end of a song as it is when the next one is late, and sends no silence', async () => {
    songs(['one', 440, 15], ['two', 1000, 60]);
    const late = (ms: number) => new Promise<undefined>((ok) => setTimeout(() => ok(undefined), ms));
    await open({ resolve: async (item) => (item.startsWith('gone') ? late(4000) : join(dir, item)) });
    station!.setCrossfade(6); // long, so that a busy computer has 5 seconds to spare before the song is used up
    station!.start('Mix', ['one.mp3', 'gone1.mp3', 'gone2.mp3', 'two.mp3'], 'p');
    const heard = record();
    await until(() => heard.seconds() > 10);
    await until(() => heard.seconds() > 18);
    const loud = heard.loudness();
    // In time, the fade would have begun at 9 s. Now the song goes on alone, and what is left of its end is blended.
    expect(loud(440, 9.4) / loud(440, 5)).toBeGreaterThan(0.97);
    expect(loud(1000, 9.4)).toBeLessThan(50);
    expect(loud(1000, 16.5)).toBeGreaterThan(1000);
    expect(
      station!
        .status()
        .health!.problems.map((p) => p.text)
        .filter((t) => /ilence/.test(t)),
    ).toEqual([]);
  }, 30_000);

  it('goes over to silence only when the end of the song is used up, and never stops sending', async () => {
    songs(['one', 440, 7], ['two', 1000, 60]);
    const late = () => new Promise<undefined>((ok) => setTimeout(() => ok(undefined), 4500));
    await open({ resolve: async (item) => (item.startsWith('gone') ? late() : join(dir, item)) });
    station!.setCrossfade(FADE);
    station!.start('Mix', ['one.mp3', 'gone1.mp3', 'gone2.mp3', 'two.mp3'], 'p');
    const heard = record();
    await until(() => heard.seconds() > 6);
    await until(() => heard.seconds() > 16);
    let loud = heard.loudness();
    expect(loud(440, 6.6) / loud(440, 2)).toBeGreaterThan(0.97); // to its very end
    expect(loud(440, 7.3)).toBeLessThan(50);
    // The next song comes in later when the computer is busy.
    let at = 15;
    for (; loud(1000, at) <= 1000 && at < 24; at += 3) {
      await until(() => heard.seconds() > at + 4);
      loud = heard.loudness();
    }
    expect(loud(1000, at)).toBeGreaterThan(1000);
    expect(station!.status().health!.problems.map((p) => p.text)).toContainEqual(expect.stringMatching(/^Silence was sent/));
  }, 30_000);

  it('fades out quickly on a skip, also twice, and takes edits of the playlist during a fade', async () => {
    songs(['one', 440, 60], ['two', 1000, 60], ['three', 1700, 60]);
    copyFileSync(join(dir, 'one.mp3'), join(dir, 'four.mp3'));
    const party = {
      ...{ settings: () => ({ upNext: true }), stationChanged: () => undefined, trackId: (i: string) => i, reset: () => undefined },
    } as unknown as Party;
    await open({ party });
    station!.setCrossfade(9);
    station!.start('Mix', ['one.mp3', 'two.mp3', 'three.mp3'], 'p');
    const heard = record();
    await until(() => heard.seconds() > 8.2);
    const skipped = heard.seconds();
    station!.skip();
    await until(() => heard.seconds() > skipped + 0.7); // in the middle of the quick fade
    expect(station!.status().title).toBe('two');
    station!.follow('p', ['one.mp3', 'two.mp3', 'four.mp3', 'three.mp3']);
    station!.skip();
    await until(() => station!.status().title === 'four');
    await until(() => heard.seconds() > skipped + 4);
    const loud = heard.loudness();
    // What the listeners had in hand, then a second of fade: never a hole.
    for (let at = skipped - 1; at < skipped + 3; at += 0.2) expect(loud(440, at) + loud(1000, at)).toBeGreaterThan(1500);
    expect(station!.status()).toMatchObject({ item: 'four.mp3', health: { problems: [] } });
  }, 30_000);

  it('goes on with the new song after a restart during a fade, with the setting kept', async () => {
    songs(['one', 440, 10], ['two', 1000, 60]);
    await open();
    station!.setCrossfade(FADE);
    station!.start('Mix', ['one.mp3', 'two.mp3'], 'p');
    const heard = record();
    await until(() => heard.seconds() > 8.5);
    station!.suspend();
    const { index, position } = JSON.parse(readFileSync(join(dir, 'onair.json'), 'utf8'));
    expect(index).toBe(1);
    expect(position).toBeGreaterThan(0.5); // what was sent of it: the fade began at 7 s
    expect(position).toBeLessThan(FADE + 1);
    await open();
    expect(station!.status().crossfade).toBe(FADE);
    station!.resume();
    await until(() => station!.status().health?.state === 'good');
    expect(station!.status()).toMatchObject({ title: 'two', index: 1 });
  }, 30_000);
});
