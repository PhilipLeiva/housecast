// The plugin's part of the settings: defaults, validation of what was stored or imported, per-target path profiles.
// No React and no direct browser globals, so it can be unit tested.
import { BROWSERS, DEFAULT_OUTPUT_TEMPLATE, getDefaultsForOS, type OS, type WindowsTerminal } from './constants';
import { isRecord } from '../../../lib/settings';
import { DEFAULT_EXTRAS } from './args';
import { DOWNLOAD_MODES, PLAYLIST_MODES, VIDEO_CONTAINERS, VIDEO_QUALITIES, type DownloadPrefs, type PathSettings } from './types';

export type PathProfiles = Record<string, PathSettings>;

export interface DownloadSettings {
  config: DownloadPrefs;
  os: OS;
  terminal: WindowsTerminal;
  /** Paths remembered per target (see profileKey), so switching OS does not lose edits. */
  profiles: PathProfiles;
}

const OSES: OS[] = ['windows', 'mac', 'linux'];
const TERMINALS: WindowsTerminal[] = ['native', 'powershell', 'wsl', 'gitbash'];

export const profileKey = (os: OS, terminal: WindowsTerminal): string => (os === 'windows' ? `windows:${terminal}` : os);

export const defaultConfig = (os: OS, terminal: WindowsTerminal): DownloadPrefs => ({
  url: '',
  isAudioOnly: true,
  embedMetadata: true,
  embedThumbnail: true,
  stripUrlParams: true,
  listFormats: false,
  ...getDefaultsForOS(os, terminal),
  outputTemplate: DEFAULT_OUTPUT_TEMPLATE,
  cookiesBrowser: 'none',
  useQuickJS: false,
  enableRemoteSolvers: false,
  ...DEFAULT_EXTRAS,
  hasConfirmedInstall: false,
  keepHistory: true,
  downloadMode: 'run',
});

const pathsOf = (c: PathSettings): PathSettings => ({ binaryPath: c.binaryPath, ffmpegPath: c.ffmpegPath, outputPath: c.outputPath });

/** Keep only known keys whose stored value has the right type; everything else falls back to the default. */
export const sanitizeConfig = (raw: unknown, defaults: DownloadPrefs): DownloadPrefs => {
  if (!isRecord(raw)) return defaults;
  const out: Record<string, unknown> = { ...defaults };
  for (const key of Object.keys(defaults)) {
    if (typeof raw[key] === typeof (defaults as unknown as Record<string, unknown>)[key]) out[key] = raw[key];
  }
  if (!(DOWNLOAD_MODES as readonly unknown[]).includes(out.downloadMode)) out.downloadMode = 'run';
  if (!BROWSERS.some((b) => b.value === out.cookiesBrowser)) out.cookiesBrowser = 'none';
  if (!(VIDEO_QUALITIES as readonly unknown[]).includes(out.videoQuality)) out.videoQuality = 'best';
  if (!(VIDEO_CONTAINERS as readonly unknown[]).includes(out.videoContainer)) out.videoContainer = 'auto';
  if (!(PLAYLIST_MODES as readonly unknown[]).includes(out.playlistMode)) out.playlistMode = 'default';
  return out as unknown as DownloadPrefs;
};

const sanitizeProfiles = (raw: unknown): PathProfiles => {
  const out: PathProfiles = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (isRecord(value) && ['binaryPath', 'ffmpegPath', 'outputPath'].every((k) => typeof value[k] === 'string')) {
      out[key] = pathsOf(value as unknown as PathSettings);
    }
  }
  return out;
};

const pickOS = (v: unknown, detected: OS): OS => (OSES.includes(v as OS) ? (v as OS) : OSES.includes(detected) ? detected : 'mac');
const pickTerminal = (v: unknown): WindowsTerminal => (TERMINALS.includes(v as WindowsTerminal) ? (v as WindowsTerminal) : 'native');

/** Reads the stored part, of any version: whatever is missing or of the wrong type gets its default. */
export const readSettings = (part: unknown, detectedOS: OS): DownloadSettings => {
  const stored = isRecord(part) ? part : {};
  const os = pickOS(stored.os, detectedOS);
  const terminal = pickTerminal(stored.terminal);
  const profiles = sanitizeProfiles(stored.profiles);
  const url = isRecord(stored.local) && typeof stored.local.url === 'string' ? stored.local.url : '';
  // Saved paths for this target win over the defaults.
  const config = { ...sanitizeConfig(stored.config, defaultConfig(os, terminal)), ...profiles[profileKey(os, terminal)], url };
  return { config, os, terminal, profiles };
};

/** What to store. The current link stays in this browser (`local`, see lib/settings.ts). */
export const writeSettings = ({ os, terminal, config, profiles }: DownloadSettings) => {
  const { url, ...rest } = config;
  return { os, terminal, config: rest, profiles: { ...profiles, [profileKey(os, terminal)]: pathsOf(config) }, local: { url } };
};

/** Switch target OS/terminal: remember the current paths, then load that target's saved (or default) paths. */
export const changeTarget = (s: DownloadSettings, os: OS, terminal: WindowsTerminal): DownloadSettings => {
  const profiles = { ...s.profiles, [profileKey(s.os, s.terminal)]: pathsOf(s.config) };
  const next = profiles[profileKey(os, terminal)] ?? pathsOf(getDefaultsForOS(os, terminal) as PathSettings);
  return { ...s, os, terminal, profiles, config: { ...s.config, ...next } };
};

/** Reset everything for the current target except the URL. */
export const resetSettings = (s: DownloadSettings): DownloadSettings => {
  const { [profileKey(s.os, s.terminal)]: _dropped, ...profiles } = s.profiles;
  return { ...s, profiles, config: { ...defaultConfig(s.os, s.terminal), url: s.config.url } };
};
