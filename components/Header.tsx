import React from 'react';
import { IS_DEMO } from '../constants';
import { HiArrowDownTray, HiCog6Tooth, HiPencilSquare, HiQuestionMarkCircle, HiSignal, HiSparkles } from 'react-icons/hi2';

export type MainView = 'download' | 'party';
export type View = MainView | 'settings' | 'metadata' | 'notes' | 'help';

interface HeaderProps {
  view: View;
  home: MainView;
  setView: (view: View) => void;
  hasConfirmedInstall: boolean;
  /** Served by the container: nothing to install on this computer. */
  container: boolean;
}

/**
 * Each tab owns one vivid color: a glow of it on hover, a solid fill while open.
 * Full class names, so Tailwind finds them.
 */
const TABS = [
  {
    view: 'help',
    label: 'Help',
    short: 'Help',
    Icon: HiQuestionMarkCircle,
    hover: 'hover:text-emerald-300 hover:border-emerald-400/60 hover:bg-emerald-500/15 hover:shadow-emerald-500/20',
    on: 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-emerald-500/40',
  },
  {
    view: 'notes',
    label: 'Notes',
    short: 'Notes',
    Icon: HiPencilSquare,
    hover: 'hover:text-amber-300 hover:border-amber-400/60 hover:bg-amber-500/15 hover:shadow-amber-500/20',
    on: 'bg-amber-500 border-amber-400 text-slate-950 shadow-amber-500/40',
  },
  {
    view: 'metadata',
    label: 'AI Metadata',
    short: 'AI Meta',
    Icon: HiSparkles,
    hover: 'hover:text-purple-300 hover:border-purple-400/60 hover:bg-purple-500/15 hover:shadow-purple-500/20',
    on: 'bg-purple-600 border-purple-400 text-white shadow-purple-500/40',
  },
  {
    view: 'settings',
    label: 'Settings',
    short: 'Settings',
    Icon: HiCog6Tooth,
    hover: 'hover:text-sky-300 hover:border-sky-400/60 hover:bg-sky-500/15 hover:shadow-sky-500/20',
    on: 'bg-sky-500 border-sky-400 text-slate-950 shadow-sky-500/40',
  },
] as const;

const MAIN_TABS = [
  { view: 'download', label: 'Download', Icon: HiArrowDownTray, hover: 'hover:text-sky-300', on: 'bg-blue-600 shadow-blue-500/40' },
  { view: 'party', label: 'Party', Icon: HiSignal, hover: 'hover:text-fuchsia-300', on: 'bg-fuchsia-600 shadow-fuchsia-500/40' },
] as const;

const CHIP = 'inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300';
/** On phones these sit in one row, icon over label; from small screens up they are pills. */
const TAB =
  'flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 py-2 rounded-2xl sm:rounded-full border shadow-lg shadow-transparent cursor-pointer transition duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70';

const Header: React.FC<HeaderProps> = ({ view, home, setView, hasConfirmedInstall, container }) => (
  <>
    <header className="mb-6 sm:mb-8 text-center md:text-left lg:flex lg:items-end lg:justify-between gap-8">
      <div>
        <h1 className="text-4xl sm:text-5xl sm:whitespace-nowrap font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-sky-400 via-fuchsia-400 to-emerald-400">
          Housecast
        </h1>
        <p className="mt-2 text-sm sm:text-base text-slate-400">
          Your music library and private radio, with a safe <span className="font-mono text-slate-300">yt-dlp</span> command builder.
        </p>
      </div>
      <div className="mt-4 lg:mt-0 flex flex-col items-center md:items-start lg:items-end gap-3">
        {container ? (
          <p className={CHIP}>
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400" />
            Container connected
          </p>
        ) : hasConfirmedInstall ? (
          <p className={CHIP}>
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            yt-dlp ready
          </p>
        ) : (
          <button
            onClick={() => setView('help')}
            className={`${CHIP} cursor-pointer transition-colors hover:border-amber-400/60 hover:bg-amber-500/15 hover:text-amber-300`}
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
            Setup Required
          </button>
        )}
        <nav aria-label="More" className="grid grid-flow-col auto-cols-fr gap-1.5 w-full sm:flex sm:w-auto sm:gap-2">
          {TABS.filter((t) => !IS_DEMO || t.view !== 'metadata').map(({ view: tab, label, short, Icon, hover, on }) => {
            const open = view === tab;
            return (
              <button
                key={tab}
                onClick={() => setView(open ? home : tab)}
                aria-pressed={open}
                aria-label={label}
                className={`${TAB} ${open ? on : `border-white/10 bg-white/5 text-slate-300 ${hover}`}`}
              >
                <Icon aria-hidden="true" className="w-5 h-5 sm:w-4 sm:h-4" />
                <span className="font-medium text-xs sm:text-sm whitespace-nowrap">
                  {/* The same words open or closed, so the tabs never change width; the fill says which is open. */}
                  <span className="sm:hidden">{short}</span>
                  <span className="hidden sm:inline">{label}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
    <nav aria-label="Main" className="relative grid grid-cols-2 mb-8 sm:mb-10 rounded-3xl border border-white/10 bg-white/5 p-1.5">
      {MAIN_TABS.map(({ view: tab, label, Icon, hover }) => (
        <button
          key={tab}
          onClick={() => setView(tab)}
          aria-current={view === tab ? 'page' : undefined}
          className={`relative z-10 flex items-center justify-center gap-2 rounded-2xl py-3 text-base font-semibold cursor-pointer transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${view === tab ? 'text-white' : `text-slate-400 ${hover}`}`}
        >
          <Icon aria-hidden="true" className="w-5 h-5" />
          {label}
        </button>
      ))}
      {/* Slides behind whichever main tab is open; fades out on the other screens. */}
      <span
        aria-hidden="true"
        className={`absolute inset-y-1.5 left-1.5 w-[calc(50%-0.375rem)] rounded-2xl shadow-lg transition-all duration-300 ${MAIN_TABS.find((t) => t.view === home)!.on} ${home === 'party' ? 'translate-x-full' : ''} ${view === home ? 'opacity-100' : 'opacity-0'}`}
      />
    </nav>
  </>
);

export default Header;
