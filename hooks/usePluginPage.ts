import { useCallback } from 'react';
import type { PageHost, PagePlugin, PluginPage } from '../lib/pagePlugin';

export interface ShownPlugin extends PluginPage {
  id: string;
  name: string;
}

type Shared = Omit<PageHost, 'settings' | 'saveSettings'>;

/** Runs one plugin with its own part of the settings. */
export const usePluginPage = (
  plugin: PagePlugin,
  host: Shared,
  parts: Record<string, unknown>,
  updatePlugin: (id: string, change: (part: unknown) => unknown) => void,
): ShownPlugin => {
  const { id, name } = plugin;
  const saveSettings = useCallback((change: (part: unknown) => unknown) => updatePlugin(id, change), [id, updatePlugin]);
  return { id, name, ...plugin.usePage({ ...host, settings: parts[id], saveSettings }) };
};
