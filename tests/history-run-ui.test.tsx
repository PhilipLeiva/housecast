// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './fixtures/page';

const LINK = 'https://example.com/watch?v=abc';
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

const server = (health: Record<string, unknown>) =>
  vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/health') return reply(health);
    if (url === '/api/history') return reply({ entries: [{ at: 1, url: LINK, command: '', via: 'note' }] });
    if (url === '/api/jobs' && init?.method === 'POST') return reply({ id: 'job1' });
    return new Response('{}', { status: 404 });
  });
const posts = (mock: ReturnType<typeof server>) => mock.mock.calls.filter((c) => c[0] === '/api/jobs' && c[1]?.method === 'POST');

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'EventSource',
    class {
      addEventListener() {}
      close() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('running a link from History', () => {
  it('offers Run here in the container and starts the download once', async () => {
    const fetchMock = server({ ok: true, loggedIn: true, authRequired: false });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    await userEvent.click(await screen.findByRole('button', { name: `Run ${LINK} here` }));
    await waitFor(() => expect(posts(fetchMock)).toHaveLength(1));
    expect(String(posts(fetchMock)[0][1]!.body)).toContain(LINK);
    expect((screen.getByRole('textbox', { name: 'Media URL' }) as HTMLInputElement).value).toBe(LINK);

    // Leaving the tab and coming back must not run it again.
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    await userEvent.click(await screen.findByRole('button', { name: `Use again ${LINK}` }));
    // The first run is still going, so the page shows it rather than offering to start another.
    await screen.findByRole('button', { name: /^Cancel$/ });
    expect(posts(fetchMock)).toHaveLength(1);
  });

  it('says when the file was there before, and shows it first in the list', async () => {
    Element.prototype.scrollTo ??= () => undefined; // jsdom has none, and the log scrolls to its end
    const hear: Record<string, (e: { data: string }) => void> = {};
    vi.stubGlobal(
      'EventSource',
      class {
        addEventListener(name: string, fn: (e: { data: string }) => void) {
          hear[name] = fn;
        }
        close() {}
      },
    );
    const base = server({ ok: true, loggedIn: true, authRequired: false, downloadDir: '/downloads' });
    const files = ['New.mp3', 'Old.mp3'].map((path, i) => ({ path, size: 1, modified: 2 - i }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => (url === '/api/files' ? reply(files) : base(url, init))),
    );
    render(<App />);
    await userEvent.type(await screen.findByRole('textbox', { name: 'Media URL' }), LINK);
    await userEvent.click(await screen.findByRole('button', { name: 'Start download' }));
    await screen.findByRole('button', { name: /^Cancel$/ });
    const order = () => screen.getAllByRole('button', { name: /^Play .*mp3$/ }).map((b) => b.getAttribute('aria-label'));
    act(() => {
      hear.line({ data: JSON.stringify('[download] /downloads/Old.mp3 has already been downloaded') });
      hear.end({ data: JSON.stringify({ status: 'done', files: ['Old.mp3'] }) });
    });
    expect(await screen.findByText('Already downloaded.')).toBeTruthy();
    // Asked for from here, the file comes first in the Library; opened by its tab, the newest does.
    await userEvent.click(screen.getByRole('button', { name: 'Show in Library' }));
    await waitFor(() => expect(order()).toEqual(['Play Old.mp3', 'Play New.mp3']));
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    await userEvent.click(screen.getByRole('button', { name: 'Library' }));
    await waitFor(() => expect(order()).toEqual(['Play New.mp3', 'Play Old.mp3']));
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));

    // It can be fetched again, with the link that was asked for.
    await userEvent.click(screen.getByRole('button', { name: 'Download again and replace the file' }));
    await screen.findByRole('button', { name: /^Cancel$/ });
    const sent = vi.mocked(fetch).mock.calls.filter((c) => c[0] === '/api/jobs' && c[1]?.method === 'POST');
    expect(sent.map((c) => JSON.parse(String(c[1]!.body)).again)).toEqual([false, true]);
  });

  it('has no Run here without a container', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    localStorage.setItem('dl-commander-notes', LINK);
    render(<App />);
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    await screen.findByRole('button', { name: `Use again ${LINK}` });
    expect(screen.queryByRole('button', { name: /here$/ })).toBeNull();
  });
});
