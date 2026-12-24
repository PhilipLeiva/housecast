import { useEffect, useRef, useState } from 'react';
import { pageScroller } from '../lib/pageScroller';

/** Rows drawn at first, and added each time the end of the list comes near: thousands at once would make the page slow. */
const BATCH = 100;

/**
 * How many rows of a long list to draw. Put `moreRef` on a "Show more" button after them: it brings the next batch when
 * it comes near the screen, or on a click of `showMore`.
 */
export const useRowBatches = (count: number) => {
  const [rows, setRows] = useState(BATCH);
  const moreRef = useRef<HTMLButtonElement>(null);
  const more = count > rows;
  const showMore = () => setRows((n) => n + BATCH);
  useEffect(() => {
    const el = moreRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && setRows((n) => n + BATCH), {
      root: pageScroller(), // the margin only counts for the box that scrolls
      rootMargin: '800px 0px',
    });
    observer.observe(el);
    return () => observer.disconnect();
    // Watched anew after each batch: if its end is still near the screen, the next one follows.
  }, [more, rows]);
  return { rows, more, moreRef, showMore };
};
