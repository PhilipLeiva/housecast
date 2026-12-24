// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ListenerRoom from '../components/ListenerRoom';
import type { PartyStatus, SongRequest } from '../lib/party';

afterEach(cleanup);

const asked: SongRequest = { id: 7, at: 1, from: 'Ann', text: 'A song', state: 'waiting' };
const show = (canRequest: boolean, requests: SongRequest[] = []) => {
  const status: PartyStatus = {
    people: [],
    guests: 0,
    messages: [],
    requests,
    settings: { chat: false, requests: true, upNext: true, ratings: true },
    canRequest,
  };
  const send = vi.fn(async () => true);
  render(<ListenerRoom playlists={[{ id: 'p', name: 'Mix', items: ['a.mp3'] }]} room={{ status, error: '', send }} />);
  return send;
};

it('offers requests while something can get the songs', () => {
  show(true, [asked]);
  expect(screen.getByRole('heading', { name: 'Requests 1' })).toBeTruthy();
  expect(screen.getByLabelText(/Take song requests/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download first match' })).toBeTruthy();
});

it('hides requests and their switch when nothing can', () => {
  show(false);
  expect(screen.queryByText(/Requests/)).toBeNull();
  expect(screen.queryByLabelText(/Take song requests/)).toBeNull();
});

it('still lets a request from before be declined then', () => {
  const send = show(false, [asked]);
  expect(screen.getByText(/asked for "A song"/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
  expect(screen.queryByLabelText(/Add to/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
  expect(send).toHaveBeenCalledWith({ action: 'decline', id: 7 });
});
