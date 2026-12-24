// POST /api/cookies/refresh: ask the PC to rewrite cookies.txt. The container cannot read the Firefox profile, so the
// two meet in a shared folder: a request file here, and scripts/watch-cookie-refresh.ps1 on the PC answering it.
// The request carries only an id: nothing sent from the page reaches the script.
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { send } from '../../../server/plugin.ts';
import type { DownloadConfig } from './config.ts';

/** The helper writes `alive` every 2 seconds; older than this and it is not running. */
const ALIVE_MS = 60_000;

export interface RefreshResult {
  id: string;
  ok: boolean;
  message: string;
}

export const createCookieRefresh = (cfg: DownloadConfig) => {
  const file = (name: string) => join(cfg.cookiesRefreshDir, name);

  const listening = () => {
    try {
      return Date.now() - statSync(file('alive')).mtimeMs < ALIVE_MS;
    } catch {
      return false;
    }
  };

  const result = (): RefreshResult | null => {
    try {
      const r = JSON.parse(readFileSync(file('result.json'), 'utf8')) as RefreshResult;
      return typeof r.id === 'string' && typeof r.ok === 'boolean'
        ? { id: r.id, ok: r.ok, message: String(r.message).slice(0, 300) }
        : null;
    } catch {
      return null; // none yet, or half written: the page asks again
    }
  };

  return {
    handle: (req: IncomingMessage, res: ServerResponse) => {
      if (!cfg.cookiesRefreshDir) return send(res, 404, { error: 'Refreshing cookies is not set up' });
      if (req.method === 'GET') return send(res, 200, { result: result() });
      if (!listening()) {
        return send(res, 503, {
          error: 'Nothing on your PC is listening. Run scripts\\schedule-refresh-cookies.ps1 there once, then try again.',
        });
      }
      const id = randomUUID();
      try {
        writeFileSync(file('request'), id);
      } catch (e) {
        return send(res, 500, { error: `Could not ask for a refresh: ${(e as Error).message}` });
      }
      return send(res, 202, { id });
    },
  };
};
