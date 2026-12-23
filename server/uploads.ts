// Files sent from the user's computer into the library, and the history of them (DATA_DIR/uploads.json).
//
// A file is written to disk as it arrives, under a hidden name ending in `.part` that the file list, the library records
// and the backup skip. Only a file with sound or video in it, and that is not here yet, gets its real name.
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, createReadStream, createWriteStream, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { rm, statfs } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { cleanName, fileSize, UPLOAD_ID, UPLOADS_KEPT, type UploadEntry, type UploadInfo } from '../lib/uploads.ts';
import type { ServerConfig } from './config.ts';
import type { FileInfo } from './files.ts';
import { send } from './http.ts';
import type { Library } from './library.ts';
import { hasMedia, type Tools } from './tags.ts';

const PART = /^\.dlc-upload-[\w-]+\.part$/;
/** Uploads never fill the disk further than this. */
const KEEP_FREE = 1024 ** 3;
/** An upload that sends nothing for this long is given up. */
const IDLE_MS = 2 * 60_000;
/** How long a look through the folder serves for finding copies: an album is not worth one look per song. */
const LISTING_MS = 30_000;

class Refused extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

const hashOf = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
};

export const createUploads = (
  cfg: ServerConfig,
  { tools, library, everyFile }: { tools: Tools; library: Library; everyFile: () => Promise<FileInfo[]> },
) => {
  const file = cfg.dataDir ? join(cfg.dataDir, 'uploads.json') : '';
  const maxBytes = cfg.uploadMaxMb * 1024 * 1024;
  /** Requests whose file is arriving now, with its size: they may take long, and the space is spoken for. */
  const arriving = new Map<IncomingMessage, number>();

  // Left behind by a restart in the middle of an upload.
  try {
    for (const name of readdirSync(cfg.downloadDir)) if (PART.test(name)) rmSync(join(cfg.downloadDir, name), { force: true });
  } catch {
    // No folder yet.
  }

  // ---- history ----
  /** Throws if the file is there but cannot be read, so that it is never overwritten with an empty list. */
  const read = (): UploadEntry[] => {
    if (!file || !existsSync(file)) return [];
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { entries?: unknown } | null;
    if (!Array.isArray(raw?.entries)) throw new Error('unknown format');
    return raw.entries as UploadEntry[];
  };
  const write = (entries: UploadEntry[]) => {
    mkdirSync(cfg.dataDir, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify({ version: 1, entries: entries.slice(0, UPLOADS_KEPT) }));
    renameSync(`${file}.tmp`, file);
  };
  /** A history that cannot be read or written never stops an upload. */
  const remember = (entry: UploadEntry) => {
    if (!file) return;
    try {
      write([entry, ...read()]);
    } catch (e) {
      console.error('Could not save the upload history:', (e as Error).message);
    }
  };

  // ---- files ----
  const freeBytes = async (): Promise<number> => {
    const disk = await statfs(cfg.downloadDir).catch(() => undefined);
    if (!disk) return Number.MAX_SAFE_INTEGER; // not told: the write itself will say
    const spoken = [...arriving.values()].reduce((a, b) => a + b, 0);
    return Math.max(0, disk.bavail * disk.bsize - KEEP_FREE - spoken);
  };

  let listing: { at: number; files: Promise<Pick<FileInfo, 'path' | 'size'>[]> } | undefined;
  /** The file in the library with the same content, if there is one. */
  const sameContent = async (size: number, hash: string): Promise<string | undefined> => {
    if (!listing || Date.now() - listing.at > LISTING_MS) listing = { at: Date.now(), files: everyFile() };
    for (const f of await listing.files) {
      if (f.size !== size) continue;
      if ((await hashOf(join(cfg.downloadDir, f.path)).catch(() => '')) === hash) return f.path;
    }
    return undefined;
  };

  /** Gives the finished file its name, or "Name (2)" and so on. Never over another file: the name is taken first. */
  const place = (part: string, name: string): string => {
    const ext = extname(name);
    for (let n = 1; ; n++) {
      const free = n === 1 ? name : `${name.slice(0, -ext.length)} (${n})${ext}`;
      const target = join(cfg.downloadDir, free);
      try {
        closeSync(openSync(target, 'wx'));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST' && n < 1000) continue;
        throw e;
      }
      try {
        renameSync(part, target);
      } catch (e) {
        rmSync(target, { force: true });
        throw e;
      }
      return free;
    }
  };

  /** One file at a time from here on: two copies sent together must not both find the library without them. */
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const mine = last.then(work, work);
    last = mine.catch(() => undefined);
    return mine;
  };

  const receive = async (req: IncomingMessage, name: string, size: number): Promise<Pick<UploadEntry, 'status' | 'path'>> => {
    const part = join(cfg.downloadDir, `.dlc-upload-${randomUUID()}.part`);
    const hash = createHash('sha256');
    try {
      mkdirSync(cfg.downloadDir, { recursive: true });
      await pipeline(
        req,
        async function* (source: AsyncIterable<Buffer>) {
          for await (const chunk of source) {
            hash.update(chunk);
            yield chunk;
          }
        },
        createWriteStream(part, { flags: 'wx' }),
      );
      if (!(await hasMedia(tools, part))) throw new Refused(415, 'No sound or video was found in this file.');
      const sum = hash.digest('hex');
      return await inTurn(async () => {
        const there = await sameContent(size, sum);
        if (there !== undefined) return { status: 'duplicate' as const, path: there };
        const path = place(part, name);
        library.uploaded(path);
        (await listing?.files.catch(() => undefined))?.push({ path, size });
        return { status: 'added' as const, path };
      });
    } finally {
      await rm(part, { force: true }).catch(() => undefined);
    }
  };

  /**
   * POST /api/upload?name=&batch=&keep=: the file itself is the body. `keep=0` leaves it out of the history. A refusal
   * before the file is read lets it run out unread: a browser only looks at the answer once it has sent everything.
   */
  const handleUpload = async (req: IncomingMessage, res: ServerResponse) => {
    const query = new URL(req.url ?? '', 'http://x').searchParams;
    const wanted = query.get('name') ?? '';
    const batch = query.get('batch') ?? '';
    const size = Number(req.headers['content-length'] ?? NaN);
    // Not a type a page elsewhere can send without the browser asking this server first.
    if (req.headers['content-type'] !== 'application/octet-stream')
      return send(res, 415, { error: 'Content-Type must be application/octet-stream' });
    if (!wanted || !UPLOAD_ID.test(batch) || !Number.isSafeInteger(size)) return send(res, 400, { error: 'Invalid upload' });

    const entry = { id: randomUUID(), batch, name: wanted.slice(0, 300), size };
    const ended = (how: Pick<UploadEntry, 'status' | 'path' | 'reason'>) => {
      if (query.get('keep') !== '0') remember({ ...entry, at: Date.now(), ...how });
    };
    try {
      const name = cleanName(wanted);
      if (!name) throw new Refused(415, 'This type of file cannot be added.');
      if (size === 0) throw new Refused(400, 'The file is empty.');
      if (size > maxBytes) throw new Refused(413, `Larger than ${fileSize(maxBytes)}, the most for one file.`);
      if (size > (await freeBytes())) throw new Refused(507, 'Not enough free space on the disk of the library.');
      arriving.set(req, size);
      req.socket.setTimeout(IDLE_MS, () => arriving.has(req) && req.destroy());
      const result = await receive(req, name, size);
      ended(result);
      return send(res, 200, result);
    } catch (e) {
      if (!req.complete && req.destroyed) {
        ended({ status: 'cancelled' });
        return;
      }
      const { code } = e as NodeJS.ErrnoException;
      const refused =
        e instanceof Refused
          ? e
          : code === 'ENOSPC'
            ? new Refused(507, 'The disk of the library is full.')
            : new Refused(500, 'The file could not be saved.');
      if (!(e instanceof Refused)) console.error('Upload:', (e as Error).message);
      ended({ status: 'failed', reason: refused.message });
      return send(res, refused.code, { error: refused.message });
    } finally {
      arriving.delete(req);
      req.socket.setTimeout(0);
      if (!arriving.size) void library.sync(); // reads the tags of the new files
    }
  };

  /** GET /api/uploads: the history and the limits. DELETE: clear it, or with `?batch=` leave out one group. */
  const handleList = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method === 'DELETE') {
      const batch = new URL(req.url ?? '', 'http://x').searchParams.get('batch');
      if (file && existsSync(file)) write(batch === null ? [] : read().filter((e) => e.batch !== batch));
    }
    const entries = read().map((e) =>
      e.path !== undefined && !existsSync(join(cfg.downloadDir, e.path)) ? { ...e, gone: true as const } : e,
    );
    return send(res, 200, { entries, maxBytes, freeBytes: await freeBytes() } satisfies UploadInfo);
  };

  return { handleUpload, handleList, isArriving: (req: IncomingMessage) => arriving.has(req) };
};
