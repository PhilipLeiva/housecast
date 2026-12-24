// The contract between the app and its plugins. A plugin is a folder in `plugins/`; its server part gets what it may use
// through `PluginHost` and imports nothing else from `server/` than this file (a lint rule holds both sides to that).
// Only for the project's own plugins: a plugin runs with everything the app may do.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ServerConfig } from './config.ts';
import type { Library } from './library.ts';

export { send } from './http.ts';
export { readJson, saveJson } from './json.ts';
export { yieldToStream } from './priority.ts';

/** What the app gives a plugin. */
export interface PluginHost {
  /** Where the library is, and where data files are kept (empty: nothing is kept). */
  folders: Pick<ServerConfig, 'downloadDir' | 'dataDir'>;
  /** The records of the files: what is here already, and telling them about new files. */
  library: Pick<Library, 'have' | 'downloaded' | 'sync'>;
  /** Re-draws a JPEG, PNG or WebP as a small JPEG; rejects anything else. */
  drawThumb: (image: Buffer) => Promise<Buffer>;
}

/** Gets the song a listener asked for. The live stream uses the first plugin that offers this; without one, nobody can ask. */
export interface RequestFetcher {
  /** No room for another one now. */
  busy: () => boolean;
  /**
   * Fetch `text` (a title or a public link) into the library. Throws if it cannot start. `done` is called once, with the
   * file's path in the library, or nothing if it failed.
   */
  fetch: (text: string, options: { keepSource: boolean }, done: (file?: string) => void) => void;
}

/** What a plugin gives the app. Everything but `handle` may be left out. */
export interface PluginParts {
  /** Answers a request to `/api/...` from someone signed in, after the app's own routes. False: not one of its addresses. */
  handle: (req: IncomingMessage, res: ServerResponse, path: string) => boolean | Promise<boolean>;
  /** Its entry in `GET /api/health`, beside its name. */
  health?: () => Record<string, unknown> | Promise<Record<string, unknown>>;
  /** It is writing files into the library now: half-made ones are about. */
  writing?: () => boolean;
  /** Links are being remembered, so the library records may note where a file came from. */
  keepsLinks?: () => boolean;
  requests?: RequestFetcher;
  /** Stop everything it started. */
  close?: () => void;
}

export interface Plugin {
  /** Names it in `GET /api/health` and in the settings: never change it. */
  id: string;
  name: string;
  create: (host: PluginHost) => PluginParts;
}
/** For mp3 files a plugin has just written with ffmpeg: see id3.ts. */
export { promoteDownloads } from './id3.ts';
