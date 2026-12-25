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

export const syncStripColor = () => {
  const color = stripColor();
  // Written on the body itself, not only through the stylesheet's variables; index.css fades the change.
  document.body.style.backgroundColor = color;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
};
