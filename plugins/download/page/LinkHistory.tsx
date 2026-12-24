import React from 'react';
import { HiStar, HiXMark } from 'react-icons/hi2';
import Thumb from '../../../components/Thumb';
import { button, ICON_BUTTON, iconButton } from '../../../components/ui';
import type { HistoryRow, HistorySource } from '../../../lib/pagePlugin';
import { linkKey, needsRetry, type HistoryEntry } from '../lib/history';
import { thumbUrl } from './api';
import LinkAttempts from './LinkAttempts';
import { describe } from './LinkCheck';

interface Actions {
  onUse: (entry: HistoryEntry) => void;
  /** Start downloading again in the container. Left out where there is none. */
  onRun?: (entry: HistoryEntry) => void;
  onPin: (entry: HistoryEntry, pinned: boolean) => void;
  onRemove: (entry: HistoryEntry) => void;
}

const VIA = { run: 'Run in container', copy: 'Copied', note: 'From your notes' };

/** A link that was copied or run. "Use again" and "Run here" put back the link and the options it was used with. */
const LinkRow: React.FC<Actions & { entry: HistoryEntry; pictures: boolean }> = ({ entry: e, pictures, onUse, onRun, onPin, onRemove }) => {
  const name = e.info?.title ?? e.url;
  return (
    <>
      <div className="flex items-start gap-2">
        <button
          type="button"
          onClick={() => onPin(e, !e.pinned)}
          aria-label={e.pinned ? `Unpin ${name}` : `Pin ${name}`}
          aria-pressed={Boolean(e.pinned)}
          title={e.pinned ? 'Pinned: kept until you unpin it' : 'Pin to keep it'}
          className={iconButton(e.pinned ? 'text-amber-300' : undefined)}
        >
          <HiStar className="w-4 h-4" />
        </button>
        {/* On a phone the picture goes above the text, which would otherwise have no room left. */}
        <div className="min-w-0 grow flex flex-col sm:flex-row sm:items-start gap-x-3 gap-y-1">
          {pictures && (
            <span
              className={`${e.info?.thumb ? 'flex' : 'hidden sm:flex'} shrink-0 w-16 h-9 items-center justify-center overflow-hidden rounded bg-slate-900`}
            >
              <Thumb src={e.info?.thumb && thumbUrl(e.info.thumb)} />
            </span>
          )}
          <div className="min-w-0 max-w-full grow">
            {/* Without a title the link is all that tells rows apart, so it wraps instead of being cut. */}
            <div dir="auto" className={`text-left text-sm text-slate-200 ${e.info ? 'truncate' : 'break-all'}`} title={e.url}>
              {name}
            </div>
            <div className="truncate text-xs text-slate-400">
              {e.info && describe(e.info) ? `${describe(e.info)} · ` : ''}
              {VIA[e.via]}
              {!e.attempts && ` · ${new Date(e.at).toLocaleString()}`}
            </div>
            {e.info && (
              <div className="truncate text-xs text-slate-500" title={e.url}>
                {e.url}
              </div>
            )}
            {e.attempts && <LinkAttempts attempts={e.attempts} />}
          </div>
        </div>
        <button type="button" onClick={() => onRemove(e)} aria-label={`Remove ${name}`} className={ICON_BUTTON}>
          <HiXMark className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => onUse(e)} aria-label={`Use again ${name}`} className={button()}>
          Use again
        </button>
        {onRun && (
          <button type="button" onClick={() => onRun(e)} aria-label={`Run ${name} here`} className={button('primary')}>
            Run here
          </button>
        )}
      </div>
    </>
  );
};

interface Links extends Actions {
  history: HistoryEntry[];
  where: 'container' | 'browser';
  keep: boolean;
  error?: string;
  above?: React.ReactNode;
  onClear: () => void;
}

/** The saved links, for the History tab. Under "Failed" those still to be picked up, one row each. */
export const linkSource = ({ history, where, keep, error, above, onClear, ...actions }: Links): HistorySource => {
  // Only the container keeps pictures. Until one link has one, the rows stay as they are.
  const pictures = where === 'container' && history.some((e) => e.info?.thumb);
  const row = (e: HistoryEntry): HistoryRow => ({
    key: `${e.at}-${e.url}-${e.command}`,
    at: e.at,
    pinned: e.pinned,
    texts: [`${e.info?.title ?? ''} ${e.info?.uploader ?? ''} ${e.url}`],
    content: <LinkRow entry={e} pictures={pictures} {...actions} />,
  });
  const retry = needsRetry(history);
  const seen = new Set<string>();
  const failed = history.filter((e) => {
    const key = linkKey(e.url);
    if (!retry(e) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    id: 'downloads',
    label: 'Downloads',
    rows: history.map(row),
    failed: failed.map(row),
    onClear,
    empty: 'No links yet.',
    off: keep ? undefined : 'History is off in Settings: new links are not recorded.',
    error,
    note: `Failed links stay until they download or you remove them.${actions.onRun ? ' Run here uses the options the link was last run with.' : ''}`,
    above,
  };
};
