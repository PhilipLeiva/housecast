// The people listening to the live stream: nicknames, emoji reactions, likes, a short chat and song requests. Reached from two sides: the
// listener port (anyone with the secret link, through `events` and `say`) and the signed-in host (`/api/party`).
// Everything lives in memory, except the switches and the totals of likes (ratings.ts). Whatever a listener sends is limited in size and rate, kept as
// plain text, and shown with textContent; a request does nothing until the host approves it.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname } from 'node:path';
import {
  cleanLine,
  isLink,
  isPublicLink,
  MESSAGE_MAX,
  NAME_MAX,
  REQUEST_MAX,
  type PartyMessage,
  type PartySettings,
  type PartyStatus,
  type RequestState,
  type SongRequest,
} from '../lib/party.ts';
import { readJson } from './json.ts';
import { createRatings, type Vote } from './ratings.ts';

/** Pages open at once. A little above the 25 who can listen: a page can be open without playing. */
export const PAGES_MAX = 100;
/** How many reactions the page offers. The page owns the pictures: a number is all that travels. */
export const REACTION_COUNT = 6;
const REACT_GAP_MS = 200;
const PAGES_PER_PERSON = 4;
/** People remembered, and for how long after they leave: a phone that drops out keeps its name and its limits. */
const PEOPLE_MAX = 300;
const REMEMBER_MS = 30 * 60_000;
const MESSAGES_KEPT = 40;
const MESSAGE_AGE_MS = 12 * 3600_000;
const REQUESTS_KEPT = 60;
const WAITING_MAX = 30;
const WAITING_PER_PERSON = 3;
const PING_MS = 20_000;
const RATING_LINES_KEPT = 40;

/** A track listeners can see now. */
export interface ListedTrack {
  item: string;
  title: string;
}

/** The host's line about one track: who has chosen since the app started. */
interface RatingLine {
  id: number;
  at: number;
  title: string;
  who: Map<string, { name: string; vote: Vote }>;
}

/** At most `count` in `ms`. Each person has their own, and one more for everyone together stops many fake people. */
const limiter = (count: number, ms: number) => {
  const hits: number[] = [];
  return () => {
    const now = Date.now();
    while (hits.length && now - hits[0] > ms) hits.shift();
    if (hits.length >= count) return false;
    hits.push(now);
    return true;
  };
};

interface Person {
  guest: number;
  /** Empty until a nickname is chosen. */
  name: string;
  pages: Set<ServerResponse>;
  seen: number;
  mayTalk: () => boolean;
  mayRename: () => boolean;
  mayAsk: () => boolean;
  mayReact: () => boolean;
  mayRate: () => boolean;
  reactedAt: number;
}

interface Asked extends SongRequest {
  /** Who asked; never sent to anyone. */
  key: string;
}

interface Written extends PartyMessage {
  /** Who wrote it, empty for the host and notes; never sent to anyone. */
  key: string;
}

/** A refusal to tell the listener about. */
class Refused extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

/** For comparing names: full-width and other look-alike forms of the same letters count as the same. */
const fold = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

const readSettings = (file: string): PartySettings => {
  const on = { chat: true, requests: true, upNext: true, ratings: true };
  try {
    const raw = file && existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Partial<PartySettings>) : {};
    return { chat: raw.chat !== false, requests: raw.requests !== false, upNext: raw.upNext !== false, ratings: raw.ratings !== false };
  } catch {
    return on;
  }
};

/** The host's line, such as `Ana and 3 others liked "Song" \u00b7 1 dislike`, and who chose what. */
const ratingText = (line: RatingLine, total: { up: number; down: number }) => {
  const named = (vote: Vote) => [...line.who.values()].filter((w) => w.vote === vote).map((w) => w.name);
  const [likers, dislikers] = [named(1), named(-1)];
  const subject = (names: string[], count: number) => {
    const last = names.at(-1);
    if (!last) return count === 1 ? '1 person' : `${count} people`;
    return count === 1 ? last : `${last} and ${count - 1} ${count === 2 ? 'other' : 'others'}`;
  };
  const text = total.up
    ? `${subject(likers, total.up)} liked "${line.title}"${total.down ? ` \u00b7 ${total.down} ${total.down === 1 ? 'dislike' : 'dislikes'}` : ''}`
    : `${subject(dislikers, total.down)} disliked "${line.title}"`;
  const detail = [likers.length && `Liked: ${likers.join(', ')}`, dislikers.length && `Disliked: ${dislikers.join(', ')}`];
  return { text, detail: detail.filter(Boolean).join('. ') };
};

/**
 * An empty file name keeps the switches, or the ratings, in memory. `listed` gives the tracks listeners see now. Without
 * `canRequest` nothing can get a song, so requests are not offered; the host's switch keeps its place for when it can.
 */
export const createParty = (settingsFile: string, ratingsFile = '', listed: () => ListedTrack[] = () => [], canRequest = true) => {
  const ratings = createRatings(ratingsFile);
  /** By file, the one rated by somebody new last at the end. */
  const ratingLines = new Map<string, RatingLine>();
  const people = new Map<string, Person>();
  let messages: Written[] = [];
  let requests: Asked[] = [];
  let settings = readSettings(settingsFile);
  let lastId = 0;
  let guests = 0;
  const everyoneTalks = limiter(60, 60_000);
  const everyoneRenames = limiter(60, 60_000);
  const everyoneReacts = limiter(40, 1000);
  const everyoneAsks = limiter(30, 10 * 60_000);
  const everyoneRates = limiter(60, 10_000);

  const nameOf = (p: Person) => p.name || `Guest ${p.guest}`;
  const here = () => [...people.values()].filter((p) => p.pages.size > 0);
  const recent = () => messages.filter((m) => Date.now() - m.at < MESSAGE_AGE_MS);

  // ---- to the pages ----
  const write = (page: ServerResponse, event: string, data: unknown) => {
    if (page.writableLength > 512 * 1024) return void page.destroy(); // a page that stopped reading; it reconnects
    page.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const room = (key: string, p: Person) => {
    const now = here();
    return {
      you: { name: nameOf(p), named: Boolean(p.name) },
      people: now.filter((o) => o.name).map((o) => o.name),
      guests: now.filter((o) => !o.name).length,
      ...settings,
      requests: settings.requests && canRequest,
      mine: requests.filter((r) => r.key === key).map(({ id, text, state }) => ({ id, text, state })),
    };
  };
  const tellRoom = () => {
    for (const [key, p] of people) for (const page of p.pages) write(page, 'room', room(key, p));
  };
  const plain = ({ id, at, from, text, kind }: Written): PartyMessage => ({ id, at, from, text, kind });
  /** For one person: their own messages are marked, so the page can set them apart. */
  const chat = (key: string) => (settings.chat ? recent().map((m) => ({ ...plain(m), ...(m.key === key && { mine: true }) })) : []);
  const tellChat = () => {
    for (const [key, p] of people) for (const page of p.pages) write(page, 'chat', chat(key));
  };
  /** For one person: the totals of the tracks they have chosen on, and of no other. */
  const rated = (key: string) => {
    if (!settings.ratings) return {};
    const chosen = listed().flatMap(({ item }) => {
      const mine = ratings.mine(item, key);
      return mine ? [[ratings.id(item), { mine, ...ratings.totals(item) }] as const] : [];
    });
    return Object.fromEntries(chosen);
  };
  const tellRatings = (only?: (key: string) => boolean) => {
    for (const [key, p] of people)
      if (p.pages.size && (!only || only(key))) {
        const mine = rated(key);
        for (const page of p.pages) write(page, 'ratings', mine);
      }
  };

  const forget = () => {
    const gone = [...people].filter(([, p]) => p.pages.size === 0).sort(([, a], [, b]) => a.seen - b.seen);
    let extra = people.size - PEOPLE_MAX + 1;
    for (const [key, p] of gone) if (extra-- > 0 || Date.now() - p.seen > REMEMBER_MS) people.delete(key);
  };
  // Keeps the connections alive through proxies that close quiet ones.
  const ping = setInterval(() => {
    for (const p of people.values()) for (const page of p.pages) page.write(': ping\n\n');
    forget();
  }, PING_MS);
  ping.unref();

  const add = (from: string, text: string, kind: PartyMessage['kind'], key = '') => {
    messages = [...recent(), { id: ++lastId, at: Date.now(), from, text, kind, key }].slice(-MESSAGES_KEPT);
    tellChat();
  };

  // ---- from the listeners ----
  /** Server-sent events: `room` (who is here, your name, your requests), `chat` (the messages), `reaction` and `station`. */
  const events = (req: IncomingMessage, res: ServerResponse, headers: Record<string, string>) => {
    const refuse = (code: number, text: string) => res.writeHead(code, { ...headers, 'Content-Type': 'text/plain' }).end(text);
    // A random value the page made up for itself: it keeps the name and limits across a dropped connection.
    const key = new URL(req.url ?? '/', 'http://x').searchParams.get('k') ?? '';
    if (!/^[0-9a-f]{32}$/.test(key)) return refuse(400, 'Bad request');
    if (here().reduce((n, p) => n + p.pages.size, 0) >= PAGES_MAX) return refuse(503, 'Too many people');
    let person = people.get(key);
    if (!person) {
      forget();
      const limits = {
        mayTalk: limiter(5, 10_000),
        mayRename: limiter(6, 60_000),
        mayAsk: limiter(5, 10 * 60_000),
        mayReact: limiter(8, 5000),
        mayRate: limiter(10, 10_000),
      };
      person = { guest: ++guests, name: '', pages: new Set(), seen: Date.now(), reactedAt: 0, ...limits };
      people.set(key, person);
    }
    if (person.pages.size >= PAGES_PER_PERSON) return refuse(503, 'Open in too many tabs');
    const p = person;
    res.writeHead(200, {
      ...headers,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    p.pages.add(res);
    res.on('close', () => {
      p.pages.delete(res);
      p.seen = Date.now();
      if (p.pages.size === 0) tellRoom();
    });
    write(res, 'chat', chat(key));
    tellRoom();
    write(res, 'ratings', rated(key));
  };

  const rename = (p: Person, raw: unknown) => {
    const name = cleanLine(raw, NAME_MAX);
    if (!/[\p{L}\p{N}\p{S}]/u.test(name)) throw new Refused(400, 'Choose a nickname');
    if (/^(host|thehost|guest\d*)$/.test(fold(name))) throw new Refused(400, 'That nickname is reserved. Choose another.');
    if (name === p.name) return;
    if (!p.mayRename() || !everyoneRenames()) throw new Refused(429, 'Too many changes. Wait a minute.');
    const taken = new Set([...people.values()].filter((o) => o !== p && o.name).map((o) => fold(o.name)));
    let free = name;
    for (let n = 2; taken.has(fold(free)); n++) free = `${name} (${n})`;
    p.name = free;
    tellRoom();
  };

  const talk = (key: string, p: Person, raw: unknown) => {
    if (!settings.chat) throw new Refused(403, 'The host has turned the chat off');
    const text = cleanLine(raw, MESSAGE_MAX);
    if (!text) throw new Refused(400, 'Write something first');
    if (!p.mayTalk() || !everyoneTalks()) throw new Refused(429, 'Slow down a little');
    add(nameOf(p), text, 'person', key);
  };

  const react = (p: Person, e: unknown) => {
    if (!Number.isInteger(e) || (e as number) < 0 || (e as number) >= REACTION_COUNT) throw new Refused(400, 'Bad request');
    const now = Date.now();
    if (now - p.reactedAt < REACT_GAP_MS || !p.mayReact() || !everyoneReacts()) throw new Refused(429, 'Slow down a little');
    p.reactedAt = now;
    for (const o of people.values()) for (const page of o.pages) write(page, 'reaction', { e, n: p.name });
  };

  const rate = (key: string, p: Person, id: unknown, choice: unknown) => {
    if (!settings.ratings) throw new Refused(403, 'The host has turned likes off');
    if (choice !== 1 && choice !== -1 && choice !== 0) throw new Refused(400, 'Bad request');
    const track = listed().find((t) => ratings.id(t.item) === id);
    if (!track) throw new Refused(409, 'That track is no longer on the list');
    if (!p.mayRate() || !everyoneRates()) throw new Refused(429, 'Slow down a little');
    const before = ratings.mine(track.item, key);
    if ((before ?? 0) === choice) return tellRatings((k) => k === key);
    if (!ratings.vote(track.item, key, choice)) throw new Refused(429, 'This track cannot take more votes');

    const line = ratingLines.get(track.item) ?? { id: ++lastId, at: 0, title: track.title, who: new Map() };
    const fresh = !line.who.has(key);
    line.who.delete(key);
    if (choice !== 0) line.who.set(key, { name: nameOf(p), vote: choice });
    // Somebody new moves the line to the end; a change of mind rewrites it where it is.
    if (fresh && choice !== 0) {
      line.at = Date.now();
      ratingLines.delete(track.item);
    }
    const total = ratings.totals(track.item);
    if (total.up + total.down === 0) ratingLines.delete(track.item);
    else if (line.at) ratingLines.set(track.item, line);
    while (ratingLines.size > RATING_LINES_KEPT) ratingLines.delete(ratingLines.keys().next().value!);
    tellRatings((k) => k === key || ratings.mine(track.item, k) !== undefined);
  };

  const ask = (key: string, p: Person, raw: unknown) => {
    if (!settings.requests || !canRequest) throw new Refused(403, 'The host is not taking requests');
    const text = cleanLine(raw, REQUEST_MAX + 1);
    if (text.length < 2) throw new Refused(400, 'Write a song title or paste a link');
    if (text.length > REQUEST_MAX) throw new Refused(400, 'That is too long. Try the song title.');
    if (isLink(text) && !isPublicLink(text)) throw new Refused(400, 'That link cannot be used. Try the song title.');
    const waiting = requests.filter((r) => r.state === 'waiting');
    if (waiting.some((r) => fold(r.text) === fold(text))) throw new Refused(409, 'Somebody already asked for that one');
    if (waiting.filter((r) => r.key === key).length >= WAITING_PER_PERSON)
      throw new Refused(429, `You have ${WAITING_PER_PERSON} requests waiting. Let the host catch up.`);
    if (waiting.length >= WAITING_MAX) throw new Refused(429, 'The request list is full. Try later.');
    if (!p.mayAsk() || !everyoneAsks()) throw new Refused(429, 'Too many requests. Try again in a few minutes.');
    requests.push({ id: ++lastId, at: Date.now(), from: nameOf(p), text, state: 'waiting', key });
    // Only answered ones are dropped to make room; those still waiting are limited above.
    const spare = requests.filter((r) => r.state !== 'waiting' && r.state !== 'downloading');
    const drop = new Set(spare.slice(0, Math.max(0, requests.length - REQUESTS_KEPT)));
    requests = requests.filter((r) => !drop.has(r));
    tellRoom();
  };

  /**
   * POST `{ k, type: 'name' | 'chat' | 'request' | 'react' | 'rate', text }`, from a page that has `events` open. For
   * `react`, `text` is the number of the emoji; for `rate` it is 1, -1 or 0, and `id` names the track.
   */
  const say = async (req: IncomingMessage, res: ServerResponse, headers: Record<string, string>) => {
    const reply = (code: number, body: unknown) =>
      res.writeHead(code, { ...headers, 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    // JSON only: another site cannot send that without asking first, and is never allowed to.
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return reply(415, { error: 'Content-Type must be application/json' });
    try {
      const body = (await readJson(req, 4096)) as { k?: unknown; type?: unknown; text?: unknown; id?: unknown } | null;
      const person = typeof body?.k === 'string' ? people.get(body.k) : undefined;
      if (!person || person.pages.size === 0) throw new Refused(403, 'Not connected. Try again in a moment.');
      if (body?.type === 'name') rename(person, body.text);
      else if (body?.type === 'chat') talk(body.k as string, person, body.text);
      else if (body?.type === 'request') ask(body.k as string, person, body.text);
      else if (body?.type === 'react') react(person, body.text);
      else if (body?.type === 'rate') rate(body.k as string, person, body.id, body.text);
      else throw new Refused(400, 'Bad request');
      return reply(200, { ok: true });
    } catch (e) {
      return reply(e instanceof Refused ? e.code : 400, { error: e instanceof Refused ? e.message : 'Bad request' });
    }
  };

  // ---- from the host ----
  const status = (): PartyStatus => {
    const now = here();
    return {
      people: now.filter((p) => p.name).map((p) => p.name),
      guests: now.filter((p) => !p.name).length,
      messages: [
        ...recent().map(plain),
        ...[...ratingLines].map(([item, line]): PartyMessage => ({
          id: line.id,
          at: line.at,
          from: '',
          kind: 'rating',
          ...ratingText(line, ratings.totals(item)),
        })),
      ].sort((a, b) => a.at - b.at || a.id - b.id),
      requests: requests.map(({ id, at, from, text, state }) => ({ id, at, from, text, state })),
      settings,
      canRequest,
    };
  };

  return {
    events,
    say,
    status,
    /** Something about the station changed: the pages ask for it now instead of at their next look. */
    stationChanged: () => {
      for (const p of people.values()) for (const page of p.pages) write(page, 'station', 0);
      tellRatings();
    },
    /** The number the page knows a track by. */
    trackId: (item: string) => ratings.id(item),
    hostSays: (raw: unknown): boolean => {
      const text = cleanLine(raw, MESSAGE_MAX);
      if (text) add('Host', text, 'host');
      return Boolean(text);
    },
    remove: (id: unknown) => {
      messages = messages.filter((m) => m.id !== id);
      for (const [item, line] of ratingLines) if (line.id === id) ratingLines.delete(item);
      tellChat();
    },
    note: (text: string) => {
      if (settings.chat) add('', text, 'note');
    },
    request: (id: unknown): SongRequest | undefined => requests.find((r) => r.id === id),
    setRequest: (id: number, state: RequestState) => {
      requests = requests.map((r) => (r.id === id ? { ...r, state } : r));
      tellRoom();
    },
    settings: () => settings,
    setSettings: (next: PartySettings) => {
      settings = { chat: next.chat, requests: next.requests, upNext: next.upNext, ratings: next.ratings };
      tellRoom();
      tellChat();
      tellRatings();
      if (!settingsFile) return;
      try {
        mkdirSync(dirname(settingsFile), { recursive: true });
        writeFileSync(`${settingsFile}.tmp`, JSON.stringify(settings));
        renameSync(`${settingsFile}.tmp`, settingsFile);
      } catch (e) {
        console.error('Could not save the party settings:', (e as Error).message);
      }
    },
    /** The link was replaced: everybody is cut off, and what they wrote goes with them. Requests stay with the host. */
    reset: () => {
      for (const p of people.values()) for (const page of p.pages) page.destroy();
      people.clear();
      messages = [];
      ratingLines.clear();
    },
    close: () => {
      clearInterval(ping);
      for (const p of people.values()) for (const page of p.pages) page.destroy();
    },
  };
};

export type Party = ReturnType<typeof createParty>;
