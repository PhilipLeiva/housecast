import React, { useState } from 'react';
import { HiStar, HiXMark } from 'react-icons/hi2';
import { linkKey, needsRetry, type HistoryEntry } from '../lib/history';
import { thumbUrl } from '../lib/runner';
import { matchesSearch, searchNote } from '../lib/search';
import type { UploadEntry } from '../lib/uploads';
import Group from './Group';
import LinkAttempts from './LinkAttempts';
import { describe } from './LinkCheck';
import SearchField from './SearchField';
import Segmented from './Segmented';
import Thumb from './Thumb';
import UploadHistory from './UploadHistory';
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
  /** The files uploaded into the library. Only with the container. */
  uploads?: {
    entries: UploadEntry[];
    keep: boolean;
    onShow: (paths: string[]) => void;
    /** Take one group off the list, or all. */
    onForget: (batch?: string) => void;
  };
}

type Filter = 'all' | 'uploads' | 'downloads' | 'failed';
type Row = { at: number; link: HistoryEntry } | { at: number; files: UploadEntry[] };

/** Uploads chosen together, newest group first. */
const grouped = (entries: UploadEntry[]): Row[] => {
  const groups = new Map<string, UploadEntry[]>();
  for (const e of entries) groups.set(e.batch, [...(groups.get(e.batch) ?? []), e]);
  return [...groups.values()].map((files) => ({ at: files[0].at, files }));
};

const VIA = { run: 'Run in container', copy: 'Copied', note: 'From your notes' };

/**
 * Saved links and uploaded files: pinned links first, then the most recent. "Failed" leaves the links still to be picked up, one row each.
 * "Use again" and "Run here" put back the link and the options it was used with.
 */
const HistoryPanel: React.FC<Props> = ({ history, where, keep, error, onUse, onRun, onPin, onRemove, onClear, uploads }) => {
  const [filter, setFilter] = useState<Filter>('all');
  const retry = needsRetry(history);
  const seen = new Set<string>();
  const failed = history.filter((e) => {
    const key = linkKey(e.url);
    if (!retry(e) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const files = uploads?.entries ?? [];
  const failedFiles = files.filter((e) => e.status === 'failed');
  const links = filter === 'failed' ? failed : filter === 'uploads' ? [] : history;
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const link = (e: HistoryEntry): Row => ({ at: e.at, link: e });
  const others = [
    ...links.filter((e) => filter === 'failed' || !e.pinned).map(link),
    ...grouped(filter === 'failed' ? failedFiles : filter === 'downloads' ? [] : files),
  ];
  // Stable: without uploads the links stay in the order they are kept in.
  if (files.length) others.sort((a, b) => b.at - a.at);
  const listed = [...(filter === 'failed' ? [] : links.filter((e) => e.pinned).map(link)), ...others];
  // Files uploaded together stay one row, shown when any of them matches.
  const sorted = listed.filter((row) =>
    'files' in row
      ? row.files.some((f) => matchesSearch(query, `${f.name} ${f.path ?? ''}`))
      : matchesSearch(query, `${row.link.info?.title ?? ''} ${row.link.info?.uploader ?? ''} ${row.link.url}`),
  );
  const clears = filter === 'uploads' ? files.length > 0 : filter === 'downloads' ? history.length > 0 : history.length + files.length > 0;
  // Only the container keeps pictures. Until one link has one, the rows stay as they are.
  const pictures = where === 'container' && history.some((e) => e.info?.thumb);
  return (
    <Group
      title="History"
      footer={
        <>
          {where === 'container' ? 'Kept on your container, shared by every device you use it from.' : 'Stored only in this browser.'}{' '}
          {uploads && 'Removing something here never deletes a file. '}Failed links stay until they download or you remove them.
          {onRun && ' Run here uses the options the link was last run with.'}
        </>
      }
    >
      <div className={`${CELL} py-3 space-y-2`}>
        <Segmented
          label="What to show"
          options={[
            { value: 'all', label: `All ${history.length + files.length}` },
            ...(uploads
              ? [
                  { value: 'uploads' as const, label: 'Uploads' },
                  { value: 'downloads' as const, label: 'Downloads' },
                ]
              : []),
            { value: 'failed', label: `Failed ${failed.length + failedFiles.length}` },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {history.length + files.length > 1 && (
          <SearchField
            label="Search history"
            value={query}
            onChange={setQuery}
            note={searching ? searchNote(sorted.length, listed.length, 'row', false) : ''}
          />
        )}
        {!keep && <p className="text-xs text-amber-300">History is off in Settings: new links are not recorded.</p>}
        {uploads && !uploads.keep && (
          <p className="text-xs text-amber-300">Upload history is off in Settings: new uploads are not listed.</p>
        )}
        {error && (
          <p role="alert" className="text-xs text-red-400">
            {error}
          </p>
        )}
      </div>
      {listed.length === 0 ? (
        <p className={`${CELL} text-sm text-slate-400`}>
          {filter === 'failed'
            ? 'Nothing has failed.'
            : filter === 'uploads'
              ? 'No uploads yet.'
              : uploads && filter === 'all'
                ? 'Nothing yet.'
                : 'No links yet.'}
        </p>
      ) : sorted.length === 0 ? null : (
        <ul className="divide-y divide-white/10">
          {sorted.map((row) => {
            if ('files' in row)
              return (
                <li key={row.files[0].batch} className="px-3 sm:px-6 py-3">
                  <UploadHistory entries={row.files} onShow={uploads!.onShow} onRemove={() => uploads!.onForget(row.files[0].batch)} />
                </li>
              );
            const e = row.link;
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
      {/* Clearing takes everything, not just what a search shows, so it is not offered during one. */}
      {clears && filter !== 'failed' && !searching && (
        <div className={`${CELL} py-3 text-right`}>
          <button
            type="button"
            onClick={() => {
              if (filter !== 'uploads') onClear();
              if (filter !== 'downloads') uploads?.onForget();
            }}
            className={button('quietDanger')}
          >
            {{ all: 'Clear history', uploads: 'Clear uploads', downloads: 'Clear downloads' }[filter]}
          </button>
        </div>
      )}
    </Group>
  );
};

export default HistoryPanel;
