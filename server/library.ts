// The record of each file: when it was uploaded, downloaded, seen and edited, and where it came from. Recording only;
// what uses it reads `GET /api/library`. Kept in DATA_DIR/library.json, never sent to the listener port.
//
// Everything here comes after the thing it describes (a finished download, a delete, a saved tag), so a failure is
// logged and never stops that thing. The data cannot be made again: a file that cannot be read is left alone.
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join, posix, relative, sep } from 'node:path';
import { archiveLine, defined, webLink, type FileRecord, type Report } from '../lib/library.ts';
import { mediaType } from '../lib/media.ts';
import type { ServerConfig } from './config.ts';
import { send } from './http.ts';
import { EDIT_PREFIX, readAllTags, type Tools } from './tags.ts';

const VERSION = 1;
/** Records of files that are gone are kept this long: a drive that was not connected comes back with its records. */
const MISSING_KEPT_MS = 90 * 24 * 3600_000;
const FILES_MAX = 20_000;
const DEPTH_MAX = 8;
const TRASH = '.trash';
/** What yt-dlp and ffmpeg leave lying around while they work: `Song.f140.m4a`, `Song.temp.mp3`. */
const UNFINISHED = /\.(temp|f\d+[\w-]*)\.\w+$/;

interface Seen {
  size: number;
  modified: number;
}

const iso = (ms = Date.now()) => new Date(ms).toISOString();
const clean = (rel: string) => posix.normalize(rel);

export const createLibrary = (
  cfg: ServerConfig,
  {
    tools,
    busy,
    keepsLinks,
  }: {
    tools: Tools;
    /** A download is running: half-made files are about, so new ones are looked for later. */
    busy: () => boolean;
    /** Links may be copied from the tags of files that were there before. */
    keepsLinks: () => boolean;
  },
) => {
  const file = cfg.dataDir ? join(cfg.dataDir, 'library.json') : '';
  let records: Map<string, FileRecord> | undefined;
  /** The folder has not been looked through yet: every file found the first time is older than the records. */
  let first = false;
  let closed = false;

  if (file) {
    try {
      if (existsSync(file)) {
        const raw = JSON.parse(readFileSync(file, 'utf8')) as { version?: unknown; filled?: unknown; files?: unknown } | null;
        if (raw?.version !== VERSION || typeof raw.files !== 'object' || !raw.files) throw new Error('unknown format');
        records = new Map(Object.entries(raw.files as Record<string, FileRecord>));
        first = raw.filled !== true;
      } else {
        records = new Map();
        first = true;
      }
    } catch (e) {
      console.error('The library records cannot be read, so nothing is recorded:', (e as Error).message);
    }
  }

  const save = () => {
    if (!records || closed) return;
    mkdirSync(cfg.dataDir, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify({ version: VERSION, filled: !first, files: Object.fromEntries(records) }));
    renameSync(`${file}.tmp`, file);
  };
  /** Runs `change` and saves; whatever goes wrong is logged. */
  const record = (change: (all: Map<string, FileRecord>) => void) => {
    if (!records || closed) return;
    try {
      change(records);
      save();
    } catch (e) {
      console.error('Library records:', (e as Error).message);
    }
  };

  const look = (rel: string): Seen | undefined => {
    try {
      const st = statSync(join(cfg.downloadDir, rel));
      return st.isFile() ? { size: st.size, modified: st.mtimeMs } : undefined;
    } catch {
      return undefined;
    }
  };

  /**
   * What is here already, as yt-dlp archive lines with the file for each. Only files of the kind that is asked for
   * count (a video does not stand in for its audio), and only ones that are in the folder now: not the trash.
   */
  const have = async (audio: boolean): Promise<Map<string, string>> => {
    const out = new Map<string, string>();
    for (const [path, r] of [...(records ?? [])]) {
      const line = r.source && !r.deletedAt && !path.startsWith(`${TRASH}/`) ? archiveLine(r.source) : undefined;
      if (!line || out.has(line) || !mediaType(path)?.startsWith(audio ? 'audio/' : 'video/')) continue;
      const st = await stat(join(cfg.downloadDir, path)).catch(() => undefined);
      if (st?.isFile()) out.set(line, path);
    }
    return out;
  };

  /** A run is over. `keepSource` false (Keep history is off): the dates are recorded, the link and names are not. */
  const downloaded = (reports: Report[], startedAt: number, keepSource: boolean) => {
    if (!reports.length) return;
    record((all) => {
      for (const { path, about } of reports) {
        const seen = look(path);
        if (!seen) continue;
        const source = keepSource ? about.source : undefined;
        const dates = { uploaded: about.uploaded, uploadedAt: about.uploadedAt, released: about.released };
        const old = all.get(path);
        // Found by a look round while this run was making it: not a file from before.
        const known = old && Date.parse(old.firstSeenAt) < startedAt && !old.missingSince ? old : undefined;
        if (!known) {
          all.set(path, defined({ firstSeenAt: iso(), downloadedAt: iso(), ...dates, source, ...seen }));
          continue;
        }
        // yt-dlp leaves a file alone that is already there and reports it all the same. It keeps its dates; what was
        // not known is filled in, unless the name belongs to something else.
        const before = known.source;
        const same = !before || (before.id && about.source?.id ? before.id === about.source.id : before.url === about.source?.url);
        if (!same) continue;
        const better = source && before?.from !== 'download' ? source : before;
        all.set(path, defined({ ...known, ...dates, source: better, ...seen }));
      }
    });
  };

  /** Sent from the user's computer, under a name that was free: whatever was known under that name is another file. */
  const uploaded = (path: string) =>
    record((all) => {
      const seen = look(path);
      if (seen) all.set(path, { firstSeenAt: iso(), addedAt: iso(), source: { from: 'upload' }, ...seen });
    });

  /** Moved to the trash: the record goes along. */
  const trashed = (from: string, to: string) =>
    record((all) => {
      const old = all.get(clean(from));
      const seen = look(to);
      if (!old || !seen) return;
      all.delete(clean(from));
      all.set(to, { ...old, ...seen, deletedAt: iso() });
    });

  /** Its tags or cover were saved. */
  const edited = (rel: string) =>
    record((all) => {
      const path = clean(rel);
      const seen = look(path);
      if (seen) all.set(path, { ...(all.get(path) ?? { firstSeenAt: iso() }), ...seen, editedAt: iso() });
    });

  const walk = async (dir: string, out: Map<string, Seen>, depth = 0): Promise<void> => {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (out.size >= FILES_MAX || closed) return;
      if (e.name.startsWith(EDIT_PREFIX) || (depth === 0 && e.name === TRASH)) continue;
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < DEPTH_MAX) await walk(full, out, depth + 1);
      } else if (e.isFile() && mediaType(e.name) && !UNFINISHED.test(e.name)) {
        const st = await stat(full).catch(() => undefined);
        if (st) out.set(relative(cfg.downloadDir, full).split(sep).join('/'), { size: st.size, modified: st.mtimeMs });
      }
    }
  };

  /** Compare the records with the folder: files that came, went or were renamed outside the app. */
  const compare = async () => {
    const found = new Map<string, Seen>();
    await walk(cfg.downloadDir, found);
    if (!records || closed || busy()) return;
    const full = found.size >= FILES_MAX;
    let changed = first;
    const now = Date.now();
    for (const [path, old] of records) {
      const seen = found.get(path) ?? look(path);
      if (seen) {
        if (!old.missingSince && old.size === seen.size && old.modified === seen.modified) continue;
        const { missingSince: _back, ...rest } = old;
        records.set(path, { ...rest, ...seen });
      } else if (!old.missingSince) records.set(path, { ...old, missingSince: iso(now) });
      else if (!full && now - Date.parse(old.missingSince) > MISSING_KEPT_MS) records.delete(path);
      else continue;
      changed = true;
    }
    const print = (s: Seen) => `${s.size} ${s.modified}`;
    const by = (list: Iterable<[string, Seen]>) => {
      const out = new Map<string, string[]>();
      for (const [path, s] of list) out.set(print(s), [...(out.get(print(s)) ?? []), path]);
      return out;
    };
    const fresh = [...found].filter(([path]) => !records!.has(path) && look(path));
    const gone = by([...records].filter(([, r]) => r.missingSince));
    const came = by(fresh);
    for (const [path, seen] of fresh) {
      // The same size and time to the millisecond, and only one on either side: the same file under another name.
      const before = gone.get(print(seen));
      const [was] = before?.length === 1 && came.get(print(seen))?.length === 1 ? before : [];
      const old = was === undefined ? undefined : records.get(was);
      if (was !== undefined && old) {
        const { missingSince: _back, deletedAt: _restored, ...rest } = old;
        records.delete(was);
        records.set(path, rest);
      } else records.set(path, { firstSeenAt: iso(now), ...(first && { before: true }), fileDate: iso(seen.modified), ...seen });
      changed = true;
    }
    first = false;
    if (changed) save();
  };

  /** Files that were not downloaded here carry what is left of their story in their tags. One at a time, in no hurry. */
  const readTags = async () => {
    const todo = [...(records ?? [])].filter(([, r]) => !r.checked && !r.downloadedAt && !r.missingSince && !r.deletedAt);
    let unsaved = 0;
    for (const [path] of todo) {
      const tags = await readAllTags(tools, join(cfg.downloadDir, path)).catch(() => ({}) as Record<string, string>);
      const now = records?.get(path);
      if (closed) return;
      if (!now) continue;
      const url = keepsLinks() ? (webLink(tags.purl) ?? webLink(tags.comment)) : undefined;
      const dateTag = tags.date?.trim().slice(0, 40) || undefined;
      const source = url && !now.source?.url ? { ...(now.source ?? { from: 'tags' as const }), url } : now.source;
      records!.set(path, defined({ ...now, dateTag, source, checked: true }));
      if (++unsaved >= 50) {
        save();
        unsaved = 0;
      }
    }
    if (unsaved) save();
  };

  let running: Promise<void> | undefined;
  let again = false;
  /** Look round the folder now, or once more after the look that is under way. */
  const sync = (): Promise<void> => {
    if (!records || closed) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    const round = async () => {
      do {
        again = false;
        try {
          if (busy()) break; // the end of the download asks again
          await compare();
          await readTags();
        } catch (e) {
          console.error('Library records:', (e as Error).message);
        }
      } while (again && !closed);
    };
    running = round().finally(() => (running = undefined));
    return running;
  };

  /** GET /api/library: every record, by path. */
  const handle = async (res: ServerResponse) => {
    if (!file) return send(res, 404, { error: 'No data folder to keep records in' });
    if (!records) return send(res, 500, { error: 'The library records cannot be read' });
    await sync();
    return send(res, 200, { files: Object.fromEntries(records) });
  };

  return {
    have,
    downloaded,
    uploaded,
    trashed,
    edited,
    sync,
    handle,
    close: async () => {
      closed = true;
      await running;
    },
  };
};

export type Library = ReturnType<typeof createLibrary>;
