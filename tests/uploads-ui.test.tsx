// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './fixtures/page';
import type { UploadEntry } from '../lib/uploads';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
const MB = 1_048_576;

/** Stands in for the browser's own: each request waits until the test answers it. */
class FakeXhr {
  static all: FakeXhr[] = [];
  upload: { onprogress?: (e: { loaded: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  status = 0;
  responseText = '';
  url = '';
  open(_method: string, url: string) {
    this.url = url;
    FakeXhr.all.push(this);
  }
  setRequestHeader() {}
  send() {}
  abort() {
    this.onabort?.();
  }
  answer(status: number, body: unknown) {
    this.status = status;
    this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
    act(() => this.onload?.());
  }
}
const sent = () => FakeXhr.all.map((x) => new URL(x.url, 'http://app').searchParams.get('name'));

let library: { path: string; size: number; modified: number }[];
let history: UploadEntry[];
beforeEach(() => {
  localStorage.clear();
  FakeXhr.all = [];
  library = [];
  history = [];
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/health') return json({ ok: true, loggedIn: true, authRequired: false, uploadMaxBytes: 10 * MB });
      if (url === '/api/files') return json(library);
      if (url === '/api/playlists') return json({ playlists: [], rev: 0 });
      if (url === '/api/history') return json({ entries: [{ at: 5, url: 'https://example.com/link', command: 'c', via: 'copy' }] });
      if (url === '/api/jobs') return json([]);
      if (url.startsWith('/api/uploads')) {
        const batch = new URL(url, 'http://app').searchParams.get('batch');
        if (init?.method === 'DELETE') history = batch ? history.filter((e) => e.batch !== batch) : [];
        return json({ entries: history, maxBytes: 10 * MB, freeBytes: 100 * MB });
      }
      return new Response('{}', { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = async (tab: string) => {
  render(<App />);
  await screen.findByText('Container connected');
  await userEvent.click(screen.getByRole('button', { name: tab }));
};
const sized = (name: string, size = MB) => {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  return file;
};
const choose = (...files: File[]) => fireEvent.change(screen.getByLabelText('Files to add'), { target: { files } });

describe('uploading on the Library tab', () => {
  it('sends two at a time, shows how far it is, goes on while on another tab, and shows the new file', async () => {
    await open('Library');
    choose(sized('a.mp3'), sized('b.mp3'), sized('c.mp3'));
    await waitFor(() => expect(sent()).toEqual(['a.mp3', 'b.mp3']));
    expect(screen.getByText('Uploading, 3 files to go')).toBeTruthy();
    act(() => FakeXhr.all[0].upload.onprogress?.({ loaded: MB / 2 }));
    expect(screen.getByText('50% of 1 MB')).toBeTruthy();
    act(() => FakeXhr.all[1].upload.onprogress?.({ loaded: MB }));
    expect(screen.getByText('Checking the file')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');

    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    FakeXhr.all[0].answer(200, { status: 'added', path: 'a.mp3' });
    await waitFor(() => expect(sent()).toHaveLength(3));
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false); // asks before leaving

    library = [{ path: 'a.mp3', size: MB, modified: 1 }];
    await userEvent.click(screen.getByRole('button', { name: 'Library' }));
    FakeXhr.all[1].answer(200, { status: 'added', path: 'b (2).mp3' });
    FakeXhr.all[2].answer(200, { status: 'duplicate', path: 'old/c.mp3' });
    expect(await screen.findByText('2 files added, 1 already in your library')).toBeTruthy();
    expect(within(screen.getByRole('list', { name: 'Uploaded files' })).getAllByRole('listitem')).toHaveLength(2); // not the plain one
    expect(await screen.findByRole('button', { name: 'Play a.mp3' })).toBeTruthy();
    expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Close uploads' }));
    expect(screen.queryByRole('region', { name: 'Uploads' })).toBeNull();
  });

  it('says at once what cannot be added, and why a file failed; sends again on request', async () => {
    await open('Library');
    choose(sized('notes.txt'), sized('huge.mp3', 11 * MB), sized('empty.mp3', 0), sized('ok.mp3'));
    expect(await screen.findByText('This type of file cannot be added.')).toBeTruthy();
    expect(screen.getByText('Larger than 10 MB, the most for one file.')).toBeTruthy();
    expect(screen.getByText('The file is empty.')).toBeTruthy();
    await waitFor(() => expect(sent()).toEqual(['ok.mp3']));
    FakeXhr.all[0].answer(413, '<html>cloud</html>');
    expect(await screen.findByText(/Too large for the proxy or tunnel/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Try/ })).toBeNull(); // no use for any of these

    await userEvent.click(screen.getByRole('button', { name: 'Close uploads' }));
    choose(sized('ok.mp3'));
    await waitFor(() => expect(sent()).toHaveLength(2));
    act(() => FakeXhr.all[1].onerror?.());
    expect(await screen.findByText('The connection to the container was lost.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try ok.mp3 again' }));
    await waitFor(() => expect(sent()).toHaveLength(3));
  });

  it('cancels one file or all', async () => {
    await open('Library');
    choose(sized('a.mp3'), sized('b.mp3'), sized('c.mp3'), sized('d.mp3'));
    await waitFor(() => expect(sent()).toHaveLength(2));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel a.mp3' }));
    await waitFor(() => expect(sent()).toEqual(['a.mp3', 'b.mp3', 'c.mp3']));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel all' }));
    expect(await screen.findByText('4 cancelled')).toBeTruthy();
    expect(sent()).toHaveLength(3); // d never started
  });

  it('takes dropped files and refuses a folder', async () => {
    await open('Library');
    const item = (file: File, isDirectory = false) => ({ kind: 'file', getAsFile: () => file, webkitGetAsEntry: () => ({ isDirectory }) });
    fireEvent.drop(await screen.findByText('Your library is empty'), {
      dataTransfer: { types: ['Files'], items: [item(sized('a.mp3')), item(sized('Album'), true)] },
    });
    await waitFor(() => expect(sent()).toEqual(['a.mp3']));
    expect(screen.getByText(/Folders cannot be added/)).toBeTruthy();
  });
});

describe('uploads on the History tab', () => {
  const entry = (over: Partial<UploadEntry>): UploadEntry => ({
    id: over.name!,
    batch: 'b1',
    name: 'x',
    size: MB,
    at: 9,
    status: 'added',
    ...over,
  });

  it('shows an album as one row, filters, opens the Library and clears only what is shown', async () => {
    history = [
      entry({ name: 'late.mp3', batch: 'b2', at: 10, path: 'late (2).mp3' }),
      entry({ name: '1.mp3', path: '1.mp3' }),
      entry({ name: '2.mp3', status: 'failed', reason: 'The file is empty.' }),
      entry({ name: 'old.mp3', batch: 'b0', at: 1, path: 'old.mp3', gone: true }),
    ];
    library = [{ path: '1.mp3', size: MB, modified: 1 }];
    await open('History');
    expect(await screen.findByText('2 files uploaded')).toBeTruthy();
    const titles = () => screen.getAllByRole('button', { name: /^Remove / }).map((b) => b.getAttribute('aria-label')!.slice(7));
    expect(titles()).toEqual(['late.mp3', '2 files uploaded', 'https://example.com/link', 'old.mp3']);
    expect(screen.getByText(/no longer in the library/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show old.mp3 in Library' })).toBeNull();

    await userEvent.click(screen.getByRole('radio', { name: 'Failed 1' }));
    expect(titles()).toEqual(['2.mp3']);
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Downloads' }));
    expect(titles()).toEqual(['https://example.com/link']);
    await userEvent.click(screen.getByRole('radio', { name: 'Uploads' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove late.mp3' }));
    await waitFor(() => expect(titles()).toEqual(['2 files uploaded', 'old.mp3']));

    await userEvent.click(screen.getByRole('button', { name: 'Show 2 files uploaded in Library' }));
    expect(await screen.findByRole('button', { name: 'Play 1.mp3' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    await screen.findByText('2 files uploaded');
    await userEvent.click(screen.getByRole('radio', { name: 'Uploads' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear uploads' }));
    await waitFor(() => expect(screen.getByText('No uploads yet.')).toBeTruthy());
    expect(vi.mocked(fetch).mock.calls.some(([url, init]) => url === '/api/history' && init?.method === 'POST')).toBe(false);
  });
});
