// Browser-side client for the container API (server/index.ts).
import type { HistoryEntry, HistoryOp, LinkInfo, RunRecord } from './history';
import type { Sidecar } from './lyrics';
import type { LyricsLookupResult } from './lyricsLookup';
import type { LookupResult } from './lookup';
import type { PartyCommand, PartyStatus } from './party';
import type { Playlists } from './playlists';
import { IS_DEMO } from '../constants';
import type { CommandConfig } from '../types';
import type { MediaInfo, Tags } from './tags';
import type { UploadEntry, UploadInfo, UploadResult } from './uploads';
import { forgetTrackTags } from './trackInfo';

/** What the download plugin says about itself. */
export interface DownloadHealth {
  name?: string;
  ytDlp?: string | null;
  /** A cookies.txt is mounted in the container. */
  cookiesFile?: boolean;
  /** The PC can be asked to rewrite cookies.txt. */
  cookieRefresh?: boolean;
}

export interface Health {
  ok: boolean;
  authRequired: boolean;
  loggedIn: boolean;
  downloadDir?: string;
  /** Folder on the user's machine that is mounted at downloadDir, if the compose file says so. */
  hostDownloadDir?: string | null;
  /** The plugins of the container, by id. */
  plugins?: { download?: DownloadHealth };
  /** The largest file the Library takes, in bytes. */
  uploadMaxBytes?: number;
  /** A backup folder is mounted, so "Back up now" works. */
  backup?: boolean;
  /** A streaming server is set up, so playlists can be broadcast. */
  stream?: boolean;
  hostBackupDir?: string | null;
}

export interface JobSummary {
  id: string;
  url: string;
  status: JobStatus;
  startedAt: number;
  exitCode: number | null;
  /** Why it failed, on failed runs only. */
  error?: string;
}

export interface FileInfo {
  path: string;
  size: number;
  modified: number;
}

export type JobStatus = 'running' | 'done' | 'failed' | 'cancelled';

/** What the mounted cookies.txt says. Values are cut to a few characters by the server. */
export interface CookieRow {
  domain: string;
  name: string;
  expires: number;
  secure: boolean;
  httpOnly: boolean;
  preview: string;
  length: number;
}
export interface CookieView {
  present: boolean;
  path: string;
  modified: string | null;
  size: number;
  skipped: number;
  cookies: CookieRow[];
}

export const getCookieView = async (): Promise<CookieView> => {
  const res = await fetch('/api/cookies');
  const body = (await res.json().catch(() => null)) as (CookieView & { error?: string }) | null;
  if (!res.ok || !body) throw new Error(body?.error ?? `Could not read the cookies file (${res.status})`);
  return body;
};

/** Returns the id to look for in the result. */
export const askCookieRefresh = async (): Promise<string> => {
  const res = await fetch('/api/cookies/refresh', { method: 'POST' });
  const body = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
  if (!res.ok || !body?.id) throw new Error(body?.error ?? `Could not ask for a refresh (${res.status})`);
  return body.id;
};

/** The last refresh the PC finished, if any. */
export const getCookieRefresh = async (): Promise<{ id: string; ok: boolean; message: string } | null> => {
  const res = await fetch('/api/cookies/refresh');
  if (!res.ok) throw new Error(`Could not read the result (${res.status})`);
  return ((await res.json()) as { result: { id: string; ok: boolean; message: string } | null }).result;
};

export const fetchHealth = async (signal?: AbortSignal): Promise<Health | null> => {
  if (IS_DEMO) return null; // static demo: there is no server
  try {
    const res = await fetch('/api/health', { signal });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
    return (await res.json()) as Health;
  } catch {
    return null;
  }
};

/** Only these fields are sent: paths and binaries are fixed by the container. */
export const startJob = async (
  config: CommandConfig & { keepHistory?: boolean },
  useCookiesFile = false,
  again = false,
  /** Kept in the history with how the run ends; left out with "Keep history" off. */
  record?: RunRecord,
): Promise<{ id: string }> => {
  const body = {
    url: config.url,
    isAudioOnly: config.isAudioOnly,
    embedMetadata: config.embedMetadata,
    embedThumbnail: config.embedThumbnail,
    stripUrlParams: config.stripUrlParams,
    listFormats: config.listFormats,
    useQuickJS: config.useQuickJS,
    enableRemoteSolvers: config.enableRemoteSolvers,
    outputTemplate: config.outputTemplate,
    videoQuality: config.videoQuality,
    videoContainer: config.videoContainer,
    playlistMode: config.playlistMode,
    playlistItems: config.playlistItems,
    subtitles: config.subtitles,
    subtitleLangs: config.subtitleLangs,
    embedSubtitles: config.embedSubtitles,
    sponsorBlock: config.sponsorBlock,
    rateLimit: config.rateLimit,
    useArchive: config.useArchive,
    proxy: config.proxy,
    userAgent: config.userAgent,
    useCookiesFile,
    keepSource: config.keepHistory,
    again,
    record: config.keepHistory === false ? undefined : record,
  };
  const res = await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

export const cancelJob = (id: string) => fetch(`/api/jobs/${id}`, { method: 'DELETE' });

export interface FileListing {
  /** Newest first. */
  files: FileInfo[];
  /** How many files there are, which can be more than are listed. */
  total: number;
}

export const listFiles = async (): Promise<FileListing> => {
  const res = await fetch('/api/files');
  if (!res.ok) throw new Error('The files could not be read');
  const files = (await res.json()) as FileInfo[];
  return { files, total: Math.max(files.length, Number(res.headers.get('X-Total-Count'))) };
};

/** Moves one downloaded file to the trash folder. Throws with a message that can be shown. */
export const deleteFile = async (path: string): Promise<void> => {
  const res = await fetch(`/api/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
  if (res.ok) return;
  const data = await res.json().catch(() => ({}));
  throw new Error(data.error ?? `HTTP ${res.status}`);
};

const uploadList = async (res: Response): Promise<UploadInfo> => {
  const data = (await res.json().catch(() => null)) as (UploadInfo & { error?: string }) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? `Could not read the uploads (${res.status})`);
  return data;
};
export const getUploads = async (): Promise<UploadInfo> => uploadList(await fetch('/api/uploads'));
/** Takes uploads out of the history, all or one group. The files stay. */
export const forgetUploads = async (batch?: string): Promise<UploadInfo> =>
  uploadList(await fetch(`/api/uploads${batch ? `?batch=${encodeURIComponent(batch)}` : ''}`, { method: 'DELETE' }));

/** `final`: it is the file that will not do, so sending it again is no use. */
type UploadEnd = Partial<UploadResult> & Pick<UploadEntry, 'status' | 'reason'> & { final?: boolean };

/** Sends one file into the library. Not `fetch`, which does not tell how far an upload is. Never rejects. */
export const sendUpload = (
  file: File,
  { name, batch, keep }: { name: string; batch: string; keep: boolean },
  onSent: (bytes: number) => void,
): { done: Promise<UploadEnd>; cancel: () => void } => {
  const xhr = new XMLHttpRequest();
  const done = new Promise<UploadEnd>((ok) => {
    const failed = (reason: string) => ok({ status: 'failed', reason, final: [400, 413, 415].includes(xhr.status) });
    xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.onabort = () => ok({ status: 'cancelled' });
    xhr.onerror = () => failed('The connection to the container was lost.');
    xhr.onload = () => {
      let data: Partial<UploadResult> & { error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText) as typeof data;
      } catch {
        // Not from Housecast but from something in front of it.
      }
      if (xhr.status === 200 && data.status) return ok({ status: data.status, path: data.path });
      if (xhr.status === 413 && !data.error)
        return failed('Too large for the proxy or tunnel in front of Housecast. Open Housecast on its own computer to add this file.');
      if (xhr.status === 401) return failed('You are signed out. Sign in and try again.');
      failed(data.error ?? `The container did not take the file (${xhr.status}).`);
    };
    xhr.open('POST', `/api/upload?${new URLSearchParams({ name, batch, keep: keep ? '1' : '0' })}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.send(file);
  });
  return { done, cancel: () => xhr.abort() };
};

export const fileUrl = (path: string) => `/api/file?path=${encodeURIComponent(path)}`;

/** Inline, seekable stream of a downloaded media file (see `mediaType` in lib/media.ts for what is allowed). */
export const mediaUrl = (path: string) => `/api/media?path=${encodeURIComponent(path)}`;

export const artworkUrl = (path: string) => `/api/artwork?path=${encodeURIComponent(path)}`;
const tagsUrl = (path: string) => `/api/tags?path=${encodeURIComponent(path)}`;

const asInfo = async (res: Response): Promise<MediaInfo> => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};
export const getMediaInfo = async (path: string) => asInfo(await fetch(tagsUrl(path)));
export const saveTags = async (path: string, tags: Tags) => {
  const res = await fetch(tagsUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags }),
  });
  const info = await asInfo(res);
  forgetTrackTags(path);
  return info;
};

export const lookupTags = async (artist: string, title: string): Promise<LookupResult> => {
  const res = await fetch('/api/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artist, title }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

/** Copy notes, job history, downloads and these settings to the backup folder; the server verifies the copy. */
export const backUpNow = async (settings: string): Promise<{ name: string; files: number; bytes: number }> => {
  const res = await fetch('/api/backup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ settings }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

export const login = async (token: string): Promise<string | null> => {
  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (res.ok) return null;
  return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${res.status}`;
};

export const logout = () => fetch('/api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });

export const listJobs = async (): Promise<JobSummary[]> => {
  const res = await fetch('/api/jobs');
  return res.ok ? ((await res.json()) as JobSummary[]) : [];
};

export const getJob = async (id: string): Promise<{ lines: string[]; files: string[] }> => {
  const res = await fetch(`/api/jobs/${id}`);
  const data = res.ok ? ((await res.json()) as { lines?: string[]; files?: string[] }) : {};
  return { lines: data.lines ?? [], files: data.files ?? [] };
};

export const getHistory = async (): Promise<HistoryEntry[]> => {
  const res = await fetch('/api/history');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return Array.isArray(data.entries) ? data.entries : [];
};

/** The server applies the change to its own copy and answers with the whole list. */
export const sendHistoryOp = async (op: HistoryOp): Promise<HistoryEntry[]> => {
  const res = await fetch('/api/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(op) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return Array.isArray(data.entries) ? data.entries : [];
};

/** Ask the container what a link is. Nothing is downloaded; `picture` also keeps a small picture of it for History. */
export const checkLink = async (url: string, useCookiesFile = false, picture = false, userAgent = ''): Promise<LinkInfo> => {
  const res = await fetch('/api/linkinfo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, useCookiesFile, ...(picture ? { picture } : {}), ...(userAgent.trim() ? { userAgent } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

/** The container's own copy, so showing it tells the site nothing. */
export const thumbUrl = (id: string) => `/api/thumb?id=${id}`;

export const getPlaylists = async (): Promise<Playlists> => {
  const res = await fetch('/api/playlists');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

/** null: someone else saved first, so load the newer list and try again. */
export const savePlaylists = async (next: Playlists): Promise<Playlists | null> => {
  const res = await fetch('/api/playlists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(next),
  });
  if (res.status === 409) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

/** How the live stream is doing, for the host. */
export interface StreamHealth {
  /** `low`: little music sent ahead. `down`: the encoder is being started again. */
  state: 'starting' | 'good' | 'low' | 'down';
  /** Seconds of music sent ahead, or null when that is not known. */
  ahead: number | null;
  /** Newest first, each text once. `ago` in seconds. */
  problems: { text: string; times: number; ago: number }[];
  /** Listeners per quality level, best first. */
  levels: { name: string; listeners: number }[];
}

export interface StreamStatus {
  /** Null while the stream is off. */
  health: StreamHealth | null;
  live: boolean;
  name: string;
  title: string;
  artist: string;
  /** Seconds of the track heard so far: below 0 while listeners still hear the one before. */
  elapsed: number;
  /** Its length in seconds; 0 until known. */
  length: number;
  playlistId: string;
  index: number;
  count: number;
  /** The playlist entry on now. */
  item: string;
  next: { title: string; artist: string; item: string }[];
  /** The planned start, if there is one. */
  planned: { at: number; playlistId: string } | null;
  listeners: number;
  path: string;
  pagePath: string;
  error: string;
  /** Seconds over which one track blends into the next; 0 is off. */
  crossfade: number;
  port: number;
  publicUrl: string | null;
}

export type StreamCommand =
  | { action: 'start'; playlistId: string }
  | { action: 'schedule'; playlistId: string; at: number }
  | { action: 'jump'; item: string }
  | { action: 'crossfade'; seconds: number }
  | { action: 'unschedule' | 'skip' | 'stop' | 'newLink' };

const asJson = async <T>(res: Response): Promise<T> => {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};
export const getStream = async () => asJson<StreamStatus>(await fetch('/api/stream'));
export const sendStream = async (command: StreamCommand) =>
  asJson<StreamStatus>(
    await fetch('/api/stream', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) }),
  );

export const getParty = async () => asJson<PartyStatus>(await fetch('/api/party'));
export const sendParty = async (command: PartyCommand) =>
  asJson<PartyStatus>(
    await fetch('/api/party', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command) }),
  );

/** The .lrc, .srt or .vtt file beside a track, if there is one. */
export const getSidecar = async (path: string): Promise<Sidecar | null> => {
  const res = await fetch(`/api/lyrics?path=${encodeURIComponent(path)}`);
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as Partial<Sidecar> | null;
  return data && (data.kind === 'lrc' || data.kind === 'captions') && typeof data.text === 'string' ? (data as Sidecar) : null;
};

/** The longest picture the container takes for a cover (a bigger one is refused there too). */
export const COVER_MAX_BYTES = 8 * 1024 * 1024;

/** Put a new cover in a file. The container draws it as a JPEG of a sensible size and answers with the file's tags. */
export const replaceCover = async (path: string, picture: Blob): Promise<MediaInfo> => {
  const res = await fetch(`/api/artwork?path=${encodeURIComponent(path)}`, {
    method: 'POST',
    headers: { 'Content-Type': picture.type },
    body: picture,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

export interface ConvertStatus {
  state: 'none' | 'running' | 'done' | 'failed';
  percent: number;
  error?: string;
}

const convertCall = async (path: string, method: 'GET' | 'POST' | 'DELETE'): Promise<ConvertStatus> => {
  const res = await fetch(`/api/convert?path=${encodeURIComponent(path)}`, { method });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};
/** "Play anyway": have the container convert a file the browser cannot play. Resolves at once with how it stands. */
export const startConvert = (path: string) => convertCall(path, 'POST');
export const convertStatus = (path: string) => convertCall(path, 'GET');
export const cancelConvert = (path: string) => convertCall(path, 'DELETE').then(() => undefined);
/** The converted copy, once it is done: a plain MP4 that supports seeking. */
export const convertedUrl = (path: string) => `${mediaUrl(path)}&as=mp4`;

/** Search LRCLIB for the lyrics of a song. `duration` (seconds) helps pick the right recording. */
export const lookupLyrics = async (artist: string, title: string, duration?: number): Promise<LyricsLookupResult> => {
  const res = await fetch('/api/lyrics-lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ artist, title, duration }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
};

/** Save timed lyrics as the `.lrc` file beside a track. Fails if one is already there. */
export const saveLrc = async (path: string, lrc: string): Promise<void> => {
  const res = await fetch(`/api/lyrics?path=${encodeURIComponent(path)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lrc }),
  });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${res.status}`);
};
