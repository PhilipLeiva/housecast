import React, { Fragment, useState } from 'react';
import type { HistoryRow, HistorySource } from '../lib/pagePlugin';
import { matchesSearch, searchNote } from '../lib/search';
import Group from './Group';
import SearchField from './SearchField';
import Segmented from './Segmented';
import { button, CELL } from './ui';

interface Props {
  /** What there is a history of: the uploads, and what plugins keep. */
  sources: HistorySource[];
  /** Where it is kept, for the note at the bottom. */
  where: 'container' | 'browser';
}

type Listed = HistoryRow & { source: string };
const count = (rows: HistoryRow[]) => rows.reduce((sum, r) => sum + (r.size ?? 1), 0);

/** One list of everything kept, pinned rows first, then the newest. "Failed" leaves what is still to be picked up. */
const HistoryPanel: React.FC<Props> = ({ sources, where }) => {
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const several = sources.length > 1;
  const failed = filter === 'failed';
  const shown = filter === 'all' || failed ? sources : sources.filter((s) => s.id === filter);
  const rows: Listed[] = shown.flatMap((s) => (failed ? s.failed : s.rows).map((r) => ({ ...r, source: s.id })));
  const pinned = failed ? [] : rows.filter((r) => r.pinned);
  const others = failed ? rows : rows.filter((r) => !r.pinned);
  // One kind alone stays in the order it is kept in.
  if (sources.filter((s) => s.rows.length > 0).length > 1) others.sort((a, b) => b.at - a.at);
  const listed = [...pinned, ...others];
  const found = listed.filter((r) => r.texts.some((text) => matchesSearch(query, text)));
  const total = sources.reduce((sum, s) => sum + count(s.rows), 0);
  const notes = sources.flatMap((s) => (s.note ? [s.note] : []));
  return (
    <>
      {sources.map((s) => s.above && <Fragment key={s.id}>{s.above}</Fragment>)}
      <Group
        title="History"
        footer={[
          where === 'container' ? 'Kept on your container, shared by every device you use it from.' : 'Stored only in this browser.',
          ...notes,
        ].join(' ')}
      >
        <div className={`${CELL} py-3 space-y-2`}>
          <Segmented
            label="What to show"
            options={[
              { value: 'all', label: `All ${total}` },
              ...(several ? sources.map((s) => ({ value: s.id, label: s.label })) : []),
              { value: 'failed', label: `Failed ${sources.reduce((sum, s) => sum + count(s.failed), 0)}` },
            ]}
            value={filter}
            onChange={setFilter}
          />
          {total > 1 && (
            <SearchField
              label="Search history"
              value={query}
              onChange={setQuery}
              note={searching ? searchNote(found.length, listed.length, 'row', false) : ''}
            />
          )}
          {sources.map(
            (s) =>
              s.off && (
                <p key={s.id} className="text-xs text-amber-300">
                  {s.off}
                </p>
              ),
          )}
          {sources.map(
            (s) =>
              s.error && (
                <p key={s.id} role="alert" className="text-xs text-red-400">
                  {s.error}
                </p>
              ),
          )}
        </div>
        {listed.length === 0 ? (
          <p className={`${CELL} text-sm text-slate-400`}>
            {failed ? 'Nothing has failed.' : shown.length === 1 ? shown[0].empty : 'Nothing yet.'}
          </p>
        ) : found.length === 0 ? null : (
          <ul className="divide-y divide-white/10">
            {found.map((row) => (
              <li key={`${row.source} ${row.key}`} className="px-3 sm:px-6 py-3">
                {row.content}
              </li>
            ))}
          </ul>
        )}
        {/* Clearing takes everything, not just what a search shows, so it is not offered during one. */}
        {shown.some((s) => s.rows.length > 0) && !failed && !searching && (
          <div className={`${CELL} py-3 text-right`}>
            <button type="button" onClick={() => shown.forEach((s) => s.rows.length > 0 && s.onClear())} className={button('quietDanger')}>
              {filter === 'all' ? 'Clear history' : `Clear ${shown[0].label.toLowerCase()}`}
            </button>
          </div>
        )}
      </Group>
    </>
  );
};

export default HistoryPanel;
