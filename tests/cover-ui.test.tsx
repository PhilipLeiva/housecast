// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CoverPicker from '../components/CoverPicker';
import Thumb from '../components/Thumb';
import { artworkUrl, replaceCover } from '../lib/runner';
import { compareCover, largestCovers } from '../lib/coverLookup';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SONG = { artist: 'Band', title: 'Song', album: 'LP' };
const picture = (type = 'image/png', size = 10) => new File([new Uint8Array(size)], 'cover.png', { type });

describe('change cover', () => {
  it('is offered for audio files only', () => {
    const { container, rerender } = render(<CoverPicker {...SONG} file="a/song.mp3" onSaved={() => undefined} />);
    expect(screen.getByRole('button', { name: /Change cover/ })).toBeTruthy();
    rerender(<CoverPicker {...SONG} file="a/clip.mp4" onSaved={() => undefined} />);
    expect(container.textContent).toBe('');
  });

  it('sends the picture as it is and hands the new tags on', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ tags: { title: 'T' }, hasArtwork: true })),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<CoverPicker {...SONG} file="a/song.mp3" onSaved={onSaved} />);
    await user.upload(screen.getByLabelText('Cover picture'), picture());
    expect(fetchMock.mock.calls[0][0]).toBe('/api/artwork?path=a%2Fsong.mp3');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'image/png' } });
    expect(onSaved).toHaveBeenCalledWith({ tags: { title: 'T' }, hasArtwork: true });
    expect((await screen.findByRole('status')).textContent).toMatch(/Cover saved/);
  });

  it('refuses the wrong kind or size before sending, and shows what the container says', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ error: 'That picture could not be read. Try another JPEG or PNG.' }), { status: 422 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<CoverPicker {...SONG} file="a/song.mp3" onSaved={() => undefined} />);
    await user.upload(screen.getByLabelText('Cover picture'), picture('image/gif'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/JPEG or PNG/);
    await user.upload(screen.getByLabelText('Cover picture'), picture('image/png', 9 * 1024 * 1024));
    expect((await screen.findByRole('alert')).textContent).toMatch(/larger than 8 MB/);
    expect(fetchMock).not.toHaveBeenCalled();
    await user.upload(screen.getByLabelText('Cover picture'), picture());
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not be read/);
  });

  it('searches online and writes the chosen picture only once confirmed', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const found = (id: string, album: string) => ({ id, source: 'Apple', album, artist: 'Band', titleMatches: true, artistMatches: true });
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url === '/api/cover-lookup')
        return new Response(JSON.stringify({ candidates: [found('a1', 'LP'), found('b2', 'Gone')], unavailable: ['Deezer'] }));
      if (url.startsWith('/api/cover-size')) return new Response(JSON.stringify({ width: 1200, height: 1200 }));
      if (url.startsWith('/api/cover-image')) return new Response(new Blob(['x'], { type: 'image/jpeg' }));
      return new Response(JSON.stringify({ tags: {}, hasArtwork: true }));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<CoverPicker {...SONG} current={{ width: 600, height: 600 }} file="a/song.mp3" onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: /Change cover/ }));
    await user.click(screen.getByRole('button', { name: /Search online/ }));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual(SONG);
    expect(await screen.findByText(/Could not reach Deezer/)).toBeTruthy();
    // A thumbnail is asked for twice; a release with no picture after all then drops out.
    fireEvent.error(screen.getByRole('button', { name: /Cover of Gone/ }).querySelector('img')!);
    expect(
      screen
        .getByRole('button', { name: /Cover of Gone/ })
        .querySelector('img')!
        .getAttribute('src'),
    ).toMatch(/&retry=1$/);
    fireEvent.error(screen.getByRole('button', { name: /Cover of Gone/ }).querySelector('img')!);
    expect(screen.queryByRole('button', { name: /Cover of Gone/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: /Cover of LP/ }).title).toMatch(/^1200 × 1200 · LP by Band/));
    await user.click(screen.getByRole('button', { name: /Cover of LP/ }));
    expect(screen.getByText(/Current cover: 600 × 600/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Cover of LP.*1200 × 1200, Higher res/ })).toBeTruthy();
    // Only the search and the two sizes so far: nothing is written before it is confirmed.
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await user.click(screen.getByRole('button', { name: 'Use this cover' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Cover saved/);
    expect(fetchMock.mock.calls[3][0]).toBe('/api/cover-image?id=a1&size=full');
    expect(fetchMock.mock.calls[4][0]).toBe('/api/artwork?path=a%2Fsong.mp3');
    expect(onSaved).toHaveBeenCalledOnce();
  });
});

describe('comparing covers', () => {
  const size = (width: number, height = width) => ({ width, height });

  it('judges a result by what would be saved', () => {
    expect(compareCover(size(1000), size(600))).toBe('higher');
    expect(compareCover(size(600, 595), size(600))).toBe('same');
    expect(compareCover(size(500), size(600))).toBe('lower');
    // Saved at 1200 at most, so no gain over that.
    expect(compareCover(size(3000), size(1200))).toBe('same');
    expect(compareCover(size(3000), size(1500))).toBe('lower');
  });

  it('marks the largest results only when some are smaller', () => {
    expect([
      ...largestCovers([
        ['a', size(1200)],
        ['b', size(1000)],
        ['c', size(3000)],
      ]),
    ]).toEqual(['a', 'c']);
    expect(
      largestCovers([
        ['a', size(1000)],
        ['b', size(1000)],
      ]).size,
    ).toBe(0);
  });
});

describe('a replaced cover', () => {
  it('is fetched again by a list thumbnail, also one that had none', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ tags: {}, hasArtwork: true }))),
    );
    const { container } = render(<Thumb src={artworkUrl('a/bare.mp3')} />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    await act(async () => void (await replaceCover('a/bare.mp3', picture())));
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/api/artwork?path=a%2Fbare.mp3&v=1');
  });
});

describe('removing a cover', () => {
  it('asks first, then takes it out of the file', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ tags: {}, hasArtwork: false })));
    vi.stubGlobal('fetch', fetchMock);
    const { rerender } = render(<CoverPicker {...SONG} file="a/song.mp3" onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: /Change cover/ }));
    await user.click(screen.getByRole('button', { name: /Remove cover/ }));
    await user.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Remove cover/ }));
    await user.click(screen.getByRole('button', { name: 'Remove cover' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Cover removed/);
    expect(fetchMock.mock.calls[0]).toEqual(['/api/artwork?path=a%2Fsong.mp3', { method: 'DELETE' }]);
    expect(onSaved).toHaveBeenCalledWith({ tags: {}, hasArtwork: false });
    // A file with no cover has nothing to remove.
    rerender(<CoverPicker {...SONG} current={null} file="a/song.mp3" onSaved={onSaved} />);
    await user.click(screen.getByRole('button', { name: /Change cover/ }));
    expect(screen.queryByRole('button', { name: /Remove cover/ })).toBeNull();
  });
});
