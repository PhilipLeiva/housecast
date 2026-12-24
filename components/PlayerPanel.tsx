import React from 'react';
import { HiXMark } from 'react-icons/hi2';

export type Panel = 'queue' | 'lyrics' | 'details';

interface Props {
  panel: Panel;
  hasDetails: boolean;
  /** The lyrics tab only appears for a track that has some. */
  hasLyrics: boolean;
  /** Leaving: plays the exit animation before the parent removes the panel. */
  closing: boolean;
  onPanel: (panel: Panel) => void;
  onClose: () => void;
  children: React.ReactNode;
}

const TAB =
  'relative z-10 flex-1 rounded-full px-4 py-1.5 text-xs font-medium cursor-pointer transition-colors duration-200 text-slate-400 hover:text-slate-200 aria-selected:text-slate-900';

/** The queue, lyrics and track details over the whole window, with a switch between them. */
const PlayerPanel: React.FC<Props> = ({ panel, hasDetails, hasLyrics, closing, onPanel, onClose, children }) => {
  const tabs: { id: Panel; label: string }[] = [
    { id: 'queue', label: 'Up next' },
    ...(hasLyrics ? [{ id: 'lyrics' as const, label: 'Lyrics' }] : []),
    ...(hasDetails ? [{ id: 'details' as const, label: 'Details' }] : []),
  ];
  const at = Math.max(
    0,
    tabs.findIndex((t) => t.id === panel),
  );
  return (
    <div
      className={`player-panel fixed inset-0 z-20 flex justify-center bg-slate-900 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ${closing ? 'panel-out pointer-events-none' : 'panel-in'}`}
    >
      <div className="flex w-full max-w-4xl min-h-0 flex-col">
        <div className="flex items-center gap-2 px-4 pt-3 pb-2">
          <div
            role="tablist"
            aria-label="Player panel"
            style={{ width: `${tabs.length * 6.5 + 0.5}rem` }}
            className="relative flex rounded-full bg-white/5 p-1"
          >
            {tabs.length > 1 && (
              <span
                aria-hidden="true"
                style={{ width: `calc((100% - 0.5rem) / ${tabs.length})`, transform: `translateX(${at * 100}%)` }}
                className="absolute inset-y-1 left-1 rounded-full bg-white shadow transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
            )}
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={panel === t.id} onClick={() => onPanel(t.id)} className={TAB}>
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Close panel"
            title="Close panel"
            onClick={onClose}
            className="ml-auto grid place-items-center w-8 h-8 rounded-full text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer transition active:scale-90"
          >
            <HiXMark className="w-5 h-5" />
          </button>
        </div>
        {/* Keyed so that switching tabs slides the new content in. */}
        <div key={panel} role="tabpanel" className="panel-swap flex flex-1 flex-col min-h-0">
          {children}
        </div>
      </div>
    </div>
  );
};

export default PlayerPanel;
