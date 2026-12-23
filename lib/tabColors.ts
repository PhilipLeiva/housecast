import { paletteOf, type Palette } from './palette.ts';

/** A tab's palette: that of a cover, and a soft tint of the second color for every other group title. */
export interface TabPalette extends Palette {
  s: string;
}

type Rgb = readonly [number, number, number];

/**
 * The main color of each tab is the one its button has in the header (components/Header.tsx). The second one is the neighbor
 * on the color wheel that is already in the app: the sky, violet, emerald, amber and pink of the title and the group titles (orange for Library).
 */
export const TAB_COLORS = {
  download: { main: [37, 99, 235], second: [147, 51, 234] }, // blue-600, purple-600
  library: { main: [225, 29, 72], second: [249, 115, 22] }, // rose-600, orange-500
  party: { main: [192, 38, 211], second: [124, 58, 237] }, // fuchsia-600, violet-600
  help: { main: [16, 185, 129], second: [14, 165, 233] }, // emerald-500, sky-500
  history: { main: [217, 119, 6], second: [236, 72, 153] }, // amber-600: 500 is too light behind small text; pink-500
  settings: { main: [14, 165, 233], second: [16, 185, 129] }, // sky-500, emerald-500
} as const satisfies Record<string, { main: Rgb; second: Rgb }>;

export type Tab = keyof typeof TAB_COLORS;

const pixels = (color: Rgb, count: number) => Array.from({ length: count }, () => [...color, 255]).flat();

/** What `paletteOf` makes of a cover in these two colors, except that buttons and text always take the main one. */
export const tabPalette = (tab: Tab): TabPalette => {
  const { main, second } = TAB_COLORS[tab];
  const both = paletteOf([...pixels(main, 8), ...pixels(second, 2)])!;
  const { t1, t2, a1, a2 } = paletteOf(pixels(main, 1))!;
  return { ...both, t1, t2, a1, a2, s: paletteOf(pixels(second, 1))!.t2 };
};
