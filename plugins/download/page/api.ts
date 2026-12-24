// The page's client for the plugin's part of the container API (../server).
import type { Health } from '../../../lib/runner';
import type { HistoryEntry, HistoryOp, LinkInfo, RunRecord } from '../lib/history';
import type { CommandConfig } from '../lib/types';

/** What the download plugin says about itself. */
export interface DownloadHealth {
  name?: string;
  ytDlp?: string | null;
  /** A cookies.txt is mounted in the container. */
  cookiesFile?: boolean;
  /** The PC can be asked to rewrite cookies.txt. */
  cookieRefresh?: boolean;
}

export const downloadHealth = (health: Health | null | undefined) => health?.plugins?.download as DownloadHealth | undefined;

export interface JobSummary {
  id: string;
  url: string;
  status: JobStatus;
  startedAt: number;
  exitCode: number | null;
  /** Why it failed, on failed runs only. */
  error?: string;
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
