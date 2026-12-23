import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';
import { onTrackTags, trackTags, wantTrackTags } from '../lib/trackInfo';

/** The tags of a downloaded file, read once the element showing it is on screen. No path, no request. */
export const useTrackTags = (path: string | undefined, ref: RefObject<Element | null>) => {
  const tags = useSyncExternalStore(onTrackTags, () => (path ? trackTags(path) : undefined));
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!path || seen) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setSeen(true);
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setSeen(true));
    observer.observe(el);
    return () => observer.disconnect();
  }, [path, seen, ref]);

  // Asks again after a save has dropped what was known.
  useEffect(() => {
    if (path && seen && !tags) wantTrackTags(path);
  }, [path, seen, tags]);

  return tags;
};
