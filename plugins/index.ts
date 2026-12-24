// The plugins of this copy of the app are the folders next to this file. The image build leaves out those not asked for
// (PLUGINS, see the Dockerfile), so nothing has to name them. page.ts does the same for the page.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from '../server/plugin.ts';

/** What `<plugin>/server/index.ts` exports. A plugin that does not load stops the server: a silent gap would be harder to find. */
interface ServerPart {
  pluginFromEnv: (env: NodeJS.ProcessEnv) => Plugin;
}

export const installedPlugins = (env: NodeJS.ProcessEnv): Promise<Plugin[]> =>
  Promise.all(
    readdirSync(import.meta.dirname)
      .filter((name) => existsSync(join(import.meta.dirname, name, 'server', 'index.ts')))
      .sort()
      .map(async (name) => {
        const part = (await import(`./${name}/server/index.ts`)) as ServerPart;
        return part.pluginFromEnv(env);
      }),
  );
