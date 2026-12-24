import React from 'react';
import { HiClock, HiCog6Tooth, HiMusicalNote, HiQuestionMarkCircle, HiSignal } from 'react-icons/hi2';
import type { ShownPlugin } from '../hooks/usePluginPage';
import { pluginView, type MainView, type View } from '../lib/pagePlugin';

interface HeaderProps {
  view: View;
  home: MainView;
  show: (view: View, page?: string) => void;
  /** Each has a main tab, after the app's own. */
  plugins: Pick<ShownPlugin, 'id' | 'tab' | 'setup'>[];
  /** Served by the container: nothing to install on this computer. */
  container: boolean;
}

/**
 * Each tab owns one vivid color: a tint of it on hover, a solid fill while open. No glows: sharp edges read more clearly.
 * Full class names, so Tailwind finds them.
 */
const TABS = [
  {
    view: 'help',
    label: 'Help',
    short: 'Help',
    Icon: HiQuestionMarkCircle,
    hover: 'hover:text-emerald-300 hover:border-emerald-400/60 hover:bg-emerald-500/15',
    on: 'bg-emerald-500 border-emerald-400 text-slate-950',
  },
  {
    view: 'history',
    label: 'History',
    short: 'History',
    Icon: HiClock,
    hover: 'hover:text-amber-300 hover:border-amber-400/60 hover:bg-amber-500/15',
    on: 'bg-amber-500 border-amber-400 text-slate-950',
  },
  {
    view: 'settings',
    label: 'Settings',
    short: 'Settings',
    Icon: HiCog6Tooth,
    hover: 'hover:text-sky-300 hover:border-sky-400/60 hover:bg-sky-500/15',
    on: 'bg-sky-500 border-sky-400 text-slate-950',
  },
] as const;

const MAIN_TABS = [
  { view: 'library', label: 'Library', Icon: HiMusicalNote, hover: 'hover:text-rose-300', on: 'bg-rose-600' },
  { view: 'party', label: 'Party', Icon: HiSignal, hover: 'hover:text-fuchsia-300', on: 'bg-fuchsia-600 cover-tab' },
] as const;

const CHIP = 'inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300';
/** On phones these sit in one row, icon over label; from small screens up they are pills. */
const TAB =
  'flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-1 sm:px-4 py-2 rounded-2xl sm:rounded-full border cursor-pointer transition duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70';

const Header: React.FC<HeaderProps> = ({ view, home, show, plugins, container }) => {
  const tabs = [...MAIN_TABS, ...plugins.map(({ id, tab }) => ({ ...tab, view: pluginView(id) }))];
  const at = tabs.findIndex((t) => t.view === home);
  // Without a container a plugin may need something installed on this computer.
  const setup = container ? undefined : plugins.find((p) => p.setup);
  return (
    <>
      <header className="cover-text mb-6 sm:mb-8 text-center md:text-left lg:flex lg:items-end lg:justify-between gap-8">
        <div>
          <h1 className="text-4xl sm:text-5xl sm:whitespace-nowrap font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-sky-400 via-fuchsia-400 to-emerald-400">
            Housecast
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-400">Your music library and private radio.</p>
        </div>
        <div className="mt-4 lg:mt-0 flex flex-col items-center md:items-start lg:items-end gap-3">
          {container ? (
            <p className={CHIP}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400" />
              Container connected
            </p>
          ) : setup?.setup?.done ? (
            <p className={CHIP}>
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              {setup.setup.ready}
            </p>
          ) : (
            setup && (
              <button
                onClick={() => show('help', setup.id)}
                className={`${CHIP} cursor-pointer transition-colors hover:border-amber-400/60 hover:bg-amber-500/15 hover:text-amber-300`}
              >
                <span aria-hidden="true" className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                Setup required
              </button>
            )
          )}
          <nav aria-label="More" className="grid grid-flow-col auto-cols-fr gap-1.5 w-full sm:flex sm:w-auto sm:gap-2">
            {TABS.map(({ view: tab, label, short, Icon, hover, on }) => {
              const open = view === tab;
              return (
                <button
                  key={tab}
                  onClick={() => show(open ? home : tab)}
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
      <nav
        aria-label="Main"
        className="cover-text relative grid grid-flow-col auto-cols-fr mb-8 sm:mb-10 rounded-3xl border border-white/10 bg-white/5 p-1.5"
      >
        {tabs.map(({ view: tab, label, Icon, hover }) => (
          <button
            key={tab}
            onClick={() => show(tab)}
            aria-current={view === tab ? 'page' : undefined}
            className={`relative z-10 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-2xl py-2.5 sm:py-3 text-sm sm:text-base font-semibold cursor-pointer transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${view === tab ? 'text-white' : `text-slate-400 ${hover}`}`}
          >
            <Icon aria-hidden="true" className="w-5 h-5" />
            {label}
          </button>
        ))}
        {/* Slides behind whichever main tab is open; fades out on the other screens. */}
        <span
          aria-hidden="true"
          className={`absolute inset-y-1.5 left-1.5 rounded-2xl transition-all duration-300 ${tabs[at].on} ${view === home ? 'opacity-100' : 'opacity-0'}`}
          style={{ width: `calc((100% - 0.75rem) / ${tabs.length})`, transform: `translateX(${at * 100}%)` }}
        />
      </nav>
    </>
  );
};

export default Header;
