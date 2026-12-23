import { createReadStream } from 'node:fs';
import type { ServerResponse } from 'node:http';

export const send = (res: ServerResponse, code: number, body: unknown, headers: Record<string, string> = {}) => {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
};

/**
 * Send a file, or a part of it, after the headers. A read error only ends this answer: without a listener it would end the
 * whole server, and a live show with it. When the client leaves, the file is closed.
 */
export const sendStream = (res: ServerResponse, file: string, range?: { start: number; end: number }) => {
  const stream = createReadStream(file, range);
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
};
