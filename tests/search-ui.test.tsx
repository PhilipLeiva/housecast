// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import HistoryPanel from '../components/HistoryPanel';
import OnAir from '../components/OnAir';
import PlaylistSection from '../components/PlaylistSection';
import QueueList from '../components/QueueList';
import type { Player } from '../hooks/usePlayer';
import type { PlaylistStore } from '../hooks/usePlaylists';
import type { StreamStatus } from '../lib/runner';
import { searchNote } from '../lib/search';

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const file = (path: string) => ({ path, size: 1, modified: 1 });
const TAGS: Record<string, object> = { 'a1.mp3': { artist: 'Beyoncé', title: 'Halo' }, 'b2.mp3': { title: 'Other' } };

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const at = new URL(url, 'http://app');
      if (at.pathname === '/api/health') return json({ ok: true, loggedIn: true, authRequired: false, downloadDir: '/downloads' });
      if (at.pathname === '/api/files') return json([file('a1.mp3'), file('b2.mp3')]);
      if (at.pathname === '/api/playlists') return json({ playlists: [], rev: 0 });
      if (at.pathname === '/api/jobs') return json([]);
      if (at.pathname === '/api/tags') return json({ tags: TAGS[at.searchParams.get('path')!] ?? {}, hasArtwork: false });
      return new Response('{}', { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('searching', () => {
  it('finds a library file by the artist in its tags, without accents, and clears', async () => {
    render(<App />);
    await screen.findByText('Container connected');
    await userEvent.click(screen.getByRole('button', { name: 'Library' }));
    const box = await screen.findByLabelText('Search the library');
    await userEvent.type(box, 'beyonce halo');
    expect(await screen.findByText('1 of 2 files.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play b2.mp3' })).toBeNull();
    await userEvent.type(box, 'zzz');
    expect(screen.getByText('No file matches.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('button', { name: 'Play b2.mp3' })).toBeTruthy();
  });

  it('plays what a playlist search shows, and does not offer to reorder it', async () => {
    const play = vi.fn();
    const player = { current: undefined, play } as unknown as Player;
    const store = {
      available: true,
      playlists: [{ id: 'p', name: 'Mix', items: ['one.mp3', 'two.mp3', 'three.mp3'] }],
      apply: vi.fn(),
    } as unknown as PlaylistStore;
    render(<PlaylistSection files={['one.mp3', 'two.mp3', 'three.mp3'].map(file)} player={player} store={store} />);
    await userEvent.click(screen.getByRole('button', { name: /^Mix/ }));
    await userEvent.type(screen.getByLabelText('Search Mix'), 't');
    expect(screen.queryByTitle('one.mp3')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move two up in Mix' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Play the files found in Mix' }));
    expect(play.mock.calls[0][0].map((t: { file: string }) => t.file)).toEqual(['two.mp3', 'three.mp3']);
  });

  it('narrows the queue and still acts on the right place in it', async () => {
    const onPlay = vi.fn();
    const tracks = ['Alpha', 'Beta', 'Gamma'].map((title, i) => ({ id: `${i}`, title, src: '', video: false }));
    render(
      <QueueList
        queue={{ tracks, index: 0, unshuffled: null }}
        playing
        onPlay={onPlay}
        onMove={vi.fn()}
        onRemove={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    await userEvent.type(screen.getByLabelText('Search the queue'), 'gam');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Move Gamma up' })).toBeNull();
    await userEvent.click(screen.getByText('Gamma'));
    expect(onPlay).toHaveBeenCalledWith(2);
  });

  it('says how much was found', () => {
    expect(searchNote(1, 1, 'file', false)).toBe('1 of 1 file.');
    expect(searchNote(0, 9, 'file', true)).toBe('No file matches so far. Still reading titles.');
  });
});

describe('searching history and the show', () => {
  const link = (title: string, at: number) => ({
    at,
    url: `https://example.com/${at}`,
    command: 'yt-dlp',
    via: 'copy' as const,
    info: { title },
  });

  it('narrows History and does not offer to clear it meanwhile', async () => {
    const nothing = vi.fn();
    render(
      <HistoryPanel
        history={[link('Halo', 1), link('Night Drive', 2)]}
        where="browser"
        keep
        onUse={nothing}
        onPin={nothing}
        onRemove={nothing}
        onClear={nothing}
      />,
    );
    await userEvent.type(screen.getByLabelText('Search history'), 'night');
    expect(screen.queryByText('Halo')).toBeNull();
    expect(screen.getByText('1 of 2 rows.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear history' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByText('Halo')).toBeTruthy();
  });

  it('finds a track of the show by its tags and plays it', async () => {
    const send = vi.fn(async () => {});
    const status = { live: true, playlistId: 'p', item: 'b2.mp3', title: 'Other', index: 1, count: 2, listeners: 0, next: [] };
    render(
      <OnAir
        status={status as unknown as StreamStatus}
        playlists={[{ id: 'p', name: 'Mix', items: ['a1.mp3', 'b2.mp3'] }]}
        problem=""
        send={send}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Choose track' }));
    await userEvent.type(screen.getByLabelText('Search tracks'), 'halo');
    expect(await screen.findByText('1 of 2 tracks.')).toBeTruthy();
    await userEvent.click(screen.getByTitle('a1.mp3'));
    expect(send).toHaveBeenCalledWith({ action: 'jump', item: 'a1.mp3' });
  });
});
