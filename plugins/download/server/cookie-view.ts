// GET /api/cookies: what the mounted cookies.txt says, so the user can check with their own eyes that it was refreshed.
// Values are never sent: only the first characters and the length, enough to tell two logins apart.
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { send } from '../../../server/plugin.ts';
import type { DownloadConfig } from './config.ts';

export interface CookieRow {
  domain: string;
  name: string;
  /** Unix seconds; 0 for a session cookie. */
  expires: number;
  secure: boolean;
  httpOnly: boolean;
  /** First 3 characters and then dots: never the whole value. */
  preview: string;
  length: number;
}

export interface CookieView {
  present: boolean;
  /** Path inside the container. */
  path: string;
  modified: string | null;
  size: number;
  /** Lines that are neither comments nor a valid cookie. */
  skipped: number;
  cookies: CookieRow[];
}

/** Parses a Netscape cookies.txt (7 tab-separated fields; `#HttpOnly_` prefixes the domain). */
export const parseCookies = (text: string): { cookies: CookieRow[]; skipped: number } => {
  const cookies: CookieRow[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\r$/, '');
    if (!line.trim()) continue;
    const httpOnly = line.startsWith('#HttpOnly_');
    if (line.startsWith('#') && !httpOnly) continue;
    const f = (httpOnly ? line.slice('#HttpOnly_'.length) : line).split('\t');
    const expires = Number(f[4]);
    if (f.length < 7 || !f[0] || !f[5] || !Number.isFinite(expires)) {
      skipped++;
      continue;
    }
    const value = f.slice(6).join('\t');
    cookies.push({
      domain: f[0],
      name: f[5],
      expires,
      secure: f[3]?.toUpperCase() === 'TRUE',
      httpOnly,
      preview: value.slice(0, 3) + (value.length > 3 ? '…' : ''),
      length: value.length,
    });
  }
  cookies.sort((a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name));
  return { cookies, skipped };
};

export const createCookieView = (cfg: DownloadConfig) => ({
  handle: (_req: IncomingMessage, res: ServerResponse) => {
    const path = cfg.cookiesFile;
    if (!path || !existsSync(path)) {
      const empty: CookieView = { present: false, path, modified: null, size: 0, skipped: 0, cookies: [] };
      return send(res, 200, empty);
    }
    try {
      const st = statSync(path);
      if (st.size > 2_000_000) return send(res, 413, { error: 'The cookies file is larger than 2 MB' });
      const view: CookieView = {
        present: true,
        path,
        modified: st.mtime.toISOString(),
        size: st.size,
        ...parseCookies(readFileSync(path, 'utf8')),
      };
      return send(res, 200, view);
    } catch (e) {
      return send(res, 500, { error: `Could not read the cookies file: ${(e as Error).message}` });
    }
  },
});
