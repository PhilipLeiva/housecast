import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCookieRefresh } from '../plugins/download/server/cookie-refresh';
import { downloadConfigFromEnv } from '../plugins/download/server/config';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hc-refresh-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const call = (method: string, refreshDir = dir) => {
  let status = 0;
  let body = '';
  const res = {
    writeHead: (s: number) => {
      status = s;
      return res;
    },
    end: (b: string) => {
      body = String(b);
    },
    setHeader: () => res,
  };
  createCookieRefresh({ ...downloadConfigFromEnv({ COOKIES_REFRESH_DIR: refreshDir }), downloadDir: '', dataDir: '' }).handle(
    { method, headers: {} } as IncomingMessage,
    res as unknown as ServerResponse,
  );
  return { status, body: JSON.parse(body) };
};

describe('cookie refresh request', () => {
  it('is refused when the helper on the PC is not running or has stopped', () => {
    expect(call('POST').status).toBe(503);
    writeFileSync(join(dir, 'alive'), 'x');
    const old = new Date(Date.now() - 600_000);
    utimesSync(join(dir, 'alive'), old, old);
    expect(call('POST').status).toBe(503);
  });

  it('leaves only an id for the helper and hands back its answer', () => {
    writeFileSync(join(dir, 'alive'), 'x');
    const { status, body } = call('POST');
    expect(status).toBe(202);
    expect(readFileSync(join(dir, 'request'), 'utf8')).toBe(body.id);
    expect(call('GET').body.result).toBeNull();
    writeFileSync(join(dir, 'result.json'), JSON.stringify({ id: body.id, ok: true, message: 'done' }));
    expect(call('GET').body.result).toEqual({ id: body.id, ok: true, message: 'done' });
  });

  it('is off without a shared folder', () => {
    expect(call('POST', '').status).toBe(404);
  });
});
