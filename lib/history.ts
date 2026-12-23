// Saved history: pure helpers shared by the browser and the server. Stored in the browser, or in the container's
// data folder when there is one. Nothing here is ever sent to a third party.
import { cleanUrl } from './args.ts';
import { findLinks } from './notes.ts';
import { PLAYLIST_MODES, VIDEO_CONTAINERS, VIDEO_QUALITIES } from '../types.ts';

/** What was chosen last time, to restore with "Use again". Never paths, cookies, proxies or other secrets. */
export interface Snapshot {
  isAudioOnly?: boolean;
  videoQuality?: string;
  videoContainer?: string;
  playlistMode?: string;
  playlistItems?: string;
  subtitles?: boolean;
  subtitleLangs?: string;
  embedSubtitles?: boolean;
  sponsorBlock?: boolean;
  embedMetadata?: boolean;
  embedThumbnail?: boolean;
}

/** What the site says about a link (from a lookup). */
export interface LinkInfo {
  title: string;
  uploader?: string;
  /** Seconds. */
  duration?: number;
  /** Set for a playlist or channel page: how many items it lists. */
  count?: number;
  /** Names the small picture the container keeps for this link (`/api/thumb?id=`). Never an address of the site. */
  thumb?: string;
}

export type AttemptStatus = 'running' | 'done' | 'failed' | 'cancelled';

/** One run of a link in the container, and how it ended. */
export interface Attempt {
  /** The job's id. */
  id: string;
  at: number;
  status: AttemptStatus;
  error?: string;
}

/** What the page sends with a run, so that the container can keep it in the history itself. */
export interface RunRecord {
  command: string;
  info?: LinkInfo;
  options?: Snapshot;
}

export interface HistoryEntry {
  at: number;
  url: string;
  command: string;
  /** How it was used: copied to a terminal, run in the container, or saved in the old Notes tab. */
  via: 'copy' | 'run' | 'note';
  info?: LinkInfo;
  /** Kept past the length limit until it is unpinned. */
  pinned?: boolean;
  options?: Snapshot;
  /** Newest first. Only runs in the container say how they ended. */
  attempts?: Attempt[];
}

export const HISTORY_KEY = 'dl-commander-history';
/** Recent links that are not pinned. */
export const HISTORY_LIMIT = 25;
export const PINNED_LIMIT = 100;
/** Links still to be picked up (failed, or saved in the old Notes), kept past the recent limit. */
export const RETRY_LIMIT = 200;
export const ATTEMPTS_KEPT = 10;
const TEXT_MAX = 300;
export const THUMB_ID = /^[0-9a-f]{32}$/;

const BOOLEANS = [
  'isAudioOnly',
  'subtitles',
  'embedSubtitles',
  'sponsorBlock',
  'embedMetadata',
  'embedThumbnail',
] as const satisfies readonly (keyof Snapshot)[];
const choices: Record<string, readonly string[]> = {
  videoQuality: VIDEO_QUALITIES,
  videoContainer: VIDEO_CONTAINERS,
  playlistMode: PLAYLIST_MODES,
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max = TEXT_MAX): string | undefined => (typeof v === 'string' && v.length <= max ? v : undefined);

/** Only the known option keys with values of the right kind; anything else is dropped. */
export const cleanSnapshot = (raw: unknown): Snapshot | undefined => {
  if (!isRecord(raw)) return undefined;
  const out: Record<string, unknown> = {};
  for (const key of BOOLEANS) if (typeof raw[key] === 'boolean') out[key] = raw[key];
  for (const [key, allowed] of Object.entries(choices)) if (typeof raw[key] === 'string' && allowed.includes(raw[key])) out[key] = raw[key];
  for (const key of ['playlistItems', 'subtitleLangs']) {
    const value = text(raw[key], 100);
    if (value !== undefined) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
};

export const cleanInfo = (raw: unknown): LinkInfo | undefined => {
  if (!isRecord(raw)) return undefined;
  const title = text(raw.title);
  if (!title?.trim()) return undefined;
  const info: LinkInfo = { title: title.trim() };
  const uploader = text(raw.uploader, 120);
  if (uploader?.trim()) info.uploader = uploader.trim();
  if (typeof raw.duration === 'number' && Number.isFinite(raw.duration) && raw.duration > 0) info.duration = Math.round(raw.duration);
  if (typeof raw.count === 'number' && Number.isInteger(raw.count) && raw.count > 0) info.count = raw.count;
  if (typeof raw.thumb === 'string' && THUMB_ID.test(raw.thumb)) info.thumb = raw.thumb;
  return info;
};

const STATUSES: readonly string[] = ['running', 'done', 'failed', 'cancelled'];

const cleanAttempts = (raw: unknown): Attempt[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const out = raw.flatMap((a): Attempt[] => {
    if (!isRecord(a) || typeof a.id !== 'string' || typeof a.at !== 'number' || !STATUSES.includes(a.status as string)) return [];
    const error = text(a.error);
    return [{ id: a.id, at: a.at, status: a.status as AttemptStatus, ...(error ? { error } : {}) }];
  });
  return out.length ? out.slice(0, ATTEMPTS_KEPT) : undefined;
};

const cleanEntry = (e: unknown): HistoryEntry | undefined => {
  if (!isRecord(e) || typeof e.at !== 'number' || typeof e.url !== 'string' || typeof e.command !== 'string') return undefined;
  if (e.via !== 'copy' && e.via !== 'run' && e.via !== 'note') return undefined;
  const entry: HistoryEntry = { at: e.at, url: e.url, command: e.command, via: e.via };
  const info = cleanInfo(e.info);
  if (info) entry.info = info;
  if (e.pinned === true) entry.pinned = true;
  const options = cleanSnapshot(e.options);
  if (options) entry.options = options;
  const attempts = cleanAttempts(e.attempts);
  if (attempts) entry.attempts = attempts;
  return entry;
};

/** Links differing only in tracking parameters are the same link. */
export const linkKey = (url: string): string => cleanUrl(url, true);

/**
 * Says of an entry whether its link still has to be picked up: a run of it failed, or it was saved in the old Notes,
 * and no run of that link has downloaded it since.
 */
export const needsRetry = (list: readonly HistoryEntry[]): ((e: HistoryEntry) => boolean) => {
  const done = new Map<string, number>();
  for (const e of list)
    for (const a of e.attempts ?? []) if (a.status === 'done') done.set(linkKey(e.url), Math.max(a.at, done.get(linkKey(e.url)) ?? 0));
  return (e) => {
    const since = done.get(linkKey(e.url));
    if (e.via === 'note' && since === undefined) return true;
    return (e.attempts ?? []).some((a) => a.status === 'failed' && a.at > (since ?? -1));
  };
};

/** Newest first, with the recent ones capped; the pinned ones and those still to be picked up are kept. */
const trim = (list: HistoryEntry[]): HistoryEntry[] => {
  const retry = needsRetry(list);
  let recent = 0;
  let pinned = 0;
  let held = 0;
  return list.filter((e) => {
    if (e.pinned) return ++pinned <= PINNED_LIMIT;
    if (retry(e)) return ++held <= RETRY_LIMIT;
    return ++recent <= HISTORY_LIMIT;
  });
};

/** Newest first; the same URL and command moves to the top instead of repeating, keeping its pin and what is known. */
export const addEntry = (list: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] => {
  const before = list.find((e) => e.url === entry.url && e.command === entry.command);
  // A run takes over what is known of the link without a command (from the old Notes, or an earlier job).
  const bare = entry.via === 'run' ? list.filter((e) => e !== before && !e.command && linkKey(e.url) === linkKey(entry.url)) : [];
  const same = before ? [before, ...bare] : bare;
  const info = entry.info ?? before?.info ?? list.find((e) => e.url === entry.url && e.info)?.info;
  const attempts = [...(entry.attempts ?? []), ...same.flatMap((e) => e.attempts ?? [])]
    .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)
    .sort((a, b) => b.at - a.at)
    .slice(0, ATTEMPTS_KEPT);
  const merged: HistoryEntry = {
    ...entry,
    ...(info ? { info } : {}),
    ...(same.some((e) => e.pinned) ? { pinned: true } : {}),
    ...(attempts.length ? { attempts } : {}),
  };
  return trim([merged, ...list.filter((e) => !same.includes(e))]);
};

export const parseHistory = (value: string | null | unknown): HistoryEntry[] => {
  let raw: unknown = value;
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return trim(raw.map(cleanEntry).filter((e): e is HistoryEntry => e !== undefined));
};

/** Set how a run ended, on whichever entry holds it. */
export const endAttempt = (list: HistoryEntry[], id: string, status: AttemptStatus, error?: string): HistoryEntry[] =>
  trim(
    list.map((e) =>
      e.attempts?.some((a) => a.id === id)
        ? { ...e, attempts: e.attempts.map((a) => (a.id === id ? { id, at: a.at, status, ...(error ? { error } : {}) } : a)) }
        : e,
    ),
  );

/**
 * One-time move to a history that knows outcomes: the links written in the old notes, and how the runs the container
 * still knows of ended. A failed run whose link is no longer listed is added back.
 */
export const upgradeHistory = (
  list: HistoryEntry[],
  notes: { text: string; at: number },
  jobs: readonly (Attempt & { url: string })[],
): HistoryEntry[] => {
  const out = [...list];
  const known = (url: string) => out.filter((e) => linkKey(e.url) === linkKey(url));
  for (const url of findLinks(notes.text)) if (!known(url).length) out.push({ at: notes.at, url, command: '', via: 'note' });
  const noted = new Set(findLinks(notes.text).map(linkKey));
  // Oldest first, so each entry's attempts end up newest first.
  for (const { url, ...attempt } of [...jobs].sort((a, b) => a.at - b.at)) {
    let target = known(url).find((e) => e.via !== 'copy');
    if (!target) {
      const later = jobs.some((j) => j.status === 'done' && j.at > attempt.at && linkKey(j.url) === linkKey(url));
      if (attempt.status !== 'failed' || later) continue;
      target = { at: attempt.at, url, command: '', via: 'run' };
      out.push(target);
    }
    out[out.indexOf(target)] = { ...target, attempts: [attempt, ...(target.attempts ?? [])].slice(0, ATTEMPTS_KEPT) };
  }
  // A noted link that history only knows as a copied command is still marked as one to pick up.
  for (const [i, e] of out.entries())
    if (noted.has(linkKey(e.url)) && known(e.url).every((x) => x.via === 'copy') && known(e.url)[0] === e) out[i] = { ...e, via: 'note' };
  return trim(out.sort((a, b) => b.at - a.at));
};

/** The changes a client can ask for, so two devices never overwrite each other's whole list. */
export type HistoryOp =
  | { op: 'add'; entry: HistoryEntry }
  | { op: 'info'; url: string; info: LinkInfo }
  | { op: 'pin'; url: string; command: string; pinned: boolean }
  | { op: 'remove'; url: string; command: string }
  | { op: 'clear' };

export const parseOp = (raw: unknown): HistoryOp | undefined => {
  if (!isRecord(raw)) return undefined;
  switch (raw.op) {
    case 'add': {
      const entry = cleanEntry(raw.entry);
      return entry && { op: 'add', entry };
    }
    case 'info': {
      const info = cleanInfo(raw.info);
      return info && typeof raw.url === 'string' ? { op: 'info', url: raw.url, info } : undefined;
    }
    case 'pin':
      return typeof raw.url === 'string' && typeof raw.command === 'string' && typeof raw.pinned === 'boolean'
        ? { op: 'pin', url: raw.url, command: raw.command, pinned: raw.pinned }
        : undefined;
    case 'remove':
      return typeof raw.url === 'string' && typeof raw.command === 'string'
        ? { op: 'remove', url: raw.url, command: raw.command }
        : undefined;
    case 'clear':
      return { op: 'clear' };
    default:
      return undefined;
  }
};

export const applyOp = (list: HistoryEntry[], op: HistoryOp): HistoryEntry[] => {
  switch (op.op) {
    case 'add':
      return addEntry(list, op.entry);
    case 'info':
      return list.map((e) => (e.url === op.url ? { ...e, info: op.info } : e));
    case 'pin':
      return trim(
        list.map((e) => {
          if (e.url !== op.url || e.command !== op.command) return e;
          const { pinned: _was, ...rest } = e;
          return op.pinned ? { ...rest, pinned: true } : rest;
        }),
      );
    case 'remove':
      return list.filter((e) => !(e.url === op.url && e.command === op.command));
    case 'clear':
      return [];
  }
};

/** The option values worth restoring, taken from the current settings. */
export const snapshotOf = (config: Record<string, unknown>): Snapshot | undefined => cleanSnapshot(config);

export const formatDuration = (seconds: number): string => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
