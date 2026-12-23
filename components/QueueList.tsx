import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { HiBars2, HiChevronDown, HiChevronUp, HiXMark } from 'react-icons/hi2';
import { useDragReorder } from '../hooks/useDragReorder';
import { useTrackSearch } from '../hooks/useTrackSearch';
import { useTrackTags } from '../hooks/useTrackTags';
import type { Queue, Track } from '../lib/queue';
import { searchNote } from '../lib/search';
import SearchField from './SearchField';
import Thumb from './Thumb';

const SMALL_BUTTON =
  'shrink-0 grid place-items-center w-7 h-8 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer transition active:scale-90 disabled:opacity-20 disabled:cursor-default disabled:hover:bg-transparent';

/** Rows drawn of a longer queue: enough for a tall screen, and some to scroll into on both sides. */
const DRAWN = 80;
const BEFORE = 25;
/** A row and the gap below it, in pixels, until they can be measured. */
const PITCH = 56;

interface Props {
  queue: Queue;
  playing: boolean;
  onPlay: (index: number) => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onClear: () => void;
}

const kind = (track: Track) => (track.file ?? track.id).split('.').pop()?.toUpperCase();

/** A queued track's title and artist, from its tags once read, else its file name. */
const QueueText: React.FC<{ track: Track; active: boolean; playing: boolean }> = ({ track, active, playing }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const tags = useTrackTags(track.file, ref);
  return (
    <span ref={ref} className="min-w-0">
      <span dir="auto" className={`block truncate text-sm ${active ? 'font-semibold text-emerald-300' : 'text-slate-200'}`}>
        {tags?.title || track.title}
      </span>
      <span className="block truncate text-slate-500">
        {active ? `${playing ? 'Now playing' : 'Paused'} · ` : ''}
        {tags?.artist ? <bdi>{tags.artist}</bdi> : kind(track)}
      </span>
    </span>
  );
};

const QueueList: React.FC<Props> = ({ queue, playing, onPlay, onMove, onRemove, onClear }) => {
  const listRef = useRef<HTMLOListElement>(null);
  /** The arrow to focus again once its row has moved, so it can be pressed repeatedly from the keyboard. */
  const refocus = useRef<{ at: number; up: boolean } | null>(null);
  const tops = useRef(new Map<string, number>());
  const [pitch, setPitch] = useState(PITCH);
  const count = queue.tracks.length;
  /** The first row drawn; the rows left out are empty room of the same height. */
  const [first, setFirst] = useState(() => Math.max(0, queue.index - BEFORE));

  // The same file may be queued twice, so number the repeats; a key by position would not follow a move.
  const times = new Map<string, number>();
  const keys = queue.tracks.map((t) => {
    const n = times.get(t.id) ?? 0;
    times.set(t.id, n + 1);
    return `${t.id}#${n}`;
  });

  const [query, setQuery] = useState('');
  const search = useTrackSearch(
    query,
    queue.tracks.flatMap((t) => (t.file ? [t.file] : [])),
  );
  /** A search narrows the list and stops reordering. */
  const filtered = search.active;
  /** The queue places of the rows the list is made of. */
  const places = queue.tracks.map((_, i) => i).filter((i) => !filtered || search.matches(queue.tracks[i].file, queue.tracks[i].title));
  const total = places.length;

  // Rows that changed place slide there from where they were.
  useLayoutEffect(() => {
    const rows = Array.from(listRef.current?.children ?? []) as HTMLElement[];
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // All read before the first one is animated: reading a position after that lays the whole page out again.
    const now = new Map(rows.map((row) => [row.dataset.key!, row.offsetTop]));
    rows.forEach((row) => {
      const key = row.dataset.key!;
      const before = tops.current.get(key);
      const top = now.get(key)!;
      if (!still && before !== undefined && before !== top)
        row.animate?.([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
          duration: 260,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        });
    });
    tops.current = now;
  });

  useEffect(() => {
    const target = refocus.current;
    if (!target) return;
    refocus.current = null;
    const row = listRef.current?.querySelector(`[aria-posinset="${target.at + 1}"]`);
    const buttons = row?.querySelectorAll<HTMLButtonElement>('button[data-move]');
    if (!buttons) return;
    const [up, down] = buttons;
    const wanted = target.up ? up : down;
    (wanted.disabled ? (target.up ? down : up) : wanted).focus();
  });

  // Open on the entry that is playing.
  useEffect(() => {
    listRef.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  const { drag, offset, handleProps } = useDragReorder({
    listRef,
    count,
    gap: 4,
    onMove: (from, to) => {
      tops.current.clear(); // the rows are already where they are going
      onMove(from, to);
    },
  });

  const onScroll = () => {
    const list = listRef.current!;
    const [a, b] = Array.from(list.children) as HTMLElement[];
    if (a && b && b.offsetTop > a.offsetTop) setPitch(b.offsetTop - a.offsetTop);
    const at = Math.max(0, Math.floor(list.scrollTop / pitch) - BEFORE);
    setFirst(at - (at % 10)); // in steps, so that not every row scrolled past draws the list again
  };
  // The dragged row stays drawn however far the list scrolls: it holds the pointer.
  const from = Math.min(first, Math.max(0, total - DRAWN), drag?.from ?? total);
  const to = Math.min(total, Math.max(first + DRAWN, (drag?.from ?? 0) + 1));

  return (
    <>
      <div className="flex items-center justify-between gap-2 px-5 pb-1 text-slate-400">
        <span>
          {queue.index + 1} of {queue.tracks.length}
        </span>
        <button
          type="button"
          onClick={onClear}
          className="rounded-full px-3 py-1 text-slate-300 hover:bg-red-500/15 hover:text-red-300 cursor-pointer transition"
        >
          Clear queue
        </button>
      </div>
      {count > 1 && (
        <div className="px-4 pb-2">
          <SearchField
            label="Search the queue"
            value={query}
            onChange={(value) => {
              setQuery(value);
              setFirst(0);
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
            note={filtered ? searchNote(total, count, 'file', search.reading) : ''}
          />
        </div>
      )}
      <ol
        ref={listRef}
        aria-label="Queue"
        onScroll={total > DRAWN ? onScroll : undefined}
        className="panel-scroll relative min-h-0 overflow-y-auto overscroll-contain space-y-1 px-2 pb-3"
      >
        {places.slice(from, to).map((i, n) => {
          const t = queue.tracks[i];
          const at = from + n;
          const active = i === queue.index;
          const dragged = drag?.from === i;
          return (
            <li
              key={keys[i]}
              data-key={keys[i]}
              data-title={t.title}
              aria-posinset={i + 1}
              aria-setsize={count}
              style={{
                transform: offset(i) ? `translateY(${offset(i)}px)` : undefined,
                // Room for the rows left out. As padding of the list it would keep the list from fitting its panel.
                marginTop: n === 0 && from > 0 ? from * pitch : undefined,
                marginBottom: at === to - 1 && to < total ? (total - to) * pitch : undefined,
              }}
              className={`group flex items-center gap-2 h-13 rounded-xl pr-1 ${
                dragged
                  ? 'relative z-10 bg-slate-700 shadow-xl shadow-black/50'
                  : `${drag ? 'transition-transform duration-200' : 'transition-colors'} ${active ? 'bg-emerald-400/10' : 'hover:bg-white/5'}`
              }`}
            >
              {!filtered && (
                <span
                  aria-hidden="true"
                  title="Drag to reorder"
                  {...handleProps(i)}
                  className={`self-stretch grid place-items-center w-8 shrink-0 touch-none text-slate-600 group-hover:text-slate-400 ${drag ? 'cursor-grabbing' : 'cursor-grab'}`}
                >
                  <HiBars2 className="w-4 h-4" />
                </span>
              )}
              <button
                type="button"
                onClick={() => onPlay(i)}
                aria-current={active || undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 self-stretch text-left cursor-pointer ${filtered ? 'pl-2' : ''}`}
              >
                <span className="relative grid place-items-center w-10 h-10 shrink-0 overflow-hidden rounded-lg bg-slate-800">
                  <Thumb src={t.artworkUrl} />
                  {active && (
                    <span aria-hidden="true" className={`eq absolute inset-0 ${playing ? '' : 'eq-paused'}`}>
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </span>
                <QueueText track={t} active={active} playing={playing} />
              </button>
              {(filtered ? [] : ([true, false] as const)).map((up) => (
                <button
                  key={String(up)}
                  type="button"
                  data-move
                  onClick={() => {
                    const to = up ? i - 1 : i + 1;
                    refocus.current = { at: to, up };
                    onMove(i, to);
                  }}
                  disabled={up ? i === 0 : i === queue.tracks.length - 1}
                  aria-label={`Move ${t.title} ${up ? 'up' : 'down'}`}
                  title={up ? 'Move up' : 'Move down'}
                  className={SMALL_BUTTON}
                >
                  {up ? <HiChevronUp className="w-4 h-4" /> : <HiChevronDown className="w-4 h-4" />}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onRemove(i)}
                aria-label={`Remove ${t.title} from queue`}
                title="Remove"
                className={SMALL_BUTTON}
              >
                <HiXMark className="w-4 h-4" />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
};

export default QueueList;
