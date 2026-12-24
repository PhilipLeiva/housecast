// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TrackDetails from '../components/TrackDetails';

const show = (file: string) => render(<TrackDetails file={file} info={{ tags: { track: '3/9' }, hasArtwork: false }} onSaved={() => {}} />);

describe('extra tags in Details', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('offers only the fields the kind of file can keep', () => {
    show('a.m4a');
    expect(screen.getByRole('spinbutton', { name: 'BPM' })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Label' })).toBeNull();
    expect(screen.queryByText('Classical')).toBeNull();
    cleanup();
    show('a.wav');
    expect(screen.queryByText('Numbers')).toBeNull();
  });

  it('edits track and disc as a number of a total, and compilation as a switch', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ tags: {}, hasArtwork: false })));
    vi.stubGlobal('fetch', fetch);
    show('a.mp3');
    const total = screen.getByRole('textbox', { name: 'Track total' });
    expect((total as HTMLInputElement).value).toBe('9');
    await userEvent.clear(total);
    await userEvent.type(total, '12');
    await userEvent.type(screen.getByRole('textbox', { name: 'Disc' }), '1');
    await userEvent.click(screen.getByRole('switch', { name: /Compilation/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Save to file' }));
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ tags: { track: '3/12', disc: '1', compilation: '1' } });
  });
});
