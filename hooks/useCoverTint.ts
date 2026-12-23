import { useEffect } from 'react';
import { paletteOf, type Palette } from '../lib/palette';

const SIDE = 48;

/** The colors of a picture, from its middle square: that is what is shown, and video thumbnails often carry bars at the sides. */
const readPalette = (img: HTMLImageElement): Palette | null => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  context.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
  return paletteOf(context.getImageData(0, 0, SIDE, SIDE).data);
};

const root = () => document.documentElement;
const NAMES = ['c1', 'c2', 'c3', 't1', 't2', 'a1', 'a2'] as const satisfies (keyof Palette)[];
const clear = () => {
  root().removeAttribute('data-cover');
  for (const name of NAMES) root().style.removeProperty(`--cover-${name}`);
};

/**
 * Give the page the colors of a cover, as the listener page has them; without one it goes back to its own. What follows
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
      for (const name of NAMES) root().style.setProperty(`--cover-${name}`, palette[name]);
      root().setAttribute('data-cover', '');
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
