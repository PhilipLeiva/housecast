import type { PluginHost } from '../../../server/plugin.ts';

/** The plugin's own settings. */
export interface DownloadSettings {
  ytDlpBin: string;
  /** Arguments placed before yt-dlp's own (used by tests to run a script through `node`). */
  ytDlpPrefix: string[];
  /** Tests only: let link pictures come from this machine, which is otherwise refused. */
  allowPrivatePictures?: boolean;
  maxRunning: number;
  /** Pause before running yt-dlp again after YouTube's bot check. */
  retryDelayMs: number;
  /** Path of a mounted Netscape cookies file; used only when the request asks for it. */
  cookiesFile: string;
  /** Folder shared with the PC, through which it is asked to rewrite cookies.txt; empty disables it. */
  cookiesRefreshDir: string;
}

/** With the app's folders. */
export type DownloadConfig = DownloadSettings & PluginHost['folders'];

export const downloadConfigFromEnv = (env: NodeJS.ProcessEnv): DownloadSettings => ({
  ytDlpBin: env.YTDLP_BIN ?? 'yt-dlp',
  ytDlpPrefix: [],
  maxRunning: Number(env.MAX_RUNNING_JOBS ?? 2),
  retryDelayMs: 3000,
  cookiesFile: env.COOKIES_FILE ?? '',
  cookiesRefreshDir: env.COOKIES_REFRESH_DIR ?? '',
});
