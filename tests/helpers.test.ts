import { describe, expect, it } from 'vitest';
import { bookmarkletFor } from '../lib/incoming';
import { keptFiles, needsLoginHint, parseProgress, runStage, ytDlpAgeDays } from '../lib/progress';
import { isMusicLink, looksLikePlaylist } from '../lib/args';
import { MAX_BATCH_URLS, parseUrlList } from '../lib/urls';

describe('parseProgress', () => {
  it('reads percent, speed and ETA', () => {
    expect(parseProgress('[download]  42.3% of ~ 5.00MiB at 1.20MiB/s ETA 00:03')).toEqual({
      percent: 42.3,
      speed: '1.20MiB/s',
      eta: '00:03',
    });
    expect(parseProgress('[download] 100% of 5.00MiB in 00:04 at 1.2MiB/s')).toMatchObject({ percent: 100 });
  });
  it('ignores other lines', () => {
    expect(parseProgress('[youtube] Extracting URL')).toBeNull();
    expect(parseProgress('[download] 250% of')).toBeNull();
  });
});

describe('runStage', () => {
  const head = [
    '[youtube] Extracting URL: https://music.youtube.com/watch?v=M-xWW5h1uF8',
    '[info] M-xWW5h1uF8: Downloading 1 format(s): 399+251',
  ];
  const part1 = [
    '[download] Sleeping 8.96 seconds ...',
    '[download] Destination: /downloads/a.f399.mp4',
    '[download]  50.0% of 2.81MiB at 3.01MiB/s ETA 00:01',
  ];
  it('says nothing before the log starts, then that it is looking up the link', () => {
    expect(runStage([])).toBeNull();
    expect(runStage(head.slice(0, 1))).toEqual({ label: 'Looking up the link' });
  });
  it('names the pacing wait without a percent', () => {
    expect(runStage([...head, part1[0]])).toEqual({ label: 'Waiting 9 s, so the site does not block us' });
  });
  it('counts the video and audio as parts of one bar', () => {
    expect(runStage([...head, ...part1])).toEqual({ label: 'Downloading part 1 of 2', percent: 25, speed: '3.01MiB/s', eta: '00:01' });
    const part2 = ['[download] Destination: /downloads/a.f251.webm', '[download] 100.0% of 3.50MiB at 24.40MiB/s ETA 00:00'];
    expect(runStage([...head, ...part1, ...part2])).toMatchObject({ label: 'Downloading part 2 of 2', percent: 100 });
  });
  it('names the steps after the download', () => {
    expect(runStage([...head, ...part1, '[Merger] Merging formats into "a.mkv"'])).toEqual({ label: 'Joining video and audio' });
    expect(runStage([...head, ...part1, '[EmbedThumbnail] ffmpeg: Adding thumbnail'])).toEqual({ label: 'Adding the cover picture' });
    expect(runStage([...head, ...part1, '[ExtractAudio] Destination: a.mp3'])).toEqual({ label: 'Converting the audio' });
  });
  it('prefixes the playlist item', () => {
    const lines = [
      '[download] Downloading item 3 of 10',
      '[info] x: Downloading 1 format(s): 251',
      '[download] Destination: a.webm',
      '[download]  40.0% of 1MiB',
    ];
    expect(runStage(lines)).toMatchObject({ label: 'Item 3 of 10 · Downloading', percent: 40 });
  });
});

describe('isMusicLink', () => {
  it('knows YouTube Music links only', () => {
    expect(isMusicLink(' https://music.youtube.com/watch?v=M-xWW5h1uF8 ')).toBe(true);
    expect(isMusicLink('https://www.youtube.com/watch?v=M-xWW5h1uF8')).toBe(false);
    expect(isMusicLink('not a link')).toBe(false);
  });
});

describe('ytDlpAgeDays', () => {
  it('counts days since the release date in the version', () => {
    expect(ytDlpAgeDays('2026.12.01', new Date('2026-12-11T12:00:00Z'))).toBe(10);
    expect(ytDlpAgeDays('nightly', new Date())).toBeNull();
    expect(ytDlpAgeDays(null)).toBeNull();
  });
});

describe('looksLikePlaylist', () => {
  const o = { stripUrlParams: true, playlistMode: 'default' as const, playlistItems: '' };
  it('flags playlist pages but not a video that happens to carry a list', () => {
    expect(looksLikePlaylist('https://www.youtube.com/playlist?list=PL1', o)).toBe(true);
    expect(looksLikePlaylist('https://www.youtube.com/watch?v=a&list=PL1', o)).toBe(false);
    expect(looksLikePlaylist('https://www.youtube.com/watch?v=a&list=PL1', { ...o, stripUrlParams: false })).toBe(true); // yt-dlp takes the list
    expect(looksLikePlaylist('https://soundcloud.com/artist/sets/mix', o)).toBe(true);
    expect(looksLikePlaylist('https://example.com/video/1', o)).toBe(false);
  });
  it('respects the playlist options', () => {
    const list = 'https://www.youtube.com/playlist?list=PL1';
    expect(looksLikePlaylist(list, { ...o, playlistMode: 'single' })).toBe(false);
    expect(looksLikePlaylist(list, { ...o, playlistItems: '1-3' })).toBe(false);
    expect(looksLikePlaylist('https://example.com/v', { ...o, playlistMode: 'playlist' })).toBe(true);
    expect(looksLikePlaylist('not a url', o)).toBe(false);
  });
});

describe('parseUrlList', () => {
  it('keeps unique http(s) links, counts the rest, and caps the length', () => {
    const r = parseUrlList('https://a.b/1\nhttps://a.b/1\nftp://x.y\njunk, https://c.d/2');
    expect(r.urls).toEqual(['https://a.b/1', 'https://c.d/2']);
    expect(r.ignored).toBe(3);
    const many = Array.from({ length: MAX_BATCH_URLS + 3 }, (_, i) => `https://a.b/${i}`).join('\n');
    const m = parseUrlList(many);
    expect(m.urls).toHaveLength(MAX_BATCH_URLS);
    expect(m.truncated).toBe(true);
  });
});

describe('listener page', () => {
  it('has a policy that allows exactly its own style and script, and nothing from outside', async () => {
    const { createHash } = await import('node:crypto');
    const { LISTENER_PAGE, LISTENER_PAGE_CSP } = await import('../server/listener-page.ts');
    const hash = (s: string) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
    const inline = (tag: string) => new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(LISTENER_PAGE)![1];
    expect(LISTENER_PAGE_CSP).toContain(`script-src ${hash(inline('script'))}`);
    expect(LISTENER_PAGE_CSP).toContain(`style-src ${hash(inline('style'))}`);
    expect(LISTENER_PAGE_CSP).toContain("default-src 'none'");
    const own = LISTENER_PAGE.replace(/<link [^>]*href="\/listen\/icon\.(svg|png)"[^>]*>/g, ''); // its own icon
    expect(own).not.toMatch(/<(script|link|img|iframe)[^>]+(src|href)=/);
  });
});

describe('keptFiles', () => {
  const kept = '[download] /downloads/Mix/A (live).mp3 has already been downloaded';
  it('is true only when every file of the run was there before', () => {
    expect(keptFiles([kept], ['Mix/A (live).mp3'])).toHaveLength(1);
    expect(keptFiles([kept], ['Mix/A (live).mp3', 'B.mp3'])).toEqual(['Mix/A (live).mp3']);
    expect(keptFiles([kept], [])).toEqual([]);
    expect(keptFiles(['[download] Destination: /downloads/B.mp3'], ['B.mp3'])).toEqual([]);
  });

  it('is not fooled by a leftover part that was then converted, or by a longer name', () => {
    expect(keptFiles(['[download] /downloads/B.webm has already been downloaded'], ['B.mp3'])).toEqual([]);
    expect(keptFiles(['[download] /downloads/My B.mp3 has already been downloaded'], ['B.mp3'])).toEqual([]);
  });
});

describe('needsLoginHint', () => {
  it('detects unavailable and login-gated errors', () => {
    expect(needsLoginHint(['[youtube] x: Downloading webpage', 'ERROR: [youtube] x: Video unavailable. This video is not available'])).toBe(
      true,
    );
    expect(needsLoginHint(["ERROR: [youtube] x: Sign in to confirm you're not a bot"])).toBe(true);
  });
  it('ignores other output', () => {
    expect(needsLoginHint(['[download] 50% of 3MiB', 'ERROR: unable to write file'])).toBe(false);
  });
});

describe('bookmarkletFor', () => {
  it('opens the app with the encoded page address', () => {
    const code = bookmarkletFor('http://localhost:8080');
    expect(code).toBe(
      "javascript:(()=>{window.open(\"http://localhost:8080\"+'/#url='+encodeURIComponent(location.href),'_blank','noopener')})()",
    );
  });
});
