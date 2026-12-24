// Saved history, the small pictures of checked links, and the link check (what a site says a link is, without downloading it).
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isValidUserAgent } from '../../../lib/args.ts';
import {
  addEntry,
  applyOp,
  endAttempt,
  parseHistory,
  parseOp,
  upgradeHistory,
  type Attempt,
  type AttemptStatus,
  type HistoryEntry,
} from '../../../lib/history.ts';
import { send, readJson } from '../../../server/plugin.ts';
import { lookupLink } from './linkinfo.ts';
import { createThumbs } from './thumbs.ts';
import type { DownloadConfig } from './config.ts';

export const createHistory = (cfg: DownloadConfig, drawThumb: (image: Buffer) => Promise<Buffer>) => {
  const historyFile = cfg.dataDir ? join(cfg.dataDir, 'history.json') : '';
  const thumbs = cfg.dataDir ? createThumbs(join(cfg.dataDir, 'thumbs'), drawThumb, { allowPrivate: cfg.allowPrivatePictures }) : undefined;
  /** Throws if the file exists but cannot be read, so that it is never overwritten with an empty list. */
  const readHistory = (): HistoryEntry[] =>
    existsSync(historyFile) ? parseHistory(JSON.parse(readFileSync(historyFile, 'utf8')) as unknown) : [];

  const writeHistory = (before: HistoryEntry[], entries: HistoryEntry[], cleared = false) => {
    mkdirSync(cfg.dataDir, { recursive: true });
    writeFileSync(`${historyFile}.tmp`, JSON.stringify(entries));
    renameSync(`${historyFile}.tmp`, historyFile);
    thumbs?.tidy(before, entries, cleared);
  };
  /** A change made by the server itself. A history that cannot be read or written never stops a download. */
  const update = (change: (list: HistoryEntry[]) => HistoryEntry[]) => {
    if (!historyFile) return;
    try {
      const before = readHistory();
      writeHistory(before, change(before));
    } catch (e) {
      console.error('Could not save the history:', (e as Error).message);
    }
  };

  /** A run was started from the page: keep its link with the command and options used. */
  const started = (url: string, record: unknown, id: string, at: number) => {
    const op = parseOp({ op: 'add', entry: { ...(record as object), at, url, via: 'run', attempts: [{ id, at, status: 'running' }] } });
    if (op?.op === 'add') update((list) => addEntry(list, op.entry));
  };
  const ended = (id: string, status: AttemptStatus, error?: string) => {
    if (!historyFile || !existsSync(historyFile)) return;
    update((list) => endAttempt(list, id, status, error?.slice(0, 300)));
  };

  /**
   * At the start: brings over, once, the links of the old Notes tab and the outcomes of the jobs still known; and marks
   * runs that a restart cut off. notes.json stays where it is.
   */
  const upgrade = (jobs: readonly (Attempt & { url: string })[]) => {
    if (!historyFile) return;
    const marker = join(cfg.dataDir, 'history-upgraded');
    const notesFile = join(cfg.dataDir, 'notes.json');
    try {
      const before = readHistory();
      let entries = before;
      if (!existsSync(marker)) {
        let notes = { text: '', at: Date.now() };
        if (existsSync(notesFile)) {
          const raw = JSON.parse(readFileSync(notesFile, 'utf8')) as { text?: unknown } | null;
          if (typeof raw?.text !== 'string') throw new Error('notes.json is not valid');
          notes = { text: raw.text, at: Math.round(statSync(notesFile).mtimeMs) };
        }
        // With history cleared or switched off, job links stay out of it.
        entries = upgradeHistory(entries, notes, before.length ? jobs : []);
      }
      for (const e of entries)
        for (const a of e.attempts ?? [])
          if (a.status === 'running') entries = endAttempt(entries, a.id, 'failed', 'Interrupted: the server restarted.');
      if (entries !== before && JSON.stringify(entries) !== JSON.stringify(before)) writeHistory(before, entries);
      if (!existsSync(marker) && existsSync(cfg.dataDir)) writeFileSync(marker, `${new Date().toISOString()}\n`);
    } catch (e) {
      console.error('Could not bring the notes into the history:', (e as Error).message);
    }
  };

  /** Links are being remembered: with "Keep history" off and the list cleared there are none. */
  const keepsLinks = (): boolean => {
    try {
      return Boolean(historyFile) && readHistory().length > 0;
    } catch {
      return false;
    }
  };

  /** GET: the list. POST one change (`add`, `info`, `pin`, `remove`, `clear`); the server applies it to its own copy. */
  const handleHistory = async (req: IncomingMessage, res: ServerResponse) => {
    if (!historyFile) return send(res, 404, { error: 'No data folder to keep history in' });
    if (req.method === 'GET') return send(res, 200, { entries: readHistory() });
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let op;
    try {
      op = parseOp(await readJson(req, 64 * 1024));
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    if (!op) return send(res, 400, { error: 'Invalid change' });
    // No await between reading and writing: two changes cannot interleave.
    const before = readHistory();
    const entries = applyOp(before, op);
    writeHistory(before, entries, op.op === 'clear');
    return send(res, 200, { entries });
  };

  /** GET /api/thumb?id=: the small picture of a checked link. */
  const handleThumb = (res: ServerResponse, id: string) => {
    const data = thumbs?.read(id);
    if (!data) return send(res, 404, { error: 'No picture' });
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Content-Length': data.length,
      // An id always names the same picture. Not for long, so a cleared history does not linger in the browser.
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
    });
    return res.end(data);
  };

  const webLink = (value: unknown): string | undefined => {
    try {
      const parsed = new URL(String(value ?? ''));
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
    } catch {
      return undefined;
    }
  };
  const checks: number[] = [];
  let checking = 0;
  /**
   * POST `{ url, useCookiesFile?, picture? }`: what the site says the link is. Starts no download. `picture` also keeps a
   * small copy of the site's picture; without it nothing is stored.
   */
  const handleLinkInfo = async (req: IncomingMessage, res: ServerResponse) => {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let body: { url?: unknown; useCookiesFile?: unknown; picture?: unknown; userAgent?: unknown } | null;
    try {
      body = (await readJson(req, 8 * 1024)) as typeof body;
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    const url = webLink(body?.url);
    if (!url) return send(res, 400, { error: 'Enter a web link (http or https).' });
    const agent = typeof body?.userAgent === 'string' ? body.userAgent.trim() : '';
    if (body?.userAgent !== undefined && (typeof body.userAgent !== 'string' || !isValidUserAgent(body.userAgent)))
      return send(res, 400, { error: 'userAgent is not valid' });
    const useCookies = body?.useCookiesFile === true;
    if (useCookies && !(cfg.cookiesFile && existsSync(cfg.cookiesFile)))
      return send(res, 400, { error: 'No cookies file is mounted in the container' });
    const now = Date.now();
    while (checks.length && now - checks[0] > 60_000) checks.shift();
    if (checks.length >= 20 || checking >= 2) return send(res, 429, { error: 'Too many checks. Wait a moment.' });
    checks.push(now);
    checking += 1;
    // yt-dlp may rewrite the cookie file it is given, and the mount is read-only: work on a private copy.
    const copy = useCookies ? join(tmpdir(), `dlc-cookies-${randomUUID()}.txt`) : undefined;
    try {
      if (copy) {
        copyFileSync(cfg.cookiesFile, copy);
        chmodSync(copy, 0o600);
      }
      const { info, picture } = await lookupLink({ bin: cfg.ytDlpBin, prefix: cfg.ytDlpPrefix, url, cookiesFile: copy, userAgent: agent });
      const thumb = body?.picture === true && picture ? await thumbs?.add(picture) : undefined;
      return send(res, 200, thumb ? { ...info, thumb } : info);
    } catch (e) {
      return send(res, 502, { error: (e as Error).message });
    } finally {
      checking -= 1;
      if (copy) rmSync(copy, { force: true });
    }
  };

  return { keepsLinks, started, ended, upgrade, handle: handleHistory, thumb: handleThumb, linkInfo: handleLinkInfo };
};
