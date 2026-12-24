import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canKeep, TAG_FIELDS, type Tags } from '../lib/tags';
import { promoteDownloads } from '../server/id3';
import { parseTagChanges, readInfo, writeArtwork, writeTags } from '../server/tags';

const tools = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    execFileSync('ffprobe', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

const EXTRA: Tags = {
  disc: '1/2',
  bpm: '128',
  compilation: '1',
  label: 'Blue Label',
  copyright: '© 2020',
  description: 'About it',
  grouping: 'Set A',
  title_sort: 'Sörted title',
  artist_sort: 'Sorted artist',
  album_sort: 'Sorted album',
  album_artist_sort: 'Sorted album artist',
  composer_sort: 'Sorted composer',
  work: 'Symphony no. 5',
  movement_name: 'Allegro con brio',
  movement: '1/4',
};
/** What this kind of file can keep, of the fields beyond the common ten. */
const extraFor = (file: string): Tags => Object.fromEntries(Object.entries(EXTRA).filter(([k]) => canKeep(file, k as keyof Tags)));

describe('which tags a kind of file keeps', () => {
  it('offers only what can be written', () => {
    const count = (file: string) => TAG_FIELDS.filter((f) => canKeep(file, f.key)).length;
    expect(count('a.MP3')).toBe(TAG_FIELDS.length);
    expect(canKeep('a.m4a', 'label')).toBe(false);
    expect(canKeep('a.flac', 'description')).toBe(false);
    expect(count('a.wav')).toBe(10);
  });
  it('wants numbers where Apple wants numbers', () => {
    for (const tags of [{ bpm: 'fast' }, { bpm: '1000' }, { disc: 'one' }, { movement: '/4' }, { compilation: 'yes' }]) {
      expect(() => parseTagChanges({ tags })).toThrow();
    }
    expect(parseTagChanges({ tags: { bpm: '', compilation: '' } })).toEqual({ bpm: '', compilation: '' });
  });
});

describe.skipIf(!hasFfmpeg)('the extra tags with real ffmpeg', () => {
  let dir: string;
  const at = (file: string) => join(dir, file);
  const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { cwd: dir });

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'dlc-extra-'));
    ffmpeg('-f', 'lavfi', '-i', 'sine=duration=1', 'a.wav');
    ffmpeg('-f', 'lavfi', '-i', 'color=red:s=64x64', '-frames:v', '1', 'c.jpg');
    for (const ext of ['mp3', 'm4a', 'flac', 'opus']) ffmpeg('-i', 'a.wav', `x.${ext}`);
  }, 60_000);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it.each(['x.mp3', 'x.m4a', 'x.flac', 'x.opus'])(
    'writes them to %s, keeps them over later saves and removes them',
    async (file) => {
      const extra = extraFor(file);
      expect((await writeTags(tools, at(file), extra)).tags).toMatchObject(extra);
      // Another field, then a new cover: nothing written before may get lost.
      expect((await writeTags(tools, at(file), { title: 'Later' })).tags).toMatchObject({ ...extra, title: 'Later' });
      expect((await writeArtwork(tools, at(file), readFileSync(at('c.jpg')))).tags).toMatchObject(extra);
      const none = Object.fromEntries(Object.keys(extra).map((k) => [k, '']));
      await writeTags(tools, at(file), none);
      const left = (await readInfo(tools, at(file))).tags;
      for (const key of Object.keys(extra)) expect(left).not.toHaveProperty(key);
      expect(left.title).toBe('Later');
    },
    60_000,
  );

  it('writes mp3 tags as the frames Apple reads, not as user text', async () => {
    await writeTags(tools, at('x.mp3'), extraFor('x.mp3'));
    const bytes = readFileSync(at('x.mp3')).toString('latin1');
    for (const frame of [
      'TPOS',
      'TBPM',
      'TCMP',
      'TPUB',
      'TCOP',
      'TDES',
      'GRP1',
      'TIT1',
      'TSOT',
      'TSOP',
      'TSOA',
      'TSO2',
      'TSOC',
      'MVNM',
      'MVIN',
    ]) {
      expect(bytes).toContain(frame);
    }
    expect(bytes).not.toContain('TXXX\0\0\0\x0bTCMP');
    // The audio still decodes after the tag was rewritten.
    ffmpeg('-xerror', '-i', 'x.mp3', '-f', 'null', '-');
  }, 60_000);

  it('puts the comment of a new download where Apple reads it, keeping the date of the file', async () => {
    ffmpeg('-i', 'a.wav', '-metadata', 'comment=From the site', 'new.mp3');
    const before = statSync(at('new.mp3')).mtimeMs;
    await promoteDownloads([at('new.mp3'), at('a.wav'), at('gone.mp3')]);
    expect(readFileSync(at('new.mp3')).includes('COMM')).toBe(true);
    expect((await readInfo(tools, at('new.mp3'))).tags.comment).toBe('From the site');
    expect(Math.abs(statSync(at('new.mp3')).mtimeMs - before)).toBeLessThan(2000);
  }, 60_000);

  it.each([3, 4])(
    'keeps an ID3v2.%i file in its version, with its date, comment and lyrics as Apple reads them',
    async (version) => {
      const file = `v${version}.mp3`;
      const date = version === 4 ? '20230124' : '2023-01-24';
      ffmpeg('-i', 'a.wav', '-id3v2_version', String(version), '-metadata', `date=${date}`, file);
      const words = { comment: 'Ünïcode comment', lyrics: 'first line\nשורה' };
      await writeTags(tools, at(file), words);
      // A later save must not turn them back into user text.
      expect((await writeTags(tools, at(file), { title: 'Later' })).tags).toMatchObject({ ...words, date });
      expect((await writeArtwork(tools, at(file), readFileSync(at('c.jpg')))).tags).toMatchObject({ ...words, date });
      const bytes = readFileSync(at(file));
      expect(bytes[3]).toBe(version);
      expect(bytes.includes('COMM')).toBe(true);
      expect(bytes.includes('USLT')).toBe(true);
      expect(bytes.includes('TXXX')).toBe(false);
      const cleared = (await writeTags(tools, at(file), { comment: '', lyrics: '' })).tags;
      expect(cleared).not.toHaveProperty('comment');
      expect(cleared).not.toHaveProperty('lyrics');
    },
    60_000,
  );
});
