import React from 'react';
import { HiArrowUpTray, HiXMark } from 'react-icons/hi2';
import type { HistoryRow, HistorySource } from '../lib/pagePlugin';
import { fileSize, type UploadEntry } from '../lib/uploads';
import FoldIcon from './FoldIcon';
import { button, ICON_BUTTON, SMALL_FOLD } from './ui';

const nameOf = (path: string) => path.split('/').pop()!;

const State: React.FC<{ entry: UploadEntry }> = ({ entry: { status, name, path, reason, gone } }) => {
  if (status === 'failed')
    return (
      <>
        <span className="text-red-400">Failed</span>
        <span className="block text-red-400 [overflow-wrap:anywhere]">{reason} To try again, choose the file again in the Library.</span>
      </>
    );
  if (status === 'cancelled') return <>Stopped before all of it had arrived</>;
  const other = path && nameOf(path) !== name;
  return (
    <>
      <span className="text-green-400">{status === 'added' ? 'Added' : 'Already in your library'}</span>
      {other && (
        <>
          {' as '}
          <bdi>{nameOf(path)}</bdi>
        </>
      )}
      {gone && ' · no longer in the library'}
    </>
  );
};

/** Files uploaded together, as one row of the history that opens to its files. A single file is a row of its own. */
const UploadHistory: React.FC<{ entries: UploadEntry[]; onShow: (paths: string[]) => void; onRemove: () => void }> = ({
  entries,
  onShow,
  onRemove,
}) => {
  const [first] = entries;
  const one = entries.length === 1;
  const title = one ? first.name : `${entries.length} files uploaded`;
  const count = (status: UploadEntry['status']) => entries.filter((e) => e.status === status).length;
  const here = entries.flatMap((e) => (e.path && !e.gone ? [e.path] : []));
  const when = new Date(first.at).toLocaleString();
  return (
    <div className="flex items-start gap-2">
      <span className="grid h-9 w-9 shrink-0 place-items-center text-slate-400">
        <HiArrowUpTray aria-hidden="true" className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1 text-xs text-slate-400">
        <div dir="auto" title={title} className="truncate text-left text-sm text-slate-200">
          {title}
        </div>
        {one ? (
          <>
            <p>
              Uploaded · {fileSize(first.size)} · {when}
            </p>
            <p className="mt-1">
              <State entry={first} />
            </p>
          </>
        ) : (
          <>
            <p>
              {[
                count('added') && `${count('added')} added`,
                count('duplicate') && `${count('duplicate')} already there`,
                count('failed') && `${count('failed')} failed`,
                count('cancelled') && `${count('cancelled')} cancelled`,
              ]
                .filter(Boolean)
                .join(', ')}{' '}
              · {when}
            </p>
            <details className="mt-1">
              <summary className={SMALL_FOLD}>
                <FoldIcon small /> Show the files
              </summary>
              <ul className="mt-1 space-y-1">
                {entries.map((e) => (
                  <li key={e.id} className="rounded-lg bg-black/20 px-3 py-1.5">
                    <span dir="auto" title={e.name} className="block truncate text-left text-slate-200">
                      {e.name}
                    </span>
                    {fileSize(e.size)} · <State entry={e} />
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
        {here.length > 0 && (
          <div className="mt-2 text-right">
            <button type="button" onClick={() => onShow(here)} aria-label={`Show ${title} in Library`} className={button()}>
              Show in Library
            </button>
          </div>
        )}
      </div>
      <button type="button" onClick={onRemove} aria-label={`Remove ${title}`} className={ICON_BUTTON}>
        <HiXMark className="w-4 h-4" />
      </button>
    </div>
  );
};

interface Uploads {
  entries: UploadEntry[];
  keep: boolean;
  error?: string;
  onShow: (paths: string[]) => void;
  /** Take one group off the list, or all. */
  onForget: (batch?: string) => void;
}

/** The uploaded files, for the History tab: those chosen together are one row, newest first. */
export const uploadSource = ({ entries, keep, error, onShow, onForget }: Uploads): HistorySource => {
  const grouped = (list: UploadEntry[]): HistoryRow[] => {
    const groups = new Map<string, UploadEntry[]>();
    for (const e of list) groups.set(e.batch, [...(groups.get(e.batch) ?? []), e]);
    return [...groups].map(([batch, files]) => ({
      key: batch,
      at: files[0].at,
      texts: files.map((f) => `${f.name} ${f.path ?? ''}`),
      size: files.length,
      content: <UploadHistory entries={files} onShow={onShow} onRemove={() => onForget(batch)} />,
    }));
  };
  return {
    id: 'uploads',
    label: 'Uploads',
    rows: grouped(entries),
    failed: grouped(entries.filter((e) => e.status === 'failed')),
    onClear: () => onForget(),
    empty: 'No uploads yet.',
    off: keep ? undefined : 'Upload history is off in Settings: new uploads are not listed.',
    error,
    note: 'Removing something here never deletes a file.',
  };
};
