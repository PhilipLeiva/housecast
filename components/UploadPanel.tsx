import React from 'react';
import { HiXMark } from 'react-icons/hi2';
import type { Upload, Uploads } from '../hooks/useUploads';
import { useRowBatches } from '../hooks/useRowBatches';
import { fileSize } from '../lib/uploads';
import { button, ICON_BUTTON } from './ui';

const nameOf = (path: string) => path.split('/').pop()!;
const files = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'file' : 'files'}`;

const Line: React.FC<{ upload: Upload }> = ({ upload: { state, sent, size, name, path, reason } }) => {
  if (state === 'sending')
    return (
      <>
        {Math.floor((sent / size) * 100)}% of {fileSize(size)}
      </>
    );
  if (state === 'failed') return <span className="text-red-400">{reason}</span>;
  if (state === 'duplicate')
    return (
      <>
        Already in your library
        {path && nameOf(path) !== name && (
          <>
            {' as '}
            <bdi>{nameOf(path)}</bdi>
          </>
        )}
      </>
    );
  if (state === 'added')
    return (
      <>
        Added as <bdi>{nameOf(path!)}</bdi>
      </>
    );
  return <>{{ waiting: 'Waiting', checking: 'Checking the file', cancelled: 'Cancelled' }[state]}</>;
};

/** What is being uploaded, and how it went. Files that simply arrived are counted; they are in the list below. */
const UploadPanel: React.FC<{ uploads: Uploads }> = ({ uploads }) => {
  const { items, active, retry, cancel, cancelAll, dismiss } = uploads;
  const count = (...states: Upload['state'][]) => items.filter((u) => states.includes(u.state)).length;
  const wanted = items.filter((u) => u.state !== 'failed' && u.state !== 'cancelled');
  const size = wanted.reduce((sum, u) => sum + u.size, 0);
  const sent = wanted.reduce((sum, u) => sum + (u.state === 'added' || u.state === 'duplicate' ? u.size : u.sent), 0);
  const percent = size ? Math.floor((sent / size) * 100) : 0;
  const rows = items.filter((u) => !(u.state === 'added' && u.path && nameOf(u.path) === u.name));
  const { rows: drawn, more, moreRef, showMore } = useRowBatches(rows.length);

  const left = count('waiting', 'sending', 'checking');
  const said = [
    count('added') && `${files(count('added'))} added`,
    count('duplicate') && `${count('duplicate').toLocaleString()} already in your library`,
    count('failed') && `${count('failed').toLocaleString()} failed`,
    count('cancelled') && `${count('cancelled').toLocaleString()} cancelled`,
  ].filter(Boolean);
  return (
    <section aria-label="Uploads" className="mb-4 rounded-3xl border border-white/10 bg-white/5 px-4 sm:px-6 py-4">
      <div className="flex items-center gap-3">
        <p role="status" className="min-w-0 flex-1 text-sm text-slate-100">
          {active ? `Uploading, ${files(left)} to go` : said.join(', ')}
        </p>
        {active ? (
          <button type="button" onClick={cancelAll} className={button('quiet')}>
            Cancel all
          </button>
        ) : (
          <button type="button" onClick={dismiss} aria-label="Close uploads" title="Close" className={ICON_BUTTON}>
            <HiXMark className="w-5 h-5" />
          </button>
        )}
      </div>
      {active && (
        <div
          role="progressbar"
          aria-label="Uploading"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"
        >
          <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>
      )}
      {rows.length > 0 && (
        <ul aria-label="Uploaded files" className="panel-scroll mt-3 max-h-72 overflow-y-auto divide-y divide-white/10">
          {rows.slice(0, drawn).map((u) => (
            <li key={u.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1">
                <span dir="auto" title={u.name} className="block truncate text-sm text-slate-200">
                  {u.name}
                </span>
                <span className="block text-xs text-slate-400 [overflow-wrap:anywhere]">
                  <Line upload={u} />
                </span>
              </span>
              {(u.state === 'waiting' || u.state === 'sending') && (
                <button type="button" onClick={() => cancel(u.id)} aria-label={`Cancel ${u.name}`} title="Cancel" className={ICON_BUTTON}>
                  <HiXMark className="w-4 h-4" />
                </button>
              )}
              {(u.state === 'cancelled' || (u.state === 'failed' && !u.final)) && (
                <button type="button" onClick={() => retry(u.id)} aria-label={`Try ${u.name} again`} className={button()}>
                  Try again
                </button>
              )}
            </li>
          ))}
          {more && (
            <li className="py-1 text-center">
              <button ref={moreRef} type="button" onClick={showMore} className={button('quiet')}>
                Show more
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
};

export default UploadPanel;
