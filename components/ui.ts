/** One look for buttons and fields across the app. Add sizing or layout classes beside these, not new colors. */
// The accent itself (emerald-400) is too close to the background to show where the keyboard is.
const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300';

/** The words of a result keep their meaning's color on every tab and cover. `emerald` does not: it is the accent. */
export const TEXT = { ok: 'text-green-400', warn: 'text-amber-300', error: 'text-red-400' } as const;

/** The panel that groups what belongs together. */
export const CARD = 'rounded-3xl border border-white/10 bg-white/5';

/** The title of a part of a page (h2), and of a card or a part of one (h3, h4). */
export const SECTION_TITLE = 'text-lg font-semibold text-slate-100';
export const CARD_TITLE = 'text-xl font-bold tracking-tight text-white';
export const PART_TITLE = 'text-base font-semibold text-slate-100';

// A label around a hidden file input is a button too, and shows the input's focus.
const BUTTON_BASE = `${FOCUS} has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-emerald-300 inline-flex items-center justify-center gap-1.5 rounded-full font-medium cursor-pointer transition active:scale-95 disabled:opacity-40 disabled:cursor-default disabled:active:scale-100`;

const TONE = {
  primary: 'bg-emerald-500 text-slate-950 font-semibold hover:bg-emerald-400 disabled:hover:bg-emerald-500',
  secondary: 'bg-white/10 text-slate-200 hover:bg-white/20',
  danger: 'bg-red-500 text-white font-semibold hover:bg-red-400',
  quiet: 'text-slate-300 hover:bg-white/10 hover:text-white',
  quietDanger: 'text-red-400 hover:bg-red-500/15 hover:text-red-300',
} as const;

const SIZE = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2 text-sm', lg: 'px-8 py-3 text-base' } as const;

export const button = (tone: keyof typeof TONE = 'secondary', size: keyof typeof SIZE = 'sm') =>
  `${BUTTON_BASE} ${TONE[tone]} ${SIZE[size]}`;

/** A button with a line saying what it does: beside it on a wide screen, under it on a phone. */
export const ACTION_ROW = 'flex flex-col items-start gap-x-3 gap-y-1 sm:flex-row sm:items-center';
export const ACTION_BUTTON = 'shrink-0 sm:w-60 aria-disabled:opacity-40 aria-disabled:cursor-default';

/**
 * A round button holding only an icon; give it an aria-label. Pass another text color here, never as a class beside it:
 * of two color classes the one later in the stylesheet wins, whatever their order on the element.
 */
export const iconButton = (color = 'text-slate-400', size = 'w-9 h-9') =>
  `${FOCUS} shrink-0 grid place-items-center ${size} rounded-full ${color} hover:bg-white/10 hover:text-white cursor-pointer transition active:scale-90 disabled:opacity-30 disabled:cursor-default disabled:hover:bg-transparent disabled:active:scale-100`;
export const ICON_BUTTON = iconButton();
/** For rows that hold several, where the full size leaves no room for the title. */
export const SMALL_ICON_BUTTON = iconButton(undefined, 'w-8 h-8');

/** The square of a list row that holds the cover (`Thumb`). Add its size: w-11 in the Library, w-10 in the tighter lists. */
export const TILE = 'relative grid place-items-center shrink-0 overflow-hidden rounded-lg bg-white/10';

/** Padding of one row in a grouped list (Settings, the Download and Party cards). */
export const CELL = 'px-5 sm:px-8 py-4';

/** The summary of a folded row in a grouped list: label, value on the right, then a `FoldIcon`. */
export const FOLD_SUMMARY =
  'flex items-center gap-3 px-5 sm:px-8 py-4 text-sm cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400';

/** The summary of a small fold inside a card or a row: a small `FoldIcon`, then the label. */
export const SMALL_FOLD =
  'flex w-fit max-w-full items-center gap-1 rounded py-1 text-slate-400 hover:text-slate-200 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-emerald-300';

/** Text inputs, text areas and drop-downs. */
export const FIELD =
  'rounded-xl border border-white/15 bg-white/5 text-slate-100 transition hover:border-white/25 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 aria-[invalid=true]:border-red-500 disabled:opacity-40';
