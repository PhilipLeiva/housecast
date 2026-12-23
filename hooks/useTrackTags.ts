import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import { onTrackTags, trackTags, wantTrackTags } from '../lib/trackInfo';

/** How far outside a scrolling list a row may be and still have its tags read. */
const AHEAD = '600px 0px';

/**
 * The tags of a downloaded file, read once the element showing it is on screen. No path, no request. With the scrolling
 * `list` it is in, they are read a little earlier, so that they are mostly there when it scrolls into view.
 */
export const useTrackTags = (path: string | undefined, ref: RefObject<Element | null>, list?: RefObject<Element | null>) => {
  const tags = useSyncExternalStore(onTrackTags, () => (path ? trackTags(path) : undefined));
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!path || seen) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setSeen(true),
      list?.current ? { root: list.current, rootMargin: AHEAD } : undefined,
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [path, seen, ref, list]);

  // Asks again after a save has dropped what was known.
  useEffect(() => {
    if (path && seen && !tags) wantTrackTags(path);
  }, [path, seen, tags]);

  return tags;
};
