// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Chat from '../components/Chat';
import type { PartyMessage } from '../lib/party';

afterEach(cleanup);

const messages: PartyMessage[] = [
  { id: 1, at: 1, from: 'Ann', text: 'one', kind: 'person' },
  { id: 2, at: 2, from: 'Ann', text: 'two', kind: 'person' },
  { id: 3, at: 3, from: 'Ann', text: 'liked "Song"', kind: 'rating', detail: 'who' },
  { id: 4, at: 4, from: 'Host', text: 'hello', kind: 'host' },
];

it('groups what one person says, tells every message apart for a screen reader, and removes the one pressed', () => {
  const onRemove = vi.fn();
  render(<Chat messages={messages} onRemove={onRemove} />);
  const rows = within(screen.getByRole('log', { name: 'Chat messages' })).getAllByRole('listitem');
  // The name shows once per group and is still there, unseen, for the rest.
  const hidden = rows.map((row) => row.querySelector('b')!.classList.contains('sr-only'));
  expect(hidden).toEqual([false, true, false, true]);
  expect(rows.map((row) => row.querySelector('b')!.textContent!.trim())).toEqual(['Ann', 'Ann', 'Ann', 'Host']);
  expect(rows[2].textContent).toContain('(who)');
  fireEvent.click(screen.getByRole('button', { name: 'Remove message: two' }));
  expect(onRemove).toHaveBeenCalledWith(2);
});
