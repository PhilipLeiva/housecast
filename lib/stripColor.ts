// The strip behind a phone's status bar is painted by the system, not by the page: from `theme-color` and the body's
// background color. The body's color is set in index.css; this keeps `theme-color` the same. Keep the two in step.

/** What the Dark theme lays a tab's colors over: zinc-900 with a quarter of violet-950. */
const DARK_BASE = [30, 21, 46];
const FULL_PLAYER = '#020618'; // slate-950
const PLAIN = '#2e1065';

const dim = (hex: string) =>
  '#' +
  DARK_BASE.map((base, i) => Math.round(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * 0.4 + base * 0.6))
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');

export const stripColor = (): string => {
  const page = document.documentElement;
  if (document.querySelector('.player-full')) return FULL_PLAYER;
  const top = page.style.getPropertyValue('--cover-c1');
  if (!/^#[0-9a-f]{6}$/i.test(top)) return PLAIN;
  return page.getAttribute('data-cover') === 'tab' && document.querySelector('.cover-dim') ? dim(top) : top;
};

export const syncStripColor = () => {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', stripColor());
};
