// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './fixtures/page';

const type = (url: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Media URL' }), { target: { value: url } });
const frame = () => document.querySelector('iframe');
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('link preview', () => {
  it('loads nothing until the warning is accepted, and Cancel leaves it off', async () => {
    render(<App />);
    type('https://youtu.be/abcDEF_12-3');
    expect(frame()).toBeNull();
    await press('Play preview');
    const ask = screen.getByRole('region', { name: /loads YouTube/ });
    expect(document.activeElement).toBe(ask);
    expect(ask.textContent).toMatch(/YouTube will see your IP address.*address of this app/);
    expect(frame()).toBeNull();
    await press('Cancel');
    expect(frame()).toBeNull();

    await press('Play preview');
    await press('Show YouTube previews');
    expect(frame()!.src).toBe('https://www.youtube-nocookie.com/embed/abcDEF_12-3');
    expect(frame()!.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-presentation');
  });

  it('asks again for another site, keeps the yes across tabs, and can be stopped', async () => {
    render(<App />);
    type('https://youtu.be/abcDEF_12-3');
    await press('Play preview');
    await press('Show YouTube previews');
    type('https://vimeo.com/123456789');
    expect(frame()).toBeNull();
    type('https://example.com/video');
    expect(screen.queryByRole('button', { name: 'Play preview' })).toBeNull();

    type('https://youtu.be/zzzzzzzzzzz');
    await userEvent.click(screen.getAllByRole('button', { name: /settings/i })[0]);
    expect(frame()).toBeNull();
    await userEvent.click(screen.getAllByRole('button', { name: /settings/i })[0]);
    expect(frame()!.src).toContain('zzzzzzzzzzz');
    await press('Turn off YouTube previews');
    expect(frame()).toBeNull();
    screen.getByRole('button', { name: 'Play preview' });
  });

  it('forgets the yes on reload and never stores it', async () => {
    const { unmount } = render(<App />);
    type('https://youtu.be/abcDEF_12-3');
    await press('Play preview');
    await press('Show YouTube previews');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toMatch(/preview/i);
    unmount();
    render(<App />);
    type('https://youtu.be/abcDEF_12-3');
    expect(frame()).toBeNull();
  });
});
