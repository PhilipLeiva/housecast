// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './fixtures/page';
import { pace } from '../hooks/useBatchLookup';
import { changesFrom, isComplete, sureMatch } from '../lib/batch';
import type { Candidate } from '../lib/lookup';
import type { Tags } from '../lib/tags';

const candidate = (tags: Tags, sure = true): Candidate => ({ source: 'Deezer', tags, titleMatches: true, artistMatches: sure });

describe('what a batch would write', () => {
  const found = { title: 'Other', artist: 'Band', album: 'LP', genre: 'Pop', date: '2010', track: '3/9', label: 'Records' };

  it('fills empty fields only, and never the title or artist', () => {
    expect(changesFrom('a.mp3', { genre: 'Rock' }, found, false)).toEqual({ album: 'LP', date: '2010', track: '3/9', label: 'Records' });
  });
  it('does not mix in what is only true of another album', () => {
    expect(changesFrom('a.mp3', { album: 'Best Of' }, found, false)).toEqual({ genre: 'Pop' });
    expect(changesFrom('a.mp3', { album: 'Best Of', date: '2010-02-05' }, found, true)).toEqual({
      album: 'LP',
      genre: 'Pop',
      track: '3/9',
      label: 'Records',
    });
  });
  it('leaves out what the kind of file cannot keep', () => {
    expect(changesFrom('a.m4a', {}, found, false)).not.toHaveProperty('label');
    expect(isComplete('a.mp3', { album: 'LP', genre: 'Pop', date: '2010' })).toBe(true);
    expect(isComplete('a.mp3', { album: 'LP', date: '2010' })).toBe(false);
  });
  it('offers only a match on title and artist, on the named album when it can', () => {
    const all = [candidate({ album: 'Wrong' }, false), candidate({ album: 'Single' }), candidate({ album: 'LP' })];
    expect(sureMatch({ album: 'LP' }, all)?.tags.album).toBe('LP');
    expect(sureMatch({}, all)?.tags.album).toBe('Single');
    expect(sureMatch({}, [all[0]])).toBeUndefined();
  });
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('Look up tags on the Library tab', () => {
  const tags: Record<string, Tags> = {
    'done.mp3': { title: 'Done', artist: 'Band', album: 'LP', genre: 'Pop', date: '2001' },
    'new.mp3': { title: 'New', artist: 'Band' },
    'odd.mp3': { title: 'Odd', artist: 'Band' },
  };
  const written: [string, Tags][] = [];
  let busy = true;

  beforeEach(() => {
    localStorage.clear();
    Object.assign(pace, { gap: 0, busy: 0 });
    written.length = 0;
    busy = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/health') return json({ ok: true, loggedIn: true, authRequired: false, downloadDir: '/downloads' });
        if (url === '/api/files') return json(Object.keys(tags).map((path) => ({ path, size: 1, modified: 1 })));
        if (url === '/api/playlists') return json({ playlists: [], rev: 0 });
        if (url.startsWith('/api/tags')) {
          const path = new URL(url, 'http://app').searchParams.get('path')!;
          if (init?.method === 'POST') written.push([path, JSON.parse(String(init.body)).tags]);
          return json({ tags: tags[path], hasArtwork: false });
        }
        if (url === '/api/lookup') {
          // Turned away once: the run waits and asks again.
          if (busy) {
            busy = false;
            return json({ error: 'Too many lookups. Wait a minute.' }, 429);
          }
          const { title } = JSON.parse(String(init!.body));
          return json({ candidates: [candidate({ title, album: 'Found', genre: 'Jazz' }, title === 'New')], unavailable: [] });
        }
        return new Response('{}', { status: 404 });
      }),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('proposes changes for sure matches and writes only what was approved', async () => {
    render(<App />);
    await screen.findByText('Container connected');
    await userEvent.click(screen.getByRole('button', { name: 'Library' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Look up tags' }));
    await userEvent.click(screen.getByRole('button', { name: 'Look up 3 tracks' }));
    const changes = await screen.findByRole('list', { name: 'Changes to save' });
    expect(within(changes).getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByText(/New tags for 1 track\. 1 track skipped as complete\./)).toBeTruthy();
    expect(screen.getByText('1 track without a sure match')).toBeTruthy();
    expect(written).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Save 1 track' }));
    expect(await screen.findByText('Saved 1 track.')).toBeTruthy();
    expect(written).toEqual([['new.mp3', { album: 'Found', genre: 'Jazz' }]]);
  });
});
