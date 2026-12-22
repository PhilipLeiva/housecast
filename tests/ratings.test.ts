import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createParty, type ListedTrack, type Party } from '../server/party';
import { createRatings } from '../server/ratings';

const key = (n: number) => String(n).padStart(32, '0');
const tracks: ListedTrack[] = [
  { item: 'music/private/one.mp3', title: 'One' },
  { item: 'music/private/two.mp3', title: 'Two' },
];

let dir = '';
let file = '';
let listed = tracks;
let party: Party;
let server: Server;
let url = '';
const pages: AbortController[] = [];

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'dlc-ratings-'));
  file = join(dir, 'ratings.json');
  listed = tracks;
  party = createParty('', file, () => listed);
  server = createServer((req, res) => (req.method === 'POST' ? void party.say(req, res, {}) : party.events(req, res, {})));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterEach(() => {
  pages.splice(0).forEach((p) => p.abort());
  party.close();
  server.closeAllConnections();
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

/** A listener with the page open: everything it was sent, and the latest of each kind. */
const visit = async (n: number) => {
  const stop = new AbortController();
  pages.push(stop);
  const res = await fetch(`${url}?k=${key(n)}`, { signal: stop.signal });
  const seen = { all: '', ratings: undefined as unknown, chat: undefined as unknown };
  void (async () => {
    let rest = '';
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      const part = decoder.decode(chunk, { stream: true });
      seen.all += part;
      const parts = (rest + part).split('\n\n');
      rest = parts.pop()!;
      for (const p of parts) {
        const m = /^event: (ratings|chat)\ndata: (.*)$/.exec(p);
        if (m) seen[m[1] as 'ratings' | 'chat'] = JSON.parse(m[2]);
      }
    }
  })().catch(() => undefined);
  const say = async (body: Record<string, unknown>) =>
    (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: key(n), ...body }) }))
      .status;
  return { seen, say, rate: (id: string, choice: unknown) => say({ type: 'rate', id, text: choice }) };
};
const until = async (test: () => boolean) => {
  for (let i = 0; i < 100; i++) {
    if (test()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('timed out');
};
const lines = () => party.status().messages.filter((m) => m.kind === 'rating');

describe('likes and dislikes', () => {
  it('tells the totals only to those who have chosen, and only to the host who chose what', async () => {
    const [ann, bob, eve] = [await visit(1), await visit(2), await visit(3)];
    await ann.say({ type: 'name', text: 'Ann' });
    const one = party.trackId(tracks[0].item);
    expect(await ann.rate(one, 1)).toBe(200);
    await until(() => JSON.stringify(ann.seen.ratings) === JSON.stringify({ [one]: { mine: 1, up: 1, down: 0 } }));
    expect(await bob.rate(one, -1)).toBe(200);
    await until(() => JSON.stringify(ann.seen.ratings) === JSON.stringify({ [one]: { mine: 1, up: 1, down: 1 } }));
    expect(bob.seen.ratings).toEqual({ [one]: { mine: -1, up: 1, down: 1 } });
    party.stationChanged();
    await new Promise((r) => setTimeout(r, 100));
    expect(eve.seen.ratings).toEqual({});
    expect(eve.seen.all).not.toContain('"up"');
    expect([ann, bob, eve].map((p) => p.seen.chat)).toEqual([[], [], []]);
    expect([ann, bob, eve].some((p) => p.seen.all.includes('private'))).toBe(false);
    expect(lines()).toMatchObject([{ text: 'Ann liked "One" \u00b7 1 dislike', detail: 'Liked: Ann. Disliked: Guest 2' }]);

    // A second tab of the same person shows the same choice.
    const again = await visit(1);
    await until(() => Boolean(again.seen.ratings));
    expect(again.seen.ratings).toEqual(ann.seen.ratings);
  });

  it('moves one vote and keeps one line when somebody changes their mind, and takes it back', async () => {
    const [ann, bob] = [await visit(1), await visit(2)];
    const [one, two] = tracks.map((t) => party.trackId(t.item));
    await ann.rate(one, 1);
    await bob.rate(two, 1);
    expect(lines().map((l) => l.text)).toEqual(['Guest 1 liked "One"', 'Guest 2 liked "Two"']);
    await ann.rate(one, -1);
    expect(lines().map((l) => l.text)).toEqual(['Guest 1 disliked "One"', 'Guest 2 liked "Two"']);
    await bob.rate(one, 1); // somebody new: the line moves to the end
    expect(lines().map((l) => l.text)).toEqual(['Guest 2 liked "Two"', 'Guest 2 liked "One" \u00b7 1 dislike']);
    await ann.rate(one, 0);
    await bob.rate(one, 0);
    expect(lines().map((l) => l.text)).toEqual(['Guest 2 liked "Two"']);
    await until(() => JSON.stringify(ann.seen.ratings) === '{}');
    party.remove(lines()[0].id);
    expect(lines()).toEqual([]);
  });

  it('refuses a track that is not listed, a wrong value, a flood and everything while switched off', async () => {
    const ann = await visit(1);
    const one = party.trackId(tracks[0].item);
    expect(await ann.rate('nothing', 1)).toBe(409);
    for (const bad of [2, '1', null]) expect(await ann.rate(one, bad)).toBe(400);
    listed = [tracks[1]];
    expect(await ann.rate(one, 1)).toBe(409);
    listed = tracks;
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push(await ann.rate(one, i % 2 ? 1 : -1));
    expect(codes.slice(9)).toEqual([200, 429]);
    party.setSettings({ chat: true, requests: true, upNext: true, ratings: false });
    expect(await ann.rate(one, 1)).toBe(403);
    await until(() => JSON.stringify(ann.seen.ratings) === '{}');
  });

  it('keeps the totals over a restart, without names or keys, and starts empty from a broken file', () => {
    const first = createRatings(file);
    first.vote('a.mp3', key(1), 1);
    first.vote('a.mp3', key(2), -1);
    const after = createRatings(file);
    expect([after.totals('a.mp3'), after.mine('a.mp3', key(1)), after.id('a.mp3')]).toEqual([{ up: 1, down: 1 }, 1, first.id('a.mp3')]);
    expect(readFileSync(file, 'utf8')).not.toContain(key(1));
    writeFileSync(file, '{ not json');
    expect(createRatings(file).totals('a.mp3')).toEqual({ up: 0, down: 0 });
  });
});
