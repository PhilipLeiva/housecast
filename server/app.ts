// API + static file server as a factory, so tests can start it. This file holds the server, sign-in,
// the Host/Origin check and the route table; everything else lives in its own module (see "the parts" in createApp) or in a plugin (see plugin.ts).
// Node >= 22.18 runs .ts directly (type stripping): import types with `type`, and use no enums.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { readJson } from './json.ts';
import { createPlaylists } from './playlists.ts';
import { createBackupApi } from './backup-api.ts';
import { createLookups } from './lookups.ts';
import { createFiles } from './files.ts';
import { createPlayback, parseRange } from './playback.ts';
import { createTagApi } from './tag-api.ts';
import { createLibrary } from './library.ts';
import { createLyrics } from './lyrics.ts';
import { createUploads } from './uploads.ts';
import { createLive } from './live.ts';
import { configFromEnv, type ServerConfig } from './config.ts';
import { send } from './http.ts';
import type { Plugin, PluginParts } from './plugin.ts';
import { createStatic } from './static.ts';
import { drawThumb } from './thumb.ts';

export { configFromEnv, parseRange, type ServerConfig };

const COOKIE_NAME = 'dlc_session';
/** Node ends a request that takes longer than `requestTimeout`; only uploads may take that long. */
const REQUEST_MS = 5 * 60_000;
const UPLOAD_MS = 12 * 3600_000;

const hostnameOf = (hostHeader: string | undefined) => (hostHeader ?? '').replace(/:\d+$/, '').toLowerCase();

const digest = (s: string) => createHash('sha256').update(s).digest();

export interface App {
  server: Server;
  /** Serves the live stream and nothing else; only when streaming is configured. */
  listener?: Server;
  /** Stop everything that runs and close the server. */
  close: () => Promise<void>;
}

export const createApp = (cfg: ServerConfig, plugins: readonly Plugin[] = []): App => {
  const failedLogins: number[] = [];
  /** What reads and rewrites tags, cover art and durations. */
  const tools = { ffmpeg: cfg.ffmpegBin, ffprobe: cfg.ffprobeBin };
  /** Files being saved right now: a delete or a second save of the same file has to wait. */
  const editing = new Set<string>();

  // ---- auth ----
  const sessionValue = cfg.authToken ? createHmac('sha256', cfg.authToken).update('dl-commander-session').digest('hex') : '';
  const cookieOf = (req: IncomingMessage): string => {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === COOKIE_NAME) return v.join('=');
    }
    return '';
  };
  const isAuthed = (req: IncomingMessage) => {
    if (!cfg.authToken) return true;
    const got = cookieOf(req);
    return got.length === sessionValue.length && timingSafeEqual(Buffer.from(got), Buffer.from(sessionValue));
  };
  /** Over https (a tunnel or proxy says so) the browser must never send the cookie in the clear. On plain http it could not keep it. */
  const cookieHeader = (req: IncomingMessage, value: string, maxAge: number) =>
    `${COOKIE_NAME}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;

  const originAllowed = (req: IncomingMessage) => {
    if (!cfg.allowedHosts.includes(hostnameOf(req.headers.host))) return false;
    const origin = req.headers.origin;
    if (origin) {
      try {
        if (new URL(origin).host.toLowerCase() !== (req.headers.host ?? '').toLowerCase()) return false;
      } catch {
        return false;
      }
    }
    return true;
  };

  // ---- the parts: each one is a module that owns its own files and routes ----
  const playlists = createPlaylists(cfg);
  const installed: { plugin: Plugin; parts: PluginParts }[] = [];
  const library = createLibrary(cfg, {
    tools,
    busy: () => installed.some(({ parts }) => parts.writing?.()),
    keepsLinks: () => installed.some(({ parts }) => parts.keepsLinks?.()),
  });
  const files = createFiles(cfg, { playlists, editing, library });
  const { resolveInside } = files;
  const uploads = createUploads(cfg, { tools, library, everyFile: files.everyFile });
  const playback = createPlayback(cfg, { resolveInside, tools });
  const tagApi = createTagApi({ resolveInside, tools, editing, onEdited: library.edited });
  const lyrics = createLyrics({ resolveInside });
  const lookups = createLookups(cfg);
  const backupApi = createBackupApi(cfg);
  for (const plugin of plugins) {
    const folders = { downloadDir: cfg.downloadDir, dataDir: cfg.dataDir };
    installed.push({ plugin, parts: plugin.create({ folders, library, drawThumb: (image) => drawThumb(cfg.ffmpegBin, image) }) });
  }
  const fetcher = installed.find(({ parts }) => parts.requests)?.parts.requests;
  const live = createLive(cfg, { playlists, resolveInside, tools, fetcher });
  const { station, listener } = live;

  // ---- routes ----
  const pluginHealth = async () =>
    Object.fromEntries(
      await Promise.all(
        installed.map(async ({ plugin, parts }) => [plugin.id, { name: plugin.name, ...(await parts.health?.()) }] as const),
      ),
    );

  const handleApi = async (req: IncomingMessage, res: ServerResponse, path: string) => {
    const method = req.method ?? 'GET';
    const authed = isAuthed(req);

    if (path === '/api/health' && method === 'GET') {
      if (!authed) return send(res, 200, { ok: true, authRequired: true, loggedIn: false });
      return send(res, 200, {
        ok: true,
        authRequired: Boolean(cfg.authToken),
        loggedIn: true,
        downloadDir: cfg.downloadDir,
        hostDownloadDir: cfg.hostDownloadHint || null,
        uploadMaxBytes: cfg.uploadMaxMb * 1024 * 1024,
        backup: Boolean(cfg.backupDir),
        stream: Boolean(station),
        hostBackupDir: cfg.hostBackupHint || null,
        plugins: await pluginHealth(),
      });
    }
    if (path === '/api/login' && method === 'POST') {
      if (!cfg.authToken) return send(res, 200, { ok: true });
      if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
        return send(res, 415, { error: 'Content-Type must be application/json' });
      const now = Date.now();
      while (failedLogins.length && now - failedLogins[0] > 60_000) failedLogins.shift();
      if (failedLogins.length >= 5) return send(res, 429, { error: 'Too many attempts. Wait a minute.' });
      let body: unknown;
      try {
        body = await readJson(req);
      } catch (e) {
        return send(res, 400, { error: (e as Error).message });
      }
      const token = typeof (body as { token?: unknown })?.token === 'string' ? (body as { token: string }).token : '';
      if (!timingSafeEqual(digest(token), digest(cfg.authToken))) {
        failedLogins.push(now);
        return send(res, 401, { error: 'Wrong token' });
      }
      return send(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, sessionValue, 30 * 24 * 3600) });
    }
    if (path === '/api/logout' && method === 'POST') return send(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, '', 0) });

    if (!authed) return send(res, 401, { error: 'Sign in required' });

    if (path === '/api/playlists' && (method === 'GET' || method === 'POST')) return await playlists.handle(req, res);
    if (path === '/api/stream' && (method === 'GET' || method === 'POST')) return await live.handleStream(req, res);
    if (path === '/api/party' && (method === 'GET' || method === 'POST')) return await live.handleParty(req, res);
    if (path === '/api/backup' && method === 'POST') return await backupApi.handle(req, res);
    if (path === '/api/lyrics-lookup' && method === 'POST') return await lookups.lyrics(req, res);
    if (path === '/api/lyrics' && method === 'POST') {
      return await lyrics.save(req, res, new URL(req.url ?? '', 'http://x').searchParams.get('path') ?? '');
    }
    if (path === '/api/lyrics' && method === 'GET') {
      return await lyrics.sidecar(res, new URL(req.url ?? '', 'http://x').searchParams.get('path') ?? '');
    }
    if (path === '/api/lookup' && method === 'POST') return await lookups.tags(req, res);
    if (path === '/api/cover-lookup' && method === 'POST') return await lookups.covers(req, res);
    if (path === '/api/cover-image' && method === 'GET') return await lookups.coverImage(req, res);
    if (path === '/api/cover-size' && method === 'GET') return await lookups.coverSize(req, res);
    if (path === '/api/library' && method === 'GET') return await library.handle(res);
    if (path === '/api/files' && method === 'GET') {
      const { files: listed, total } = await files.list();
      return send(res, 200, listed, { 'X-Total-Count': String(total) });
    }
    if (path === '/api/upload' && method === 'POST') return await uploads.handleUpload(req, res);
    if (path === '/api/uploads' && (method === 'GET' || method === 'DELETE')) return await uploads.handleList(req, res);
    if (path === '/api/file' && method === 'GET') {
      const rel = new URL(req.url ?? '', 'http://x').searchParams.get('path') ?? '';
      return await files.sendFile(res, rel);
    }
    if (path === '/api/file' && method === 'DELETE') {
      const rel = new URL(req.url ?? '', 'http://x').searchParams.get('path') ?? '';
      return await files.deleteFile(res, rel);
    }
    if (path === '/api/media' && (method === 'GET' || method === 'HEAD')) {
      const query = new URL(req.url ?? '', 'http://x').searchParams;
      return await playback.sendMedia(req, res, query.get('path') ?? '', query.get('as') === 'mp4');
    }
    if (path === '/api/convert' && (method === 'GET' || method === 'POST' || method === 'DELETE')) {
      return await playback.handleConvert(req, res);
    }
    if (
      (path === '/api/tags' && (method === 'GET' || method === 'POST')) ||
      (path === '/api/artwork' && (method === 'GET' || method === 'POST' || method === 'DELETE'))
    ) {
      return await tagApi.handle(req, res, path, new URL(req.url ?? '', 'http://x').searchParams.get('path') ?? '');
    }
    for (const { parts } of installed) if (await parts.handle(req, res, path)) return;
    return send(res, 404, { error: 'Not found' });
  };

  const serveStatic = createStatic(cfg.staticDir);

  const server = createServer(async (req, res) => {
    const late = setTimeout(() => !req.complete && !uploads.isArriving(req) && req.destroy(), REQUEST_MS).unref();
    res.once('close', () => clearTimeout(late));
    try {
      if (!originAllowed(req)) return send(res, 403, { error: 'Host or origin not allowed' });
      const path = new URL(req.url ?? '/', 'http://x').pathname;
      if (path.startsWith('/api/')) return await handleApi(req, res, path);
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
      await serveStatic(req, res, path);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'Internal error' });
    }
  });

  server.requestTimeout = UPLOAD_MS;
  server.headersTimeout = 60_000;

  const close = () =>
    new Promise<void>((ok) => {
      for (const { parts } of installed) parts.close?.();
      live.close();
      playback.close();
      server.closeAllConnections();
      server.close(() => void library.close().then(ok));
    });

  void library.sync();
  live.resume(); // last: it looks up files at once, with what is set up above
  return { server, listener, close };
};
