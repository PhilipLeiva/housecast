// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';

const LINK = 'https://example.com/watch?v=abc';
const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

type Listener = (e: MessageEvent) => void;
class FakeSource {
  static all: FakeSource[] = [];
  listeners = new Map<string, Listener[]>();
  constructor() {
    FakeSource.all.push(this);
  }
  addEventListener(name: string, fn: Listener) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]);
  }
  close() {}
  emit(name: string, data: unknown) {
    for (const fn of this.listeners.get(name) ?? []) fn({ data: JSON.stringify(data) } as MessageEvent);
  }
}

beforeEach(() => {
  localStorage.clear();
  FakeSource.all = [];
  // jsdom has no scrolling; the log scrolls itself to the newest line.
  Element.prototype.scrollTo = vi.fn();
  vi.stubGlobal('EventSource', FakeSource);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/health') return reply({ ok: true, loggedIn: true, authRequired: false });
      if (url === '/api/notes') return reply({ text: '', rev: 1 });
      if (url === '/api/jobs' && init?.method === 'POST') return reply({ id: 'job1' });
      return new Response('{}', { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('a download while you visit another tab', () => {
  it('keeps its log and status when you come back to the Download tab', async () => {
    render(<App />);
    await userEvent.type(await screen.findByRole('textbox', { name: 'Media URL' }), LINK);
    await userEvent.click(await screen.findByRole('button', { name: /^Start download$/ }));
    await screen.findByRole('button', { name: /^Cancel$/ });
    act(() => FakeSource.all[0].emit('line', 'saving the first track'));

    await userEvent.click(screen.getByRole('button', { name: /notes/i }));
    expect(screen.queryByRole('textbox', { name: 'Media URL' })).toBeNull();
    // The job goes on while the tab is out of sight.
    act(() => FakeSource.all[0].emit('line', 'saving the second track'));

    await userEvent.click(screen.getByRole('button', { name: /download/i }));
    expect(await screen.findByRole('button', { name: /^Cancel$/ })).toBeTruthy();
    expect(screen.getByText(/saving the first track/)).toBeTruthy();
    expect(screen.getByText(/saving the second track/)).toBeTruthy();
    expect(FakeSource.all).toHaveLength(1);

    act(() => FakeSource.all[0].emit('end', { status: 'done', files: [] }));
    await waitFor(() => expect(screen.getByText(/Done\. Saved to/)).toBeTruthy());
  });
});
