// The built page and its files. They are small, so each is kept in memory once read, with a gzip copy for text.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.map': 'application/json',
  '.webmanifest': 'application/manifest+json',
  // Firefox offers to install the extension only with this type.
  '.xpi': 'application/x-xpinstall',
};
const TEXT = new Set(['.html', '.js', '.css', '.svg', '.json', '.map', '.webmanifest']);

/** What the page may load and from where. The frames are the players of `lib/embed.ts`, shown only when asked for. */
export const PAGE_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "manifest-src 'self'",
  'frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://w.soundcloud.com',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const HEADERS = {
  'Content-Security-Policy': PAGE_CSP,
  'X-Content-Type-Options': 'nosniff',
  // Not stricter: YouTube's player refuses to play without the page's origin.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

interface Kept {
  stamp: string;
  body: Buffer;
  packed?: Buffer;
  etag: string;
}

export const createStatic = (staticDir: string) => {
  const kept = new Map<string, Kept>();

  const load = async (file: string): Promise<Kept | undefined> => {
    const st = await stat(file).catch(() => undefined);
    if (!st?.isFile()) return undefined;
    const stamp = `${st.size}-${st.mtimeMs}`;
    const had = kept.get(file);
    if (had?.stamp === stamp) return had;
    const body = await readFile(file);
    const packed = TEXT.has(extname(file)) && body.length > 1024 ? await promisify(gzip)(body) : undefined;
    // Weak: the same page, packed or not.
    const now = { stamp, body, packed, etag: `W/"${createHash('sha256').update(body).digest('base64url').slice(0, 22)}"` };
    kept.set(file, now);
    return now;
  };

  return async (req: IncomingMessage, res: ServerResponse, path: string) => {
    let rel: string;
    try {
      rel = decodeURIComponent(path);
    } catch {
      return void res.writeHead(400).end();
    }
    let file = normalize(join(staticDir, rel));
    if (file !== staticDir && !file.startsWith(staticDir + sep)) return void res.writeHead(403).end();
    // The build puts a hash of the content in these names, so a name never changes its content.
    const hashed = file.startsWith(join(staticDir, 'assets') + sep);
    let found = rel.includes('\0') ? undefined : await load(file);
    if (!found) {
      // These must not come back as the page: Firefox would report a broken add-on, and a tab left open during an
      // update would run HTML as a script.
      if (hashed || extname(file) === '.xpi') return void res.writeHead(404).end('Not found');
      file = join(staticDir, 'index.html'); // SPA fallback
      found = await load(file);
    }
    if (!found) return void res.writeHead(404).end('Frontend not built. Run `npm run build`.');
    const headers = {
      ...HEADERS,
      'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
      ETag: found.etag,
      ...(found.packed && { Vary: 'Accept-Encoding' }),
    };
    const known = (req.headers['if-none-match'] ?? '').split(',').map((t) => t.trim());
    if (known.includes(found.etag)) return void res.writeHead(304, headers).end();
    const packed = /\bgzip\b(?!\s*;\s*q=0(\.0*)?\s*(,|$))/.test(String(req.headers['accept-encoding'] ?? '')) ? found.packed : undefined;
    const body = packed ?? found.body;
    res.writeHead(200, {
      ...headers,
      'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
      'Content-Length': body.length,
      ...(packed && { 'Content-Encoding': 'gzip' }),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
};
