// What is known about each file of the library: its dates and where it came from. Pure parts, shared by the server
// (server/library.ts keeps the records) and whoever reads `GET /api/library`. No DOM and no Node here.

import { embedFor } from './embed.ts';

/** Where a file came from. */
export interface Source {
  /**
   * `download`: told by yt-dlp when the file was made. `tags`: read from the file later, for one that was there before.
   * `upload`: sent from the user's computer; `url` is then what its tags say, if they say it.
   */
  from: 'download' | 'tags' | 'upload';
  url?: string;
  /** yt-dlp's name of the site ("Youtube") and the site's own id for the item: together they tell two copies of one thing. */
  site?: string;
  id?: string;
  title?: string;
  channel?: string;
  channelId?: string;
  /** The playlist it was downloaded as part of. */
  playlistId?: string;
  playlist?: string;
}

/** Times are ISO 8601 in UTC, days are YYYY-MM-DD. What is not known is left out, never guessed. */
export interface FileRecord {
  /** When the app first saw the file here. For one that was there before records were kept, `before` is set too. */
  firstSeenAt: string;
  /** The file is older than the records, so `firstSeenAt` says nothing about when it was added. */
  before?: true;
  /** When the app finished downloading it. Missing: not downloaded by this app, or before records were kept. */
  downloadedAt?: string;
  /** When it was uploaded into the library. Not `uploadedAt`, the time a site published it. */
  addedAt?: string;
  /** Last change of its tags or cover in the app. */
  editedAt?: string;
  /** When it was moved to the trash folder. The record moves along, and comes back if the file does. */
  deletedAt?: string;
  /** Not found since then (deleted or renamed outside the app). */
  missingSince?: string;
  /** Day (and time, if the site tells) it was put online. */
  uploaded?: string;
  uploadedAt?: string;
  /** Day the work was released, if the site tells. */
  released?: string;
  /** For files this app did not download: the file's own modified time when first seen, a hint and no more. */
  fileDate?: string;
  /** Likewise its date tag as written: a year or a day, of release or of upload. */
  dateTag?: string;
  source?: Source;
  /** Size and modified time (ms): how a renamed file is known again. */
  size: number;
  modified: number;
  /** The tags of a file that was not downloaded here have been read. */
  checked?: true;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const text = (v: unknown, max = 300): string | undefined => {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, max) : undefined;
};

/** yt-dlp's YYYYMMDD as YYYY-MM-DD, if it is a real day. */
export const day = (v: unknown): string | undefined => {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(typeof v === 'string' ? v : '');
  if (!m) return undefined;
  const out = `${m[1]}-${m[2]}-${m[3]}`;
  const date = new Date(`${out}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(out) ? out : undefined;
};

const moment = (seconds: unknown): string | undefined => {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return undefined;
  const date = new Date(seconds * 1000);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

/** A web address without a user name or password in it. */
export const webLink = (v: unknown): string | undefined => {
  if (typeof v !== 'string' || v.length > 2048) return undefined;
  try {
    const url = new URL(v.trim());
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (!url.username && !url.password) return v.trim();
    url.username = url.password = '';
    return url.href;
  } catch {
    return undefined;
  }
};

/**
 * The line yt-dlp's `--download-archive` holds for this source ("youtube dQw4w9WgXcQ"), so that it can be told to skip it.
 * A link read from a file's tags has no id of its own; only YouTube's can be worked out from the address. yt-dlp's
 * "Generic" ids are file names, which say nothing across sites, so those are left out.
 */
export const archiveLine = ({ site, id, url }: Source): string | undefined => {
  if (site && id) return site === 'Generic' || /\s/.test(id) ? undefined : `${site.toLowerCase()} ${id}`;
  const embed = url ? embedFor(url) : undefined;
  const video = embed?.site === 'YouTube' ? /\/embed\/([\w-]{11})$/.exec(embed.src)?.[1] : undefined;
  return video ? `youtube ${video}` : undefined;
};

/** The fields asked of yt-dlp for every finished file. */
export const REPORT_FIELDS = [
  ...['filepath', 'webpage_url', 'extractor_key', 'id', 'title', 'channel', 'channel_id', 'uploader', 'uploader_id'],
  ...['upload_date', 'timestamp', 'release_date', 'release_timestamp', 'playlist_id', 'playlist_title'],
];

export interface Report {
  /** As yt-dlp wrote it. */
  path: string;
  about: Pick<FileRecord, 'uploaded' | 'uploadedAt' | 'released' | 'source'>;
}

/** One line of yt-dlp's report on a finished file; undefined if it cannot be used. */
export const parseReport = (line: string): Report | undefined => {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (!isRecord(raw) || typeof raw.filepath !== 'string' || !raw.filepath) return undefined;
  const uploadedAt = moment(raw.timestamp);
  const url = webLink(raw.webpage_url);
  return {
    path: raw.filepath,
    about: defined({
      uploaded: day(raw.upload_date) ?? uploadedAt?.slice(0, 10),
      uploadedAt,
      released: day(raw.release_date) ?? moment(raw.release_timestamp)?.slice(0, 10),
      source: url
        ? defined<Source>({
            from: 'download',
            url,
            site: text(raw.extractor_key),
            id: text(raw.id),
            title: text(raw.title),
            channel: text(raw.channel) ?? text(raw.uploader),
            channelId: text(raw.channel_id) ?? text(raw.uploader_id),
            playlistId: text(raw.playlist_id),
            playlist: text(raw.playlist_title),
          })
        : undefined,
    }),
  };
};

/** Without the keys that have no value. */
export const defined = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
