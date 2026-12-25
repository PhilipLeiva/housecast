export type Theme = 'system' | 'vivid' | 'dark';
export const THEMES: Theme[] = ['system', 'vivid', 'dark'];

/** The app's own settings, kept in the browser. Each plugin has its own beside them (lib/settings.ts). */
export interface AppSettings {
  theme: Theme;
  /** Remember the files uploaded into the library, on the container. */
  keepUploads: boolean;
  /** Leave the .lrc lyric files out of the Library list; lyrics still show while playing. */
  hideLrc: boolean;
}
