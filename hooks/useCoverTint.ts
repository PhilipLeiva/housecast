import { useEffect, useLayoutEffect } from 'react';
import { paletteOf, type Palette } from '../lib/palette';
import { syncStripColor } from '../lib/stripColor';
import { tabPalette, type TabColors, type TabPalette } from '../lib/tabColors';

const SIDE = 48;

/** The colors of a picture, from its middle square: that is what is shown, and video thumbnails often carry bars at the sides. */
export const readPalette = (img: HTMLImageElement): Palette | null => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  context.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
  return paletteOf(context.getImageData(0, 0, SIDE, SIDE).data);
};

const root = () => document.documentElement;
const NAMES = ['c1', 'c2', 'c3', 't1', 't2', 'a1', 'a2', 's'] as const satisfies (keyof TabPalette)[];
/** A little longer than the longest fade in index.css. */
const FADE_MS = 1700;

/** The colors of the open tab, which the page has whenever no cover is on it. */
let tabColors: TabPalette | null = null;
let fading: ReturnType<typeof setTimeout> | undefined;

const paint = (palette: TabPalette, from: '' | 'tab') => {
  const page = root();
  for (const name of NAMES) page.style.setProperty(`--cover-${name}`, palette[name]);
  page.setAttribute('data-cover', from);
  syncStripColor();
  page.setAttribute('data-fading', '');
  clearTimeout(fading);
  fading = setTimeout(() => page.removeAttribute('data-fading'), FADE_MS);
};

/** Take the cover's colors away: back to the tab's, or to the page's own. */
const clear = () => {
  if (tabColors) return paint(tabColors, 'tab');
  root().removeAttribute('data-cover');
  for (const name of NAMES) root().style.removeProperty(`--cover-${name}`);
  syncStripColor();
};

/** Give the page the colors of the open tab. A cover on air goes before them (useCoverTint). */
export const useTabTint = ({ main, second }: TabColors) => {
  const colors = JSON.stringify([main, second]); // by value: a plugin may make its colors anew on every render
  useLayoutEffect(() => {
    const first = !tabColors;
    const [main, second] = JSON.parse(colors) as [TabColors['main'], TabColors['second']];
    tabColors = tabPalette({ main, second });
    // A cover still shown is taken away by useCoverTint, right after this.
    if (root().getAttribute('data-cover') !== '') paint(tabColors, 'tab');
    if (!first) return;
    // The page opens in its colors: measuring makes the browser settle on them while nothing may fade.
    root().setAttribute('data-opening', '');
    void document.body.offsetWidth;
    root().removeAttribute('data-opening');
  }, [colors]);
  useLayoutEffect(
    () => () => {
      tabColors = null;
      clear();
    },
    [],
  );
};

/**
 * Give the page the colors of a cover, as the listener page has them; without one it goes back to the tab's. What follows
 * them is in index.css (`data-cover`). The colors before stay until the next ones are known, so one fades into the other.
 */
export const useCoverTint = (src: string | undefined) => {
  useEffect(() => {
    if (!src) return clear();
    const img = new Image();
    let current = true;
    img.onload = () => {
      if (!current) return;
      const palette = readPalette(img);
      if (!palette) return clear();
      paint({ ...palette, s: palette.t1 }, '');
    };
    img.onerror = () => {
      if (current) clear();
    };
    img.src = src;
    return () => {
      current = false;
    };
  }, [src]);
  useEffect(() => clear, []);
};
