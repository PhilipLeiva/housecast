import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { installedPlugins } from '../plugins/index';
import { pagePlugins } from '../plugins/page';

const read = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const folders = readdirSync('plugins', { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

describe('the plugins of a copy of the app', () => {
  it('are the folders in plugins/, for the server and for the page', async () => {
    expect(folders).toContain('download');
    // The word in PLUGINS is the folder, and the id under which settings and health are kept.
    expect((await installedPlugins({})).map((p) => p.id)).toEqual(folders);
    expect(pagePlugins.map((p) => p.id)).toEqual(folders);
  });

  it('get their settings from the environment', async () => {
    expect(await installedPlugins({ MAX_RUNNING_JOBS: '1' })).toHaveLength(folders.length);
  });
});

describe('the image', () => {
  const dockerfile = read('Dockerfile');

  it('has a stage with the programs of each plugin, and is without any by default', () => {
    expect(dockerfile).toMatch(/^ARG PLUGINS=$/m);
    expect(read('compose.yaml')).toContain('PLUGINS: ${PLUGINS:-}');
    for (const name of folders) expect(dockerfile).toContain(`FROM runtime-none AS runtime-${name}\n`);
  });

  it('gets yt-dlp and deno from the stage of the plugin only, and the plugins from the build that left some out', () => {
    const stage = (from: string) => dockerfile.slice(dockerfile.indexOf(`\n${from}`) + 1).split(/\nFROM /)[0];
    const runtime = stage('FROM runtime-${PLUGINS:-none}');
    for (const text of [runtime, stage('FROM node:24-slim AS runtime-none')]) expect(text).not.toMatch(/COPY.*(yt-dlp|deno)/);
    expect(runtime).toContain('COPY --from=build /app/plugins ./plugins');
  });

  it('is built both ways in CI', () => {
    expect(read('.github/workflows/ci.yml')).toContain("plugins: ['', download]");
    expect(existsSync('scripts/check-containers.mjs')).toBe(true);
  });
});
