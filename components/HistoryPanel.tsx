import React, { useState } from 'react';
import { HiStar, HiXMark } from 'react-icons/hi2';
import { linkKey, needsRetry, type HistoryEntry } from '../lib/history';
import { thumbUrl } from '../lib/runner';
import Group from './Group';
import LinkAttempts from './LinkAttempts';
import { describe } from './LinkCheck';
import Segmented from './Segmented';
import Thumb from './Thumb';
import { button, CELL, ICON_BUTTON, iconButton } from './ui';

interface Props {
  history: HistoryEntry[];
  /** Where it is kept, for the note at the bottom. */
  where: 'container' | 'browser';
  keep: boolean;
  error?: string;
  onUse: (entry: HistoryEntry) => void;
  /** Start downloading again in the container. Left out where there is none. */
  onRun?: (entry: HistoryEntry) => void;
  onPin: (entry: HistoryEntry, pinned: boolean) => void;
  onRemove: (entry: HistoryEntry) => void;
  onClear: () => void;
}

const VIA = { run: 'Run in container', copy: 'Copied', note: 'From your notes' };

/**
 * Saved links: pinned ones first, then the most recent. "Failed" leaves the links still to be picked up, one row each.
 * "Use again" and "Run here" put back the link and the options it was used with.
 */
const HistoryPanel: React.FC<Props> = ({ history, where, keep, error, onUse, onRun, onPin, onRemove, onClear }) => {
  const [filter, setFilter] = useState<'all' | 'failed'>('all');
  const retry = needsRetry(history);
  const seen = new Set<string>();
  const failed = history.filter((e) => {
    const key = linkKey(e.url);
    if (!retry(e) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const sorted = filter === 'failed' ? failed : [...history.filter((e) => e.pinned), ...history.filter((e) => !e.pinned)];
  // Only the container keeps pictures. Until one link has one, the rows stay as they are.
  const pictures = where === 'container' && history.some((e) => e.info?.thumb);
  return (
    <Group
      title="History"
      footer={
        <>
          {where === 'container' ? 'Kept on your container, shared by every device you use it from.' : 'Stored only in this browser.'}{' '}
          Failed links stay until they download or you remove them.
          {onRun && ' Run here uses the options the link was last run with.'}
        </>
      }
    >
      <div className={`${CELL} py-3 space-y-2`}>
        <Segmented
          label="Which links"
          options={[
            { value: 'all', label: `All ${history.length}` },
            { value: 'failed', label: `Failed ${failed.length}` },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {!keep && <p className="text-xs text-amber-300">History is off in Settings: new links are not recorded.</p>}
        {error && (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        )}
      </div>
      {sorted.length === 0 ? (
        <p className={`${CELL} text-sm text-slate-400`}>{filter === 'failed' ? 'Nothing has failed.' : 'No links yet.'}</p>
      ) : (
        <ul className="divide-y divide-white/10">
          {sorted.map((e) => {
            const name = e.info?.title ?? e.url;
            return (
              <li key={`${e.at}-${e.url}-${e.command}`} className="px-3 sm:px-6 py-3">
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
              </li>
            );
          })}
        </ul>
      )}
      {history.length > 0 && (
        <div className={`${CELL} py-3 text-right`}>
          <button type="button" onClick={onClear} className={button('quietDanger')}>
            Clear history
          </button>
        </div>
      )}
    </Group>
  );
};

export default HistoryPanel;
