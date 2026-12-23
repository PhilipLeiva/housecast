import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { matchesSearch } from '../lib/search';
import { onTrackTags, tagsPending, trackTags, trackTagsVersion, wantAllTrackTags } from '../lib/trackInfo';

/** Tags arrive one by one; a long list is filtered again a few times a second, not once for each. */
const EVERY_MS = 200;
const subscribe = (tell: () => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const off = onTrackTags(() => {
    timer ??= setTimeout(() => {
      timer = undefined;
      tell();
    }, EVERY_MS);
  });
  return () => {
    off();
    clearTimeout(timer);
  };
};
const unsubscribed = () => () => {};

/**
 * Filtering a list of files as you type, by name and by the artist and title in their tags. `tagged` are the paths whose
 * tags can be read (none without the container); they are read only once something is typed.
 */
export const useTrackSearch = (query: string, tagged: readonly string[]) => {
  const active = query.trim() !== '';
  useSyncExternalStore(active ? subscribe : unsubscribed, active ? trackTagsVersion : () => 0);
  useEffect(() => {
    if (active) wantAllTrackTags(tagged);
  });

  /** `path` is the file's path; `name` is anything else it is shown as. */
  const matches = useCallback(
    (path: string | undefined, name = '') => {
      const tags = path ? trackTags(path) : undefined;
      return matchesSearch(query, [path, name, tags?.artist, tags?.title].filter(Boolean).join(' '));
    },
    [query],
  );
  return { active, matches, reading: active && tagsPending(tagged) };
};
