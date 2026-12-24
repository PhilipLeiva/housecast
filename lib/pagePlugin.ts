// The page side of the contract between the app and its plugins (the server side is server/plugin.ts). A plugin's page part
// may use the app's components, hooks and lib; the app knows a plugin only by what is described here (a lint rule holds it to that).
import type { ComponentType, ReactNode, SVGProps } from 'react';
import type { Player } from '../hooks/usePlayer';
import type { Health } from './runner';
import type { TabColors } from './tabColors';

/** The screen on view: one of the app's, or the main tab of a plugin. */
export type PluginView = `plugin:${string}`;
export type MainView = 'library' | 'party' | PluginView;
export type View = MainView | 'settings' | 'history' | 'help';
export const pluginView = (id: string): PluginView => `plugin:${id}`;

/** What the app gives a plugin. */
export interface PageHost {
  /** undefined while checking; null when there is no container. */
  health: Health | null | undefined;
  reloadHealth: () => void;
  player: Player;
  /** Opens a screen; in Settings and Help, `page` is the id of the plugin whose menu to open. Always the same function. */
  show: (view: View, page?: string) => void;
  /** Opens the Library with these files first. */
  showFiles: (paths: string[]) => void;
  /** The plugin's part of the settings as it was stored or imported, so not to be trusted. Undefined at first. */
  settings: unknown;
  /** Changes that part. What is under `local` in it stays in this browser. Always the same function. */
  saveSettings: (change: (settings: unknown) => unknown) => void;
}

/** One row of the History tab. */
export interface HistoryRow {
  key: string;
  at: number;
  pinned?: boolean;
  /** What the search looks in; the row is found when any of these matches. */
  texts: string[];
  /** How many entries it stands for, if not one. */
  size?: number;
  content: ReactNode;
}

/** One kind of entries on the History tab, such as uploads. */
export interface HistorySource {
  id: string;
  label: string;
  /** In the order to show them where there is no other kind. */
  rows: HistoryRow[];
  /** The rows under "Failed". */
  failed: HistoryRow[];
  onClear: () => void;
  /** Said while there is nothing. */
  empty: string;
  /** Said while nothing new is recorded. */
  off?: string;
  error?: string;
  /** For the small print under the list. */
  note?: string;
  /** Shown above the list. */
  above?: ReactNode;
}

/** A menu of Settings or a page of Help. */
export interface MenuPage {
  /** One line under its name in the list. */
  summary: string;
  content: ReactNode;
}

/** What a plugin shows. */
export interface PluginPage {
  /** Its main tab. Class names are written out in full, so that Tailwind finds them. */
  tab: { label: string; Icon: ComponentType<SVGProps<SVGSVGElement>>; hover: string; on: string; colors: TabColors; content: ReactNode };
  settings: MenuPage;
  help: MenuPage;
  /** A hook, run while the History tab is open. */
  useHistory?: () => HistorySource;
  /** Without a container the header says whether this computer is set up; `ready` is what it then says. Leads to the help page. */
  setup?: { done: boolean; ready: string };
  /** How it fills an empty library, and a value that changes when it may have put files there. */
  library?: { hint: string; label: string; changes: string | null };
  /** Whether where a file came from may be remembered. */
  keepSource?: boolean;
  /** For the foot of every page. */
  notice?: ReactNode;
}

export interface PagePlugin {
  /** The same as that of its server part. */
  id: string;
  name: string;
  /** A hook, run on every render of the app: it holds what must outlast a visit to another tab. */
  usePage: (host: PageHost) => PluginPage;
}
