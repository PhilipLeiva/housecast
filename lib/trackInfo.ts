// Tags of downloaded files, for lists that show a title and artist per row. Each file is asked for once, a few at
// a time: the container runs ffprobe for every answer.
import { getMediaInfo } from './runner';
import type { Tags } from './tags';

const AT_ONCE = 4;
const known = new Map<string, Tags>();
const asked = new Set<string>();
const waiting: string[] = [];
const listeners = new Set<() => void>();
let running = 0;

const changed = () => listeners.forEach((tell) => tell());

const next = () => {
  while (running < AT_ONCE && waiting.length) {
    const path = waiting.shift()!;
    running++;
    getMediaInfo(path)
      .then((info) => {
        if (!asked.has(path)) return; // forgotten while it was on its way
        known.set(path, info.tags);
        changed();
      })
      .catch(() => asked.delete(path)) // ask again the next time the row is shown
      .finally(() => {
        running--;
        next();
      });
  }
};

export const trackTags = (path: string): Tags | undefined => known.get(path);

export const wantTrackTags = (path: string) => {
  if (asked.has(path)) return;
  asked.add(path);
  waiting.push(path);
  next();
};

/** The file was saved with new tags: read them again. */
export const forgetTrackTags = (path: string) => {
  known.delete(path);
  asked.delete(path);
  changed();
};

export const onTrackTags = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};
