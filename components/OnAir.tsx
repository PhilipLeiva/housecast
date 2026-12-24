import React, { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { HiForward, HiQueueList, HiStop } from 'react-icons/hi2';
import type { Station } from '../hooks/useStation';
import { useTrackSearch } from '../hooks/useTrackSearch';
import { useTrackTags } from '../hooks/useTrackTags';
import { clock } from '../lib/clock';
import type { Playlist } from '../lib/playlists';
import { artworkUrl, type StreamStatus } from '../lib/runner';
import { searchNote } from '../lib/search';
import PlannedStart from './PlannedStart';
import SearchField from './SearchField';
import StreamHealth from './StreamHealth';
import Thumb from './Thumb';
import { button } from './ui';

/** The second line of a row whose file names no artist. */
const fileType = (path: string) => /\.([^./]+)$/.exec(path)?.[1].toUpperCase();
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** Headings and rows in the type of the listener page's Playlist screen. */
const LIST_TITLE = 'text-xl font-bold tracking-tight text-white';
const COVER = 'relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-white/10';

const Words: React.FC<{ title: string; artist?: string }> = ({ title, artist }) => (
  <span className="min-w-0 flex-1 text-left">
    <span dir="auto" className="block truncate text-left font-medium text-white">
      {title}
    </span>
    {artist && (
      <span dir="auto" className="block truncate text-left text-sm text-slate-400">
        {artist}
      </span>
    )}
  </span>
);

/** Skip, with the time of the track as a ring around it and the times beside it; counted on between two answers of the server. */
const Dock: React.FC<{ status: StreamStatus; onSkip: () => void }> = ({ status, onSkip }) => {
  const { elapsed = 0, length = 0 } = status;
  const [passed, setPassed] = useState(0);
  useEffect(() => {
    const from = performance.now();
    const count = () => setPassed((performance.now() - from) / 1000);
    count();
    const timer = setInterval(count, 500);
    return () => clearInterval(timer);
  }, [status]);
  const heard = elapsed + passed;
  const time = Math.max(0, length ? Math.min(heard, length) : heard);
  return (
    <div className="mt-5">
      <span
        role="progressbar"
        aria-label="Time in the track"
        aria-valuemin={0}
        aria-valuemax={Math.round(length) || undefined}
        aria-valuenow={Math.round(time)}
        aria-valuetext={length ? `${clock(time)} of ${clock(length)}` : clock(time)}
        className="sr-only"
      />
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-6 py-2 text-sm text-slate-400 tabular-nums">
        <span aria-hidden="true" className="text-right">
          {clock(time)}
        </span>
        <button type="button" aria-label="Skip" title="Skip to the next track" onClick={onSkip} className="ring-button">
          <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute -inset-2 -rotate-90 fill-none">
            <circle cx="50" cy="50" r="47" strokeWidth="4" className="stroke-white/20" />
            <circle
              cx="50"
              cy="50"
              r="47"
              pathLength="100"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="100"
              strokeDashoffset={100 - (length ? (time / length) * 100 : 0)}
              className={`stroke-white ${time > 0 && length > 0 ? '' : 'invisible'}`}
            />
          </svg>
          <HiForward aria-hidden="true" className="h-9 w-9" />
        </button>
        <span aria-hidden="true" className="text-left">
          {length > 0 && `-${clock(length - time)}`}
        </span>
      </div>
      {/* The music is sent some seconds ahead, so the track before is still heard for a moment. */}
      <p className="mt-1 min-h-5 text-sm text-slate-400 tabular-nums">{heard < 0 && `Listeners hear it in ${Math.ceil(-heard)} s`}</p>
    </div>
  );
};

/** One track of the playlist on air. Its tags are asked for when it is near, its cover once it is on screen. */
const PickRow: React.FC<{ item: string; on: boolean; list: RefObject<Element | null>; onPick: () => void }> = ({
  item,
  on,
  list,
  onPick,
}) => {
  const ref = useRef<HTMLButtonElement>(null);
  const tags = useTrackTags(item, ref, list);
  return (
    <button
      ref={ref}
      type="button"
      title={item}
      aria-current={on || undefined}
      onClick={onPick}
      className="group flex h-16 w-full items-center gap-3.5 rounded-xl px-2 cursor-pointer transition duration-200 ease-out hover:translate-x-1 hover:bg-white/5 active:scale-[0.98] active:bg-white/10 aria-[current]:bg-white/10"
    >
      <span className={`${COVER} transition-transform duration-200 ease-out group-hover:scale-105`}>
        <Thumb src={artworkUrl(item)} iconSize="w-5 h-5" />
        {on && (
          <span aria-hidden="true" className="eq absolute inset-0">
            <i />
            <i />
            <i />
          </span>
        )}
      </span>
      {/* Always two lines, so the title does not move when the artist arrives. */}
      <Words title={tags?.title || fileName(item)} artist={tags ? tags.artist || fileType(item) : '\u00a0'} />
      {on && <span className="shrink-0 text-sm text-slate-400">On now</span>}
    </button>
  );
};

/** The tracks of the playlist on air: pressing one plays it now. Only the host has this; listeners do not choose the music. */
const TrackPicker: React.FC<{ playlist: Playlist; on: string; send: Station['send'] }> = ({ playlist, on, send }) => {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Bring the one on into view, without moving the page.
    // The row's place in the list is its `li`'s: the row itself may be on the move (see `flow-list`).
    const row = list.current?.querySelector<HTMLElement>('[aria-current]')?.closest('li');
    if (list.current && row) list.current.scrollTop = row.offsetTop - list.current.clientHeight / 2 + row.offsetHeight / 2;
  }, []);
  const [query, setQuery] = useState('');
  const search = useTrackSearch(query, playlist.items);
  const shown = playlist.items.filter((item) => search.matches(item, fileName(item)));
  // The rows in sight as the list opens, around the one on air, are dealt out in turn.
  const [first] = useState(() => Math.max(0, playlist.items.indexOf(on) - 3));
  const dealDelay = (i: number) => `${Math.min(Math.max(i - (search.active ? 0 : first), 0), 7) * 40}ms`;
  return (
    <div className="panel-swap flex flex-col lg:absolute lg:inset-0">
      <h4 className={LIST_TITLE}>Choose a track</h4>
      {playlist.items.length > 1 && (
        <div className="-ml-2 mt-2">
          <SearchField
            label="Search tracks"
            value={query}
            onChange={(value) => {
              setQuery(value);
              if (list.current) list.current.scrollTop = 0;
            }}
            note={search.active ? searchNote(shown.length, playlist.items.length, 'track', search.reading) : ''}
          />
        </div>
      )}
      {/* A new list for each search result: an edge fade would stay on a list that has become too short to scroll. */}
      <ol
        key={search.active && !search.reading ? shown.length : 'all'}
        ref={list}
        aria-label="Tracks to play now"
        className="panel-scroll flow-list relative -mx-2 mt-2 max-h-80 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable] lg:max-h-none lg:min-h-0 lg:flex-1"
      >
        {shown.map((item, i) => (
          <li key={item} style={{ '--deal-delay': dealDelay(i) } as CSSProperties}>
            <PickRow item={item} on={item === on} list={list} onPick={() => void send({ action: 'jump', item })} />
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-slate-400">Press a track to play it now. Approved requests still play next.</p>
    </div>
  );
};

const UpNext: React.FC<{ next: StreamStatus['next'] }> = ({ next }) => (
  <>
    <h4 className={LIST_TITLE}>Up next</h4>
    <ol aria-label="Up next" className="mt-1">
      {next.map((song, i) => (
        <li
          key={song.item}
          title={[song.title, song.artist].filter(Boolean).join(' · ')}
          className="arrive group flex items-center gap-3.5"
        >
          <span className={COVER}>
            <Thumb src={song.item && artworkUrl(song.item)} iconSize="w-5 h-5" />
          </span>
          {/* The line between two songs starts at the text, so the covers form one column. */}
          <span className={`flex h-16 min-w-0 flex-1 items-center ${i > 0 ? 'border-t border-white/10' : ''}`}>
            <Words title={song.title} artist={song.artist} />
          </span>
        </li>
      ))}
    </ol>
  </>
);

interface Props {
  status: StreamStatus;
  playlists: Playlist[];
  problem: string;
  send: Station['send'];
}

/** The live card while a show is on: the track, what is next, and how the stream is doing. */
const OnAir: React.FC<Props> = ({ status, playlists, problem, send }) => {
  const [picking, setPicking] = useState(false);
  const playlist = playlists.find((p) => p.id === status.playlistId && p.items.length > 0);
  const show = status.name && status.name.toLowerCase() !== 'radio' ? status.name : '';
  const choosing = picking && playlist;
  const aside = choosing || status.next.length > 0;

  return (
    <div className="text-left">
      {/* Stop ends the show for everyone, so it stays away from the buttons used all the time. */}
      <div className="flex items-center gap-3 border-b border-white/10 py-3 pl-5 pr-2 sm:pl-8 sm:pr-5">
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-400">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[13px] font-medium text-white">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-red-400 animate-pulse" />
            On air
          </span>
          <span className="tabular-nums">{status.listeners} listening</span>
        </p>
        <button type="button" onClick={() => send({ action: 'stop' })} className={`${button('quietDanger', 'md')} shrink-0`}>
          <HiStop aria-hidden="true" className="w-4 h-4" /> Stop stream
        </button>
      </div>

      <div className={`grid gap-6 px-5 sm:px-8 py-6 sm:py-8 ${aside ? 'lg:grid-cols-2 lg:gap-12' : ''}`}>
        {/* The player listeners have, with Skip where they have Play. */}
        <div className="min-w-0 text-center">
          <span className="mx-auto grid aspect-square w-44 place-items-center overflow-hidden rounded-2xl bg-white/10 shadow-[0_6px_24px_#0008] sm:w-64">
            <Thumb src={status.item && artworkUrl(status.item)} iconSize="w-14 h-14" />
          </span>
          <p className="mt-5 flex justify-center text-xs font-semibold text-slate-400">
            {show && (
              <span dir="auto" className="truncate">
                {show}
              </span>
            )}
            <span className="shrink-0 whitespace-pre">
              {show && ' · '}
              {status.index + 1} of {status.count}
            </span>
          </p>
          <h3
            dir="auto"
            title={status.title}
            className="mt-1 line-clamp-3 pb-0.5 text-[22px] leading-tight font-semibold tracking-tight text-white wrap-anywhere"
          >
            {status.title || 'Starting...'}
          </h3>
          {status.artist && (
            <p dir="auto" title={status.artist} className="line-clamp-2 text-[17px] text-slate-400 wrap-anywhere">
              {status.artist}
            </p>
          )}
          <Dock status={status} onSkip={() => void send({ action: 'skip' })} />
          {playlist && (
            <button
              type="button"
              aria-expanded={picking}
              onClick={() => setPicking(!picking)}
              className={`${button('secondary', 'md')} mt-2 aria-expanded:bg-white aria-expanded:text-slate-900`}
            >
              <HiQueueList aria-hidden="true" className="w-4 h-4" /> Choose track
            </button>
          )}
          {problem && (
            <p role="alert" className="mt-4 text-sm text-red-300 wrap-anywhere">
              {problem}
            </p>
          )}
        </div>
        {aside && (
          // Side by side, the player gives the height and the list of tracks fills it.
          <div className="relative min-w-0">
            {choosing ? <TrackPicker playlist={playlist} on={status.item} send={send} /> : <UpNext next={status.next} />}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-white/10 px-5 sm:px-8 py-3">
        <StreamHealth health={status.health} />
        <PlannedStart start planned={status.planned} playlists={playlists} send={send} />
      </div>
    </div>
  );
};

export default OnAir;
