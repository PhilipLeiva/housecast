// Searches that leave this machine (tag, cover and lyrics lookup). They share one rate limit.
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { createCoverSearch } from './coverLookup.ts';
import { lookup, parseLookup } from './lookup.ts';
import { lookupLyrics, parseLyricsLookup } from './lyricsLookup.ts';
import { readJson } from './json.ts';
import type { ServerConfig } from './config.ts';
import { send } from './http.ts';
import { MAX_QUERY_LENGTH } from '../lib/lookup.ts';

export const createLookups = (cfg: ServerConfig) => {
  const lookups: number[] = [];
  const covers = createCoverSearch(cfg.lookupSources);
  /** Shared by every lookup that leaves this machine. Apple allows about 20 searches a minute. */
  const tooManyLookups = () => {
    const now = Date.now();
    while (lookups.length && now - lookups[0] > 60_000) lookups.shift();
    if (lookups.length >= 15) return true;
    lookups.push(now);
    return false;
  };

  /** POST /api/lyrics-lookup: lyrics for an artist and title from LRCLIB. JSON only, like the tag lookup. */
  const handleLyricsLookup = async (req: IncomingMessage, res: ServerResponse) => {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let query;
    try {
      query = parseLyricsLookup(await readJson(req));
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    if (tooManyLookups()) return send(res, 429, { error: 'Too many lookups. Wait a minute.' });
    return send(res, 200, await lookupLyrics(cfg.lookupSources.lrclib, query.artist, query.title, query.duration));
  };

  /** POST /api/lookup. A POST with JSON, so another site cannot make the browser send searches. */
  const handleLookup = async (req: IncomingMessage, res: ServerResponse) => {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let query;
    try {
      query = parseLookup(await readJson(req));
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    if (tooManyLookups()) return send(res, 429, { error: 'Too many lookups. Wait a minute.' });
    return send(res, 200, await lookup(cfg.lookupSources, query.artist, query.title));
  };

  /** POST /api/cover-lookup: cover pictures for a song. JSON only, like the tag lookup. */
  const handleCoverLookup = async (req: IncomingMessage, res: ServerResponse) => {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let query;
    let album = '';
    try {
      const body = await readJson(req);
      query = parseLookup(body);
      const given = (body as { album?: unknown }).album;
      if (typeof given === 'string') album = given.slice(0, MAX_QUERY_LENGTH);
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    if (tooManyLookups()) return send(res, 429, { error: 'Too many lookups. Wait a minute.' });
    return send(res, 200, await covers.search(query.artist, query.title, album));
  };

  /**
   * GET /api/cover-image?id=&size=: one picture of an earlier search. Only those can be asked for, never an address, so
   * it does not count towards the limit.
   */
  const handleCoverImage = async (req: IncomingMessage, res: ServerResponse) => {
    const query = new URL(req.url ?? '', 'http://x').searchParams;
    const art = await covers.picture(query.get('id') ?? '', query.get('size') === 'full' ? 'full' : 'thumb').catch(() => undefined);
    if (!art) return send(res, 404, { error: 'No picture' });
    res.writeHead(200, {
      'Content-Type': art.type,
      'Content-Length': art.data.length,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': 'sandbox',
    });
    res.end(art.data);
  };

  /** GET /api/cover-size?id=: width and height of the full picture of an earlier search. */
  const handleCoverSize = async (req: IncomingMessage, res: ServerResponse) => {
    const id = new URL(req.url ?? '', 'http://x').searchParams.get('id') ?? '';
    const size = await covers.dimensions(id).catch(() => undefined);
    return size ? send(res, 200, size) : send(res, 404, { error: 'No picture' });
  };

  return {
    lyrics: handleLyricsLookup,
    tags: handleLookup,
    covers: handleCoverLookup,
    coverImage: handleCoverImage,
    coverSize: handleCoverSize,
  };
};
