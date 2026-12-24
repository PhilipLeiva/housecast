// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RefreshCookies from '../plugins/download/page/RefreshCookies';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('RefreshCookies', () => {
  it('asks the PC, waits for the answer to its own request and says so', async () => {
    let polls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? json({ id: 'mine' }, 202)
          : json({ result: ++polls < 2 ? { id: 'older', ok: false, message: 'old' } : { id: 'mine', ok: true, message: 'written' } }),
      ),
    );
    const refreshed = vi.fn();
    render(<RefreshCookies onRefreshed={refreshed} />);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh cookies' }));
    expect(await screen.findByText('Cookies refreshed. Try the download again.', {}, { timeout: 5000 })).toBeTruthy();
    expect(refreshed).toHaveBeenCalledOnce();
  }, 10_000);

  it('shows why it could not ask', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json({ error: 'Nothing on your PC is listening.' }, 503)),
    );
    render(<RefreshCookies />);
    await userEvent.click(screen.getByRole('button', { name: 'Refresh cookies' }));
    expect(await screen.findByText('Nothing on your PC is listening.')).toBeTruthy();
  });
});
