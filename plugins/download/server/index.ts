// Downloading with yt-dlp, as a plugin: jobs, link check, history of links, cookies and listeners' requests.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { Plugin, PluginParts } from '../../../server/plugin.ts';
import { downloadConfigFromEnv, type DownloadConfig, type DownloadSettings } from './config.ts';
import { createCookieRefresh } from './cookie-refresh.ts';
import { createCookieView } from './cookie-view.ts';
import { createHistory } from './history.ts';
import { createJobs } from './jobs.ts';
import { createRequests } from './requests.ts';

export const downloadPlugin = (settings: DownloadSettings): Plugin => ({
  id: 'download',
  name: 'Download',
  create: ({ folders, library, drawThumb }): PluginParts => {
    const cfg: DownloadConfig = { ...settings, ...folders };
    const history = createHistory(cfg, drawThumb);
    const runner = createJobs(cfg, {
      history,
      have: library.have,
      onFiles: (...run) => {
        library.downloaded(...run);
        void library.sync();
      },
    });
    history.upgrade(runner.attempts());
    const cookieView = createCookieView(cfg);
    const cookieRefresh = createCookieRefresh(cfg);

    let version: string | undefined;
    const probeVersion = () =>
      new Promise<string | undefined>((ok) =>
        execFile(cfg.ytDlpBin, [...cfg.ytDlpPrefix, '--version'], { timeout: 10_000 }, (e, out) => ok(e ? undefined : out.trim())),
      );

    return {
      handle: async (req, res, path) => {
        const method = req.method ?? 'GET';
        if (path === '/api/jobs' && method === 'GET') runner.handleList(res);
        else if (path === '/api/jobs' && method === 'POST') await runner.handleStart(req, res);
        else if (path === '/api/history' && (method === 'GET' || method === 'POST')) await history.handle(req, res);
        else if (path === '/api/linkinfo' && method === 'POST') await history.linkInfo(req, res);
        else if (path === '/api/thumb' && method === 'GET')
          history.thumb(res, new URL(req.url ?? '', 'http://x').searchParams.get('id') ?? '');
        else if (path === '/api/cookies' && method === 'GET') await cookieView.handle(req, res);
        else if (path === '/api/cookies/refresh' && (method === 'GET' || method === 'POST')) await cookieRefresh.handle(req, res);
        else return runner.handleOne(req, res, path);
        return true;
      },
      health: async () => {
        version ??= await probeVersion(); // retried on the next call while undefined
        return {
          ytDlp: version ?? null,
          cookiesFile: Boolean(cfg.cookiesFile && existsSync(cfg.cookiesFile)),
          cookieRefresh: Boolean(cfg.cookiesRefreshDir),
        };
      },
      writing: runner.running,
      keepsLinks: history.keepsLinks,
      requests: createRequests(runner),
      close: runner.stopAll,
    };
  },
});

/** For plugins/index.ts. */
export const pluginFromEnv = (env: NodeJS.ProcessEnv): Plugin => downloadPlugin(downloadConfigFromEnv(env));
