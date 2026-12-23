// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COPY_FEEDBACK_MS } from '../components/CopyButton';
import LiveStation from '../components/LiveStation';
import type { Station } from '../hooks/useStation';
import type { StreamHealth } from '../lib/runner';

const station: Station = {
  status: {
    live: false,
    publicUrl: 'https://radio.example.com',
    port: 8002,
    pagePath: '/listen/abc/',
    path: '/abc/live.mp3',
    next: [],
  } as unknown as Station['status'],
  error: '',
  send: vi.fn(),
};

const stubClipboard = (writeText?: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText && { writeText } });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  stubClipboard();
});

const click = async (name: RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};
const said = () =>
  screen
    .getAllByRole('status')
    .map((el) => el.textContent)
    .join('');

describe('crossfade', () => {
  it('is off at first, and one press sets it, on air or not', async () => {
    const status = { ...station.status!, crossfade: 0 };
    const view = render(<LiveStation station={{ ...station, status }} playlists={[]} />);
    const off = screen.getByRole('radio', { name: 'Off' }) as HTMLInputElement;
    expect(off.checked).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: '6 s of crossfade' }));
    });
    expect(station.send).toHaveBeenCalledWith({ action: 'crossfade', seconds: 6 });
    view.rerender(<LiveStation station={{ ...station, status: { ...status, live: true, crossfade: 6 } }} playlists={[]} />);
    expect((screen.getByRole('radio', { name: '6 s of crossfade' }) as HTMLInputElement).checked).toBe(true);
  });
});

describe('stream health', () => {
  const show = (health: StreamHealth) => {
    const status = { ...station.status!, live: true, name: 'Mix', title: 'Song', health };
    render(<LiveStation station={{ ...station, status }} playlists={[]} />);
  };
  const levels = [
    { name: 'High', listeners: 2 },
    { name: 'Medium', listeners: 0 },
    { name: 'Low', listeners: 1 },
  ];

  it('says that all is well, and who listens on a lower quality', () => {
    show({ state: 'good', ahead: 7.6, problems: [], levels });
    expect(said()).toBe('Stream is healthy'); // without the seconds, which would be read out again and again
    expect(screen.getByText(/8 s in hand/)).toBeTruthy();
    expect(screen.getByText(/1 on Low/).textContent).not.toMatch(/High|Medium/);
    expect(screen.queryByText(/problem/i)).toBeNull();
  });

  it('warns while it reconnects and lists what went wrong', () => {
    const problems = [
      { text: 'Lost the connection to the streaming server', times: 2, ago: 20 },
      { text: 'Skipped a file that hung: a.mp3', times: 1, ago: 600 },
    ];
    show({ state: 'down', ahead: null, problems, levels: [] });
    expect(said()).toMatch(/^Reconnecting/);
    expect(screen.queryByText(/in hand/)).toBeNull();
    expect(screen.getByText(/Last problem: Lost the connection/).textContent).toMatch(/just now/);
    const items = screen.getByRole('list', { name: /problems/i, hidden: true }).textContent;
    expect(items).toMatch(/2 times/);
    expect(items).toMatch(/a\.mp3 · 10 min ago/);
  });
});

describe('licence notice', () => {
  it.each([false, true])('tells the host that licences are theirs and the link is for invited people (live: %s)', (live) => {
    const status = { ...station.status!, live, name: 'Mix', title: 'Song' };
    render(<LiveStation station={{ ...station, status }} playlists={[]} />);
    const notice = screen.getByRole('note', { name: /music licences/i }).textContent;
    expect(notice).toMatch(/licences are up to you/);
    expect(notice).toMatch(/only to people you invite/);
    expect(notice).toMatch(/do not post or list it publicly/);
  });
});

describe('listen link', () => {
  it('opens the listener page in a new tab', () => {
    render(<LiveStation station={station} playlists={[]} />);
    const link = screen.getByRole('link', { name: /open listener page/i });
    expect(link.getAttribute('href')).toBe('https://radio.example.com/listen/abc/');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('confirms the copy on the button that was pressed, then goes back', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    render(<LiveStation station={station} playlists={[]} />);
    await click(/^copy link$/i);
    expect(writeText).toHaveBeenCalledWith('https://radio.example.com/listen/abc/');
    expect(said()).toBe('Listen link copied');
    expect(screen.getByRole('button', { name: /^copied$/i })).toBeTruthy();
    expect(screen.getByText('Copy audio link')).toBeTruthy();
    act(() => vi.advanceTimersByTime(COPY_FEEDBACK_MS));
    expect(said()).toBe('');
    expect(screen.getByRole('button', { name: /^copy link$/i })).toBeTruthy();
  });

  it('says when nothing was copied, as on a plain http address with no clipboard', async () => {
    stubClipboard();
    render(<LiveStation station={station} playlists={[]} />);
    fireEvent.click(screen.getByText('Link options'));
    await click(/copy audio link/i);
    expect(said()).toMatch(/could not copy/i);
    expect(screen.getByRole('button', { name: /not copied/i })).toBeTruthy();
  });

  it('asks before it makes a new link, then points at the new one', async () => {
    const send = vi.fn();
    const status = { ...station.status!, live: true, name: 'Mix', title: 'Song', listeners: 3 };
    const view = render(<LiveStation station={{ ...station, status, send }} playlists={[]} />);
    fireEvent.click(screen.getByText('Link options'));
    await click(/^new link$/i);
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Confirm a new link' }).textContent).toMatch(/cuts off all 3 people/);
    await click(/^keep this one$/i);
    expect(screen.queryByRole('group', { name: 'Confirm a new link' })).toBeNull();

    await click(/^new link$/i);
    await click(/^make a new link$/i);
    expect(send).toHaveBeenCalledWith({ action: 'newLink' });
    expect(screen.queryByText(/This is the new link/)).toBeNull(); // not before there is one
    view.rerender(<LiveStation station={{ ...station, status: { ...status, pagePath: '/listen/new/' }, send }} playlists={[]} />);
    expect(screen.getByText(/This is the new link/)).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Confirm a new link' })).toBeNull();
    const field = screen.getByRole('textbox', { name: 'Listen link' }) as HTMLInputElement;
    expect([field.value, document.activeElement]).toEqual(['https://radio.example.com/listen/new/', field]);
  });

  it('offers the share sheet where the browser has one, and says when the link works on this computer only', async () => {
    const view = render(<LiveStation station={station} playlists={[]} />);
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull();
    expect(screen.queryByText(/this computer only/)).toBeNull();
    view.unmount();
    const share = vi.fn(() => Promise.reject(new Error('closed')));
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    try {
      render(<LiveStation station={{ ...station, status: { ...station.status!, publicUrl: null } }} playlists={[]} />);
      await click(/^share$/i);
      expect(share).toHaveBeenCalledWith({ url: expect.stringMatching(/:8002\/listen\/abc\/$/) });
      expect(screen.getByText(/this computer only/)).toBeTruthy();
    } finally {
      delete (navigator as { share?: unknown }).share;
    }
  });
});

describe('going live', () => {
  const playlists = [
    { id: 'empty', name: 'Empty', items: [] },
    { id: 'a', name: 'Evening', items: ['one.mp3'] },
    { id: 'b', name: 'Road trip', items: ['two.mp3'] },
  ];

  it('starts the chosen playlist from one button, offering only playlists with songs', async () => {
    const send = vi.fn();
    render(<LiveStation station={{ ...station, send }} playlists={playlists} />);
    const picker = screen.getByRole('combobox', { name: 'Playlist to play' }) as HTMLSelectElement;
    expect([...picker.options].map((o) => o.textContent)).toEqual(['Evening', 'Road trip']);
    fireEvent.change(picker, { target: { value: 'b' } });
    await click(/^go live$/i);
    expect(send).toHaveBeenCalledWith({ action: 'start', playlistId: 'b' });
  });

  it('says what to do first when no playlist has songs', () => {
    render(<LiveStation station={station} playlists={[playlists[0]]} />);
    expect(screen.queryByRole('button', { name: /^go live$/i })).toBeNull();
    expect(screen.getByText(/Make a playlist below/)).toBeTruthy();
  });

  it('shows what is on air with Skip and Stop instead', () => {
    const status = { ...station.status!, live: true, name: 'Radio', title: 'Song', index: 0, count: 3, listeners: 2 };
    render(<LiveStation station={{ ...station, status }} playlists={playlists} />);
    expect(screen.getByRole('heading', { name: 'Song' })).toBeTruthy();
    expect(screen.getByText('1 of 3')).toBeTruthy(); // without the name "Radio", which says nothing
    expect(screen.getByText('2 listening')).toBeTruthy();
    expect(screen.getByRole('button', { name: /stop stream/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^go live$/i })).toBeNull();
  });
});

describe('the track on air', () => {
  const next = [{ title: 'Later', artist: 'Bo', item: 'a/later song.mp3' }];
  const on = { ...station.status!, live: true, name: 'Mix', title: 'Song', artist: 'Ann', item: 'a/song.mp3', next };
  const show = (part: object) => render(<LiveStation station={{ ...station, status: { ...on, ...part } }} playlists={[]} />);
  const bar = () => screen.getByRole('progressbar', { name: 'Time in the track' });

  it('shows its artist and cover, and what is next with a cover each', () => {
    const { container } = show({});
    expect(screen.getByText('Ann')).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Up next' }).textContent).toBe('LaterBo');
    const covers = [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(covers).toEqual(['/api/artwork?path=a%2Fsong.mp3', '/api/artwork?path=a%2Flater%20song.mp3']);
  });

  it('counts the time on between two answers, up to the end of the track', () => {
    show({ elapsed: 58, length: 60 });
    expect(bar().getAttribute('aria-valuetext')).toBe('0:58 of 1:00');
    act(() => vi.advanceTimersByTime(1000));
    expect(bar().getAttribute('aria-valuetext')).toBe('0:59 of 1:00');
    act(() => vi.advanceTimersByTime(9000));
    expect(bar().getAttribute('aria-valuetext')).toBe('1:00 of 1:00');
  });

  it('says so while listeners still hear the track before', () => {
    show({ elapsed: -5.2, length: 60 });
    expect(screen.getByText('Listeners hear it in 6 s')).toBeTruthy();
    expect(bar().getAttribute('aria-valuenow')).toBe('0');
  });
});

describe('choosing a track', () => {
  const playlists = [{ id: 'p', name: 'Mix', items: ['a/first.mp3', 'a/second.mp3'] }];
  const status = { ...station.status!, live: true, name: 'Mix', title: 'first', playlistId: 'p', item: 'a/first.mp3' };

  it('lists the tracks of the playlist on air, marks the one on and plays the one pressed', async () => {
    const send = vi.fn();
    render(<LiveStation station={{ ...station, status, send }} playlists={playlists} />);
    expect(screen.queryByRole('list', { name: 'Tracks to play now' })).toBeNull();
    await click(/choose track/i);
    const first = screen.getByRole('button', { name: /first/ });
    expect(first.getAttribute('aria-current')).toBe('true');
    expect(first.textContent).toContain('first\u00a0'); // the artist's line is there before the artist is known
    await click(/second/);
    expect(send).toHaveBeenCalledWith({ action: 'jump', item: 'a/second.mp3' });
  });

  it('is not offered off air, or when the playlist is gone', () => {
    render(<LiveStation station={{ ...station, status }} playlists={[]} />);
    expect(screen.queryByRole('button', { name: /choose track/i })).toBeNull();
  });
});
