// The strip behind a phone's status bar is painted by the system, not by the page: from `theme-color` and the body's
// background color. The body's color is set in index.css; this keeps `theme-color` the same. Keep the two in step.
// The exception is a full-window player or panel with a cover of its own, whose color the stylesheet cannot reach: set here.

/** What the Dark theme lays a tab's colors over: zinc-900 with a quarter of violet-950. */
const DARK_BASE = [30, 21, 46];
const PLAIN = '#2e1065';

const dim = (hex: string) =>
  '#' +
  DARK_BASE.map((base, i) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * 0.4 + base * 0.6))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');

/** The full-window player and its panel cover the page: the player's own cover color, if it has one. */
const playerColor = () =>
  document.querySelector('.player-full, .player-panel')?.closest<HTMLElement>('section')?.style.getPropertyValue('--cover-c1') || '';

export const stripColor = (): string => {
  const page = document.documentElement;
  const own = playerColor();
  if (own) return own;
  const top = page.style.getPropertyValue('--cover-c1');
  if (!/^#[0-9a-f]{6}$/i.test(top)) return PLAIN;
  return page.getAttribute('data-cover') === 'tab' && document.querySelector('.cover-dim') ? dim(top) : top;
};

/** Longer than the slowest color fade in index.css, so iOS looks again after the page has its new color. */
export const NUDGE_MS = 1800;
let shown = '';
let nudge: HTMLElement | undefined;
let removal: ReturnType<typeof setTimeout> | undefined;

/**
 * An iPhone's Home Screen app keeps the strip it first painted when a tab changes the colors. It looks again when
 * something appears or goes at the top of the page, so put a line of the new color there for a moment. Not needed
 * elsewhere (`navigator.standalone` is Apple's own).
 */
const repaintStrip = (color: string) => {
  if (!(navigator as { standalone?: boolean }).standalone || color === shown) return;
  shown = color;
  clearTimeout(removal);
  nudge?.remove();
  nudge = document.createElement('div');
  nudge.setAttribute('aria-hidden', 'true');
  nudge.setAttribute('data-strip', '');
  nudge.style.cssText = 'position:fixed;top:0;left:0;right:0;height:12px;z-index:2147483647';
  nudge.style.backgroundColor = color;
  document.body.append(nudge);
  removal = setTimeout(() => nudge?.remove(), NUDGE_MS);
};

export const syncStripColor = () => {
  const color = stripColor();
  // Written on the body itself, not only through the stylesheet's variables, which iOS did not follow.
  document.body.style.backgroundColor = color;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
  repaintStrip(color);
};
