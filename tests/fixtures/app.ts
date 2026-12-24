// The app with the download plugin, as people run it. Tests of the app alone import `server/app` instead.
import { downloadConfigFromEnv, type DownloadSettings } from '../../plugins/download/server/config';
import { downloadPlugin } from '../../plugins/download/server';
import { configFromEnv as appConfig, createApp as createAlone, type App, type ServerConfig as AppConfig } from '../../server/app';

export type { App };
export type ServerConfig = AppConfig & DownloadSettings;
export const configFromEnv = (env: NodeJS.ProcessEnv): ServerConfig => ({ ...appConfig(env), ...downloadConfigFromEnv(env) });
export const createApp = (cfg: ServerConfig): App => createAlone(cfg, [downloadPlugin(cfg)]);
