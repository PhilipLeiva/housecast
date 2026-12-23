import { describe, expect, it } from 'vitest';
import {
  EXPORT_FORMAT,
  STORAGE_KEY,
  changeTarget,
  defaultConfig,
  exportSettings,
  forgetApiKey,
  importSettings,
  loadSettings,
  profileKey,
  resetSettings,
  saveSettings,
  sanitizeConfig,
  type KeyValueStore,
} from '../lib/settings';
import { cleanUrl } from '../lib/args';
import { HISTORY_LIMIT, addEntry, parseHistory, type HistoryEntry } from '../lib/history';

const store = (init: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe('loadSettings', () => {
  it('falls back to defaults for empty or corrupt storage', () => {
    for (const init of [
      {} as Record<string, string>,
      { [STORAGE_KEY]: '{not json' },
      { [STORAGE_KEY]: '"str"' },
      { [STORAGE_KEY]: '[1]' },
    ]) {
      const s = loadSettings(store(init), 'linux');
      expect(s.os).toBe('linux');
      expect(s.config).toEqual(defaultConfig('linux', 'native'));
    }
  });
  it('ignores values of the wrong type and unknown browsers', () => {
    const c = sanitizeConfig(
      { binaryPath: 5, isAudioOnly: 'yes', cookiesBrowser: 'netscape; calc', embedMetadata: false, evil: 1 },
      defaultConfig('mac', 'native'),
    );
    expect(c.binaryPath).toBe(defaultConfig('mac', 'native').binaryPath);
    expect(c.isAudioOnly).toBe(true);
    expect(c.cookiesBrowser).toBe('none');
    expect(c.embedMetadata).toBe(false);
    expect('evil' in c).toBe(false);
  });
  it('keeps a stored user agent only when it is text', () => {
    const defaults = defaultConfig('linux', 'native');
    expect(defaults.userAgent).toBe('');
    expect(sanitizeConfig({ userAgent: 'Mozilla/5.0 Firefox/140.0' }, defaults).userAgent).toBe('Mozilla/5.0 Firefox/140.0');
    expect(sanitizeConfig({ userAgent: 5 }, defaults).userAgent).toBe('');
  });
  it('migrates the legacy format', () => {
    const local = store({
      [STORAGE_KEY]: JSON.stringify({ url: 'https://a.b', stripUrlParams: false }),
      'dl-commander-os': 'windows',
      'dl-commander-terminal': 'powershell',
    });
    const s = loadSettings(local, 'mac');
    expect(s.os).toBe('windows');
    expect(s.terminal).toBe('powershell');
    expect(s.config.url).toBe('https://a.b');
    expect(s.config.stripUrlParams).toBe(false);
  });
});

describe('theme migration', () => {
  it('maps the old darkMode boolean to a theme', () => {
    const d = defaultConfig('mac', 'native');
    expect(sanitizeConfig({ darkMode: true }, d).theme).toBe('dark');
    expect(sanitizeConfig({ darkMode: false }, d).theme).toBe('vivid');
    expect(sanitizeConfig({}, d).theme).toBe('system');
    expect(sanitizeConfig({ theme: 'dark', darkMode: false }, d).theme).toBe('dark');
    expect(sanitizeConfig({ theme: 'neon' }, d).theme).toBe('system');
  });
});

describe('saveSettings', () => {
  it('drops an API key an older version left in the settings', () => {
    for (const old of [
      { url: 'https://a.b', apiKey: 'secret' },
      { version: 2, config: { apiKey: 'secret' }, rememberApiKey: true },
    ]) {
      const local = store({ [STORAGE_KEY]: JSON.stringify(old) });
      saveSettings(loadSettings(local, 'mac'), local);
      expect(local.data.get(STORAGE_KEY)).not.toMatch(/secret|apiKey/i);
    }
  });
  it('does not throw when storage is unavailable', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    expect(() => saveSettings(loadSettings(broken, 'mac'), broken)).not.toThrow();
    expect(() => forgetApiKey(broken)).not.toThrow();
  });
});

describe('path profiles', () => {
  it('remembers edited paths per target and restores them', () => {
    let s = loadSettings(store(), 'mac');
    s = { ...s, config: { ...s.config, binaryPath: '/my/yt-dlp' } };
    s = changeTarget(s, 'windows', 'native');
    expect(s.config.binaryPath).toBe(defaultConfig('windows', 'native').binaryPath);
    s = { ...s, config: { ...s.config, outputPath: 'D:\\Music' } };
    s = changeTarget(s, 'mac', 'native');
    expect(s.config.binaryPath).toBe('/my/yt-dlp');
    s = changeTarget(s, 'windows', 'native');
    expect(s.config.outputPath).toBe('D:\\Music');
  });
  it('does not overwrite saved paths on load', () => {
    const local = store();
    let s = loadSettings(local, 'mac');
    s = { ...s, config: { ...s.config, binaryPath: '/custom/yt-dlp' } };
    saveSettings(s, local);
    expect(loadSettings(local, 'mac').config.binaryPath).toBe('/custom/yt-dlp');
  });
  it('reset restores target defaults but keeps the URL', () => {
    let s = loadSettings(store(), 'mac');
    s = { ...s, config: { ...s.config, url: 'https://a.b', binaryPath: '/x', isAudioOnly: false } };
    s = resetSettings(s);
    expect(s.config.binaryPath).toBe(defaultConfig('mac', 'native').binaryPath);
    expect(s.config.isAudioOnly).toBe(true);
    expect(s.config.url).toBe('https://a.b');
    expect(profileKey('windows', 'wsl')).toBe('windows:wsl');
  });
});

describe('cleanUrl', () => {
  it('YouTube: keeps only v, or only list on playlist pages', () => {
    expect(cleanUrl('https://www.youtube.com/watch?feature=share&v=ID&list=PL&t=5', true)).toBe('https://www.youtube.com/watch?v=ID');
    expect(cleanUrl('https://www.youtube.com/playlist?list=PL&si=x', true)).toBe('https://www.youtube.com/playlist?list=PL');
    expect(cleanUrl('https://youtu.be/ID?si=abc', true)).toBe('https://youtu.be/ID');
  });
  it('other sites: drops tracking params but keeps the rest', () => {
    expect(cleanUrl('https://vimeo.com/123?utm_source=x&h=abc&fbclid=1', true)).toBe('https://vimeo.com/123?h=abc');
    expect(cleanUrl('https://x.com/u/status/1?s=20&t=zz', true)).toBe('https://x.com/u/status/1');
  });
  it('leaves URLs alone when disabled or unparseable', () => {
    expect(cleanUrl(' https://a.b/?utm_x=1 ', false)).toBe('https://a.b/?utm_x=1');
    expect(cleanUrl('not a url&x=1', true)).toBe('not a url&x=1');
  });
});

describe('export and import', () => {
  it('round-trips options and paths but never the URL', () => {
    const s = loadSettings(store(), 'linux');
    const edited = {
      ...s,
      config: { ...s.config, url: 'https://example.com/v', videoQuality: '720' as const, rateLimit: '1M' },
    };
    const text = exportSettings(edited);
    expect(text).not.toContain('example.com');
    const current = { ...s, config: { ...s.config, url: 'https://keep.me/' } };
    const imported = importSettings(text, current);
    expect(imported.config.videoQuality).toBe('720');
    expect(imported.config.rateLimit).toBe('1M');
    expect(imported.config.url).toBe('https://keep.me/');
  });
  it('rejects foreign files and sanitises bad values', () => {
    const s = loadSettings(store(), 'linux');
    expect(() => importSettings('{"a":1}', s)).toThrow(/not a Housecast/);
    expect(() => importSettings('nope', s)).toThrow();
    const bad = JSON.stringify({
      format: EXPORT_FORMAT,
      version: 1,
      os: 'linux',
      config: { videoQuality: '9999', playlistMode: 'x', cookiesBrowser: 'evil' },
    });
    const c = importSettings(bad, s).config;
    expect([c.videoQuality, c.playlistMode, c.cookiesBrowser]).toEqual(['best', 'default', 'none']);
  });
});

describe('history', () => {
  const e = (url: string, command = 'c'): HistoryEntry => ({ at: 1, url, command, via: 'copy' });
  it('puts repeats on top, caps the length and ignores bad storage', () => {
    let list: HistoryEntry[] = [];
    list = addEntry(list, e('a'));
    list = addEntry(list, e('b'));
    list = addEntry(list, e('a'));
    expect(list.map((x) => x.url)).toEqual(['a', 'b']);
    for (let i = 0; i < 40; i++) list = addEntry(list, e(`u${i}`));
    expect(list).toHaveLength(HISTORY_LIMIT);
    expect(parseHistory('{bad')).toEqual([]);
    expect(parseHistory(JSON.stringify([{ at: 1 }, e('ok')]))).toEqual([e('ok')]);
  });
});
