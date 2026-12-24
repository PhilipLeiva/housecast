import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_APP_SETTINGS,
  exportSettings,
  forgetApiKey,
  importSettings,
  loadSettings,
  saveSettings,
  type KeyValueStore,
  type Settings,
} from '../lib/settings';
import type { AppSettings } from '../types';

const memoryStore = (): KeyValueStore => {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

/** Browser storage if it is usable, otherwise an in-memory fallback (e.g. storage blocked). */
const browserStore = (name: 'localStorage' | 'sessionStorage'): KeyValueStore => {
  try {
    const store = window[name];
    store.getItem('dl-commander-probe');
    return store;
  } catch {
    return memoryStore();
  }
};

export const useSettings = () => {
  const [stores] = useState(() => ({ local: browserStore('localStorage'), session: browserStore('sessionStorage') }));
  const [settings, setSettings] = useState<Settings>(() => loadSettings(stores.local));

  useEffect(() => forgetApiKey(stores.local, stores.session), [stores]);
  useEffect(() => saveSettings(settings, stores.local), [settings, stores]);

  const update = useCallback(<K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setSettings((s) => ({ ...s, app: { ...s.app, [key]: value } }));
  }, []);
  const reset = useCallback(() => setSettings((s) => ({ ...s, app: DEFAULT_APP_SETTINGS })), []);
  const updatePlugin = useCallback((id: string, change: (part: unknown) => unknown) => {
    setSettings((s) => ({ ...s, plugins: { ...s.plugins, [id]: change(s.plugins[id]) } }));
  }, []);

  /** Returns an error message, or null on success. */
  const importFrom = useCallback(
    (text: string): string | null => {
      try {
        setSettings(importSettings(text, settings));
        return null;
      } catch (e) {
        return e instanceof Error ? e.message : 'Could not read that file.';
      }
    },
    [settings],
  );
  const exportText = useCallback(() => exportSettings(settings), [settings]);

  return { app: settings.app, plugins: settings.plugins, update, updatePlugin, reset, importFrom, exportText };
};
