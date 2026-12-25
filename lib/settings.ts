// What is kept in the browser: the app's own settings and one part per plugin. No React and no browser globals, so it can be
// unit tested. The app never looks inside a plugin's part, and keeps those of plugins that are not installed.
import { THEMES, type AppSettings, type Theme } from '../types';

export const STORAGE_KEY = 'housecast-settings';
/** Before the parts (#164): the app's settings and those for downloading in one object. Read once, and left for going back a version. */
export const OLD_STORAGE_KEY = 'dl-commander-config';
const OLD_OS_KEY = 'dl-commander-os';
const OLD_TERMINAL_KEY = 'dl-commander-terminal';
/** All that the old settings held beside the app's own belongs to this plugin. */
const OLD_PLUGIN = 'download';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Settings {
  app: AppSettings;
  /** By plugin id. What a plugin puts under `local` stays in this browser: it is never exported, nor replaced by an import. */
  plugins: Record<string, unknown>;
}

export const DEFAULT_APP_SETTINGS: AppSettings = { theme: 'system', keepUploads: true, hideLrc: false };

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const safeParse = (text: string | null): unknown => {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const safeGet = (store: KeyValueStore, key: string): string | null => {
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
};

/** Keeps only what the app knows and what has the right type; the rest falls back to the default. */
const appSettings = (raw: unknown): AppSettings => {
  const out = { ...DEFAULT_APP_SETTINGS };
  if (!isRecord(raw)) return out;
  if (THEMES.includes(raw.theme as Theme)) out.theme = raw.theme as Theme;
  // Older versions stored a boolean darkMode: keep the look the user had.
  else if (typeof raw.theme !== 'string' && typeof raw.darkMode === 'boolean') out.theme = raw.darkMode ? 'dark' : 'vivid';
  if (typeof raw.keepUploads === 'boolean') out.keepUploads = raw.keepUploads;
  if (typeof raw.hideLrc === 'boolean') out.hideLrc = raw.hideLrc;
  return out;
};

/** Settings from before the parts, stored or exported. Only named fields are taken over: a very old one can hold an API key. */
const fromOld = (raw: Record<string, unknown>): Settings => {
  const { url, apiKey: _key, theme: _theme, darkMode: _dark, keepUploads: _keep, ...config } = isRecord(raw.config) ? raw.config : {};
  const part = {
    os: raw.os,
    terminal: raw.terminal,
    config,
    profiles: raw.profiles,
    ...(typeof url === 'string' ? { local: { url } } : {}),
  };
  return { app: appSettings(raw.config), plugins: { [OLD_PLUGIN]: part } };
};

export const loadSettings = (local: KeyValueStore): Settings => {
  const stored = safeParse(safeGet(local, STORAGE_KEY));
  if (isRecord(stored)) return { app: appSettings(stored.app), plugins: isRecord(stored.plugins) ? stored.plugins : {} };
  const old = safeParse(safeGet(local, OLD_STORAGE_KEY));
  if (!isRecord(old)) return { app: DEFAULT_APP_SETTINGS, plugins: {} };
  if (old.version === 2) return fromOld(old);
  // Older still: the config object itself, with the system beside it.
  return fromOld({ config: old, os: safeGet(local, OLD_OS_KEY), terminal: safeGet(local, OLD_TERMINAL_KEY) });
};

export const saveSettings = (s: Settings, local: KeyValueStore): void => {
  try {
    local.setItem(STORAGE_KEY, JSON.stringify({ version: 1, ...s }));
  } catch {
    // Storage disabled or full: settings simply do not persist.
  }
};

/** The Gemini key of the AI Metadata tab, removed in #160: do not leave the secret behind in people's browsers. */
export const forgetApiKey = (...stores: KeyValueStore[]): void => {
  for (const store of stores) {
    try {
      store.removeItem('dl-commander-api-key');
      const old = safeGet(store, OLD_STORAGE_KEY);
      if (!old?.includes('"apiKey"')) continue;
      store.setItem(
        OLD_STORAGE_KEY,
        JSON.stringify(JSON.parse(old), (key, value: unknown) => (key === 'apiKey' ? undefined : value)),
      );
    } catch {
      // Storage disabled: nothing was kept.
    }
  }
};

export const EXPORT_FORMAT = 'housecast-settings';
const OLD_EXPORT_FORMAT = 'dl-commander-settings';

const withoutLocal = (part: unknown): unknown => {
  if (!isRecord(part)) return part;
  const { local: _local, ...rest } = part;
  return rest;
};

/** Settings as a shareable JSON string, without what is only for this browser (such as the current link). */
export const exportSettings = (s: Settings): string => {
  const plugins = Object.fromEntries(Object.entries(s.plugins).map(([id, part]) => [id, withoutLocal(part)]));
  return JSON.stringify({ format: EXPORT_FORMAT, version: 1, app: s.app, plugins }, null, 2);
};

/** Puts an exported file, also one of an older version, in the place of the current settings. Throws Error with a readable message. */
export const importSettings = (text: string, current: Settings): Settings => {
  const raw = safeParse(text);
  const old = isRecord(raw) && raw.format === OLD_EXPORT_FORMAT;
  if (!isRecord(raw) || (!old && raw.format !== EXPORT_FORMAT)) throw new Error('This is not a Housecast settings file.');
  const next = old ? fromOld(raw) : { app: appSettings(raw.app), plugins: isRecord(raw.plugins) ? raw.plugins : {} };
  const plugins = { ...current.plugins };
  for (const [id, part] of Object.entries(next.plugins)) {
    if (!isRecord(part)) continue;
    const here = current.plugins[id];
    plugins[id] = { ...(withoutLocal(part) as object), ...(isRecord(here) && here.local ? { local: here.local } : {}) };
  }
  return { app: next.app, plugins };
};
