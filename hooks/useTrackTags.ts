import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import { onTrackTags, trackTags, wantTrackTags } from '../lib/trackInfo';

/**
 * How far outside the viewport (or the scrolling list) a row may be and still have its tags read. About a screen, so that
 * the title and artist are already in place when the row scrolls into view, rather than swapping in while it is seen.
 */
const AHEAD = '1200px 0px';

/**
 * The tags of a downloaded file, read once the element showing it is near the screen. No path, no request. They are read
 * ahead of the scroll (see `AHEAD`), so that they are there when the row comes into view.
 */
export const useTrackTags = (path: string | undefined, ref: RefObject<Element | null>, list?: RefObject<Element | null>) => {
  const tags = useSyncExternalStore(onTrackTags, () => (path ? trackTags(path) : undefined));
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!path || seen) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true), {
      root: list?.current ?? null,
      rootMargin: AHEAD,
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [path, seen, ref, list]);

  // Asks again after a save has dropped what was known.
  useEffect(() => {
    if (path && seen && !tags) wantTrackTags(path);
  }, [path, seen, tags]);

  return tags;
};
