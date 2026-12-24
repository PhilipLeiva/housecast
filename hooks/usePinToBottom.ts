import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { pinToBottom } from '../lib/pinToBottom';

/** How often the position is checked: Safari does not always say when its bars have moved. */
const EVERY_MS = 200;

/**
 * Keeps a pinned element at the bottom of the screen. With `?measure` in the address, also returns what the browser
 * reports, to read off a phone that cannot be inspected.
 */
export const usePinToBottom = (ref: RefObject<HTMLElement | null>, on: boolean): string => {
  const [report, setReport] = useState('');

  useEffect(() => {
    const el = ref.current;
    const viewport = window.visualViewport;
    if (!on || !el || !viewport) return;
    const measure = new URLSearchParams(window.location.search).has('measure');
    const check = () => {
      const moved = pinToBottom(el, viewport);
      if (measure) {
        const bottom = Math.round(el.getBoundingClientRect().bottom);
        setReport(
          `screen ${window.screen.height} · window ${window.innerHeight} · seen ${Math.round(viewport.height)}+${Math.round(viewport.offsetTop)} · player ends ${bottom} · lowered ${moved}`,
        );
      }
    };
    check();
    const timer = setInterval(check, EVERY_MS);
    viewport.addEventListener('resize', check);
    viewport.addEventListener('scroll', check);
    return () => {
      clearInterval(timer);
      viewport.removeEventListener('resize', check);
      viewport.removeEventListener('scroll', check);
      el.style.bottom = '';
    };
  }); // no list of changes: the player comes and goes with the track

  return report;
};
