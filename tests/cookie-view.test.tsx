// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CookieFile, { ago } from '../plugins/download/page/CookieFile';
import { parseCookies } from '../plugins/download/server/cookie-view';

const FILE = [
  '# Netscape HTTP Cookie File',
  '',
  '.youtube.com\tTRUE\t/\tTRUE\t1893456000\tSID\tabcdef123456',
  '#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t0\t__Secure-1PSID\tzz',
  'broken line',
].join('\r\n');

describe('parseCookies', () => {
  it('reads cookies, flags and expiry, and never keeps a whole value', () => {
    const { cookies, skipped } = parseCookies(FILE);
    expect(skipped).toBe(1);
    expect(cookies).toHaveLength(2);
    const sid = cookies.find((c) => c.name === 'SID')!;
    expect(sid).toMatchObject({ domain: '.youtube.com', secure: true, httpOnly: false, expires: 1893456000, length: 12, preview: 'abc…' });
    expect(JSON.stringify(cookies)).not.toContain('abcdef123456');
    expect(cookies.find((c) => c.name === '__Secure-1PSID')).toMatchObject({ httpOnly: true, expires: 0, preview: 'zz' });
  });
});

describe('ago', () => {
  it('says how long ago in plain words', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(ago('2026-12-21T11:59:30Z', now)).toBe('just now');
    expect(ago('2026-12-21T10:00:00Z', now)).toBe('2 hours ago');
    expect(ago('2026-12-18T12:00:00Z', now)).toBe('3 days ago');
  });
});

describe('CookieFile', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              present: true,
              path: '/cookies/cookies.txt',
              modified: new Date(Date.now() - 20 * 3_600_000).toISOString(),
              size: 99,
              skipped: 0,
              cookies: [{ domain: '.youtube.com', name: 'SID', expires: 1, secure: true, httpOnly: false, preview: 'abc…', length: 12 }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('loads when opened, lists cookies, and warns about an old file and expired cookies', async () => {
    render(<CookieFile />);
    await userEvent.click(screen.getByText('Cookie file the container uses'));
    expect(await screen.findByText('SID')).toBeTruthy();
    expect(screen.getAllByText(/20 hours ago/).length).toBeGreaterThan(0);
    expect(screen.getByText(/is the refresh task running/)).toBeTruthy();
    expect(screen.getByText(/1 already expired/)).toBeTruthy();
    expect(screen.queryByText(/abcdef/)).toBeNull();
  });
});
