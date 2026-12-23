// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import FileList from '../components/FileList';
import type { Player } from '../hooks/usePlayer';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const player = { current: undefined, play: vi.fn(), enqueue: vi.fn() } as unknown as Player;
const files = [
  { path: 'a/one.mp3', size: 1_048_576, modified: 2 },
  { path: 'two.mp3', size: 2_097_152, modified: 1 },
];

describe('deleting a downloaded file', () => {
  it('asks first, says where it goes, and only then moves it', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn(async () => null);
    render(<FileList files={files} player={player} onDelete={onDelete} />);
    await user.click(screen.getByRole('button', { name: 'Delete a/one.mp3' }));
    expect(onDelete).not.toHaveBeenCalled();
    const confirm = screen.getByRole('group', { name: /Confirm deleting one\.mp3/ });
    expect(confirm.textContent).toMatch(/\.trash/);
    await user.click(within(confirm).getByRole('button', { name: 'Keep it' }));
    expect(screen.queryByRole('group', { name: /Confirm deleting/ })).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete a/one.mp3' }));
    await user.click(screen.getByRole('button', { name: 'Move to trash' }));
    expect(onDelete).toHaveBeenCalledWith('a/one.mp3');
    expect(screen.queryByRole('group', { name: /Confirm deleting/ })).toBeNull();
  });

  it('shows why a file could not be moved, and has no delete button without the handler', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <FileList files={files} player={player} onDelete={async () => 'This file is being saved. Try again in a moment.'} />,
    );
    await user.click(screen.getByRole('button', { name: 'Delete two.mp3' }));
    await user.click(screen.getByRole('button', { name: 'Move to trash' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/being saved/);
    rerender(<FileList files={files} player={player} />);
    expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
  });
});

describe('names in the downloads list', () => {
  it('shows artist and title from the tags, else the title, else the file name', async () => {
    const tags: Record<string, object> = {
      'x/abc.mp3': { artist: 'Band', title: 'Song' },
      'x/def.mp3': { title: 'Only a title' },
      'x/ghi.mp3': { artist: 'Band', title: 'band - Again' },
      'x/jkl.mp3': { artist: 'No title' },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const path = new URL(url, 'http://app').searchParams.get('path')!;
        return { ok: true, status: 200, json: async () => ({ tags: tags[path] ?? {}, hasArtwork: false }) };
      }),
    );
    const list = ['abc', 'def', 'ghi', 'jkl'].map((n) => ({ path: `x/${n}.mp3`, size: 1, modified: 0 }));
    render(<FileList files={list} player={player} />);
    const row = (n: string) => screen.getByRole('button', { name: `Play x/${n}.mp3` });
    await waitFor(() => expect(row('abc').textContent).toContain('Band – Song'));
    await waitFor(() => expect(row('def').textContent).toContain('Only a title'));
    await waitFor(() => expect(row('ghi').textContent).toContain('band - Again'));
    expect(row('ghi').textContent).not.toContain('Band – ');
    expect(row('jkl').textContent).toContain('jkl.mp3');
    // The file name stays in reach on hover.
    expect(row('abc').title).toBe('x/abc.mp3');
  });
});
