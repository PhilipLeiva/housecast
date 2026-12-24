// The plugins of this copy of the app: the one place that names them. The app itself never imports from `plugins/`.
import type { Plugin } from '../server/plugin.ts';
import { downloadConfigFromEnv } from './download/server/config.ts';
import { downloadPlugin } from './download/server/index.ts';

export const installedPlugins = (env: NodeJS.ProcessEnv): Plugin[] => [downloadPlugin(downloadConfigFromEnv(env))];
