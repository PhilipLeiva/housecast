// Tags of downloaded files, for lists that show a title and artist per row. Each file is asked for once, a few at
// a time: the container runs ffprobe for every answer.
import { getMediaInfo } from './runner';
import type { Tags } from './tags';

const AT_ONCE = 4;
const known = new Map<string, Tags>();
const asked = new Set<string>();
/** Asked for by a row on screen: these go first. */
const waiting: string[] = [];
/** Asked for by a search, which needs the whole list. */
const later = new Set<string>();
const failed = new Set<string>();
const listeners = new Set<() => void>();
let running = 0;
let version = 0;

const changed = () => {
  version++;
  listeners.forEach((tell) => tell());
};

const takeNext = () => {
  const first = waiting.shift();
  if (first !== undefined) return first;
  const [path] = later;
  if (path !== undefined) later.delete(path);
  return path;
};

const next = () => {
  while (running < AT_ONCE && (waiting.length || later.size)) {
    const path = takeNext()!;
    running++;
    getMediaInfo(path)
      .then((info) => {
        if (!asked.has(path)) return; // forgotten while it was on its way
        known.set(path, info.tags);
        changed();
      })
      .catch(() => {
        asked.delete(path); // ask again the next time the row is shown
        failed.add(path);
        changed();
      })
      .finally(() => {
        running--;
        next();
      });
  }
};

export const trackTags = (path: string): Tags | undefined => known.get(path);

/** Goes up whenever something about the tags changes. */
export const trackTagsVersion = () => version;

export const wantTrackTags = (path: string) => {
  if (asked.has(path) && !later.delete(path)) return;
  asked.add(path);
  waiting.push(path);
  next();
};

/** Read the tags of a whole list, behind what rows on screen ask for. A file that could not be read is not retried. */
export const wantAllTrackTags = (paths: readonly string[]) => {
  for (const path of paths) {
    if (asked.has(path) || failed.has(path)) continue;
    asked.add(path);
    later.add(path);
  }
  next();
};

/** True while any of these files is still waiting to be read. */
export const tagsPending = (paths: readonly string[]) => paths.some((path) => asked.has(path) && !known.has(path));

/** The file was saved with new tags: read them again. */
export const forgetTrackTags = (path: string) => {
  known.delete(path);
  asked.delete(path);
  later.delete(path);
  failed.delete(path);
  changed();
};

export const onTrackTags = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
