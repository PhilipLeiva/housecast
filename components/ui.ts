/** One look for buttons and fields across the app. Add sizing or layout classes beside these, not new colors. */
const BUTTON_BASE =
  'inline-flex items-center justify-center gap-1.5 rounded-full font-medium cursor-pointer transition active:scale-95 disabled:opacity-40 disabled:cursor-default disabled:active:scale-100';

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
export const iconButton = (color = 'text-slate-400') =>
  `shrink-0 grid place-items-center w-9 h-9 rounded-full ${color} hover:bg-white/10 hover:text-white cursor-pointer transition active:scale-90`;
export const ICON_BUTTON = iconButton();

/** Padding of one row in a grouped list (Settings, the Download and Party cards). */
export const CELL = 'px-5 sm:px-8 py-4';

/** The summary of a folded row in a grouped list: label, value on the right, then a chevron that turns when open. */
export const FOLD_SUMMARY =
  'flex items-center gap-3 px-5 sm:px-8 py-4 text-sm cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400';

/** Text inputs, text areas and drop-downs. */
export const FIELD =
  'rounded-xl border border-white/15 bg-white/5 text-slate-100 transition hover:border-white/25 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 aria-[invalid=true]:border-red-500 disabled:opacity-40';
