// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './fixtures/page';
import AddTracks from '../components/AddTracks';
import FileList from '../components/FileList';
import QueueList from '../components/QueueList';
import type { Player } from '../hooks/usePlayer';

const json = (body: unknown, headers: Record<string, string> = {}, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const file = (path: string, modified = 1) => ({ path, size: 1, modified });

/** A container with these files; `answer` can stand in for the list. */
const serve = (files: { path: string }[], answer?: () => Response) => {
  let listed = files;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/health') return json({ ok: true, loggedIn: true, authRequired: false, downloadDir: '/downloads' });
      if (url === '/api/files') return answer?.() ?? json(listed);
      if (url === '/api/playlists') return json({ playlists: [], rev: 0 });
      if (url === '/api/jobs') return json([]);
      if (url.startsWith('/api/file?') && init?.method === 'DELETE') {
        const path = new URL(url, 'http://app').searchParams.get('path');
        listed = listed.filter((f) => f.path !== path);
        return json({ moved: '.trash/x', removedFromPlaylists: 0 });
      }
      return new Response('{}', { status: 404 });
    }),
  );
};
const openLibrary = async () => {
  render(<App />);
  await screen.findByText('Container connected');
  await userEvent.click(screen.getByRole('button', { name: 'Library' }));
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the Library tab', () => {
  it('lists the files, which the Download tab no longer does, and drops a deleted one', async () => {
    serve([file('one.mp3'), file('two.mp3')]);
    render(<App />);
    await screen.findByText(/Saves to/);
    expect(screen.queryByRole('button', { name: 'Play one.mp3' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Library' }));
    expect(await screen.findByRole('button', { name: 'Play one.mp3' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Library 2' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Delete one.mp3' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move to trash' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Library 1' })).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Play one.mp3' })).toBeNull();
  });

  it('says when there are more files than it lists', async () => {
    serve([], () => json([file('one.mp3'), file('two.mp3')], { 'X-Total-Count': '7000' }));
    await openLibrary();
    expect(await screen.findByText(/Showing the newest 2 of 7.000 files/)).toBeTruthy();
  });

  it('leads to the Download tab while it is empty', async () => {
    serve([]);
    await openLibrary();
    await userEvent.click(await screen.findByRole('button', { name: 'Go to Download' }));
    expect(screen.getByLabelText('Media URL')).toBeTruthy();
  });

  it('does not call a library empty that could not be read', async () => {
    let broken = true;
    serve([], () => (broken ? json({ error: 'x' }, {}, 500) : json([file('one.mp3')])));
    await openLibrary();
    const alert = await screen.findByRole('alert');
    expect(screen.queryByText('Your library is empty')).toBeNull();
    broken = false;
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Play one.mp3' })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a long queue', () => {
  it('draws the rows around the playing one, and still acts on the right one', async () => {
    const [onPlay, onRemove] = [vi.fn(), vi.fn()];
    const tracks = Array.from({ length: 3000 }, (_, i) => ({ id: `t${i}`, title: `Track ${i}`, src: '', video: false }));
    render(
      <QueueList
        queue={{ tracks, index: 2000, unshuffled: null }}
        playing
        onPlay={onPlay}
        onMove={vi.fn()}
        onRemove={onRemove}
        onClear={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('listitem').length).toBeLessThan(100);
    const row = screen.getByText('Track 2000').closest('li')!;
    expect(row.getAttribute('aria-posinset')).toBe('2001');
    await userEvent.click(screen.getByText('Track 2003'));
    expect(onPlay).toHaveBeenCalledWith(2003);
    await userEvent.click(screen.getByRole('button', { name: 'Remove Track 1999 from queue' }));
    expect(onRemove).toHaveBeenCalledWith(1999);
  });
});

describe('a long file list', () => {
  it('is drawn in parts when adding to a playlist, where a search reaches all of it', async () => {
    const files = Array.from({ length: 400 }, (_, i) => file(`${i}.mp3`));
    render(
      <AddTracks
        playlist={{ id: 'a', name: 'A', items: [] }}
        files={files}
        cutOff={false}
        tagged={false}
        onAdd={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('checkbox')).toHaveLength(100);
    await userEvent.type(screen.getByLabelText('Search files'), '399');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  });

  it('draws a part of it at first, and plays all of it', async () => {
    const play = vi.fn();
    const player = { current: undefined, play, enqueue: vi.fn() } as unknown as Player;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ tags: {}, hasArtwork: false })),
    );
    render(<FileList files={Array.from({ length: 250 }, (_, i) => file(`${i}.mp3`))} player={player} />);
    const rows = () => screen.getAllByRole('listitem').length;
    expect(rows()).toBe(100);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(rows()).toBe(200);
    await userEvent.click(screen.getByRole('button', { name: 'Play 3.mp3' }));
    expect(play.mock.calls[0][0]).toHaveLength(250);
    expect(play.mock.calls[0][1]).toBe(3);
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect(rows()).toBe(250);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });
});
