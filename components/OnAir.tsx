import React, { useEffect, useRef, useState } from 'react';
import { HiForward, HiQueueList, HiStop } from 'react-icons/hi2';
import type { Station } from '../hooks/useStation';
import { clock } from '../lib/clock';
import type { Playlist } from '../lib/playlists';
import { artworkUrl, type StreamStatus } from '../lib/runner';
import PlannedStart from './PlannedStart';
import StreamHealth from './StreamHealth';
import Thumb from './Thumb';
import { button } from './ui';

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

const LIST_TITLE = 'text-xs font-semibold uppercase tracking-[0.15em] text-slate-400';

/** How far the track is, counted on between two answers of the server. */
const Progress: React.FC<{ status: StreamStatus }> = ({ status }) => {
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
    <div className="mt-4">
      <div
        role="progressbar"
        aria-label="Time in the track"
        aria-valuemin={0}
        aria-valuemax={Math.round(length) || undefined}
        aria-valuenow={Math.round(time)}
        aria-valuetext={length ? `${clock(time)} of ${clock(length)}` : clock(time)}
        className="h-1 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full rounded-full bg-emerald-400" style={{ width: `${length ? (time / length) * 100 : 0}%` }} />
      </div>
      <p aria-hidden="true" className="mt-1.5 flex justify-between text-xs text-slate-400 tabular-nums">
        {/* The music is sent some seconds ahead, so the track before is still heard for a moment. */}
        <span>{heard < 0 ? `Listeners hear it in ${Math.ceil(-heard)} s` : clock(time)}</span>
        <span>{length > 0 && clock(length)}</span>
      </p>
    </div>
  );
};

/** The tracks of the playlist on air: pressing one plays it now. Only the host has this; listeners do not choose the music. */
const TrackPicker: React.FC<{ playlist: Playlist; on: string; send: Station['send'] }> = ({ playlist, on, send }) => {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Bring the one on into view, without moving the page.
    const row = list.current?.querySelector<HTMLElement>('[aria-current]');
    if (list.current && row) list.current.scrollTop = row.offsetTop - list.current.clientHeight / 2;
  }, []);
  return (
    <div className="panel-swap">
      <h4 className={LIST_TITLE}>Choose a track</h4>
      <ol ref={list} aria-label="Tracks to play now" className="relative -mx-3 mt-2 max-h-60 overflow-y-auto">
        {playlist.items.map((item) => (
          <li key={item}>
            <button
              type="button"
              title={item}
              aria-current={item === on || undefined}
              onClick={() => void send({ action: 'jump', item })}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 cursor-pointer hover:bg-white/10 hover:text-white aria-[current]:bg-white/10 aria-[current]:font-semibold aria-[current]:text-emerald-300"
            >
              <span dir="auto" className="min-w-0 flex-1 truncate text-left">
                {fileName(item)}
              </span>
              {item === on && <span className="shrink-0 text-xs">On now</span>}
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs text-slate-500">Press a track to play it now. Approved requests still play next.</p>
    </div>
  );
};

const UpNext: React.FC<{ next: StreamStatus['next'] }> = ({ next }) => (
  <>
    <h4 className={LIST_TITLE}>Up next</h4>
    <ol aria-label="Up next" className="mt-2">
      {next.map((song, i) => (
        <li key={`${i} ${song.item}`} className="flex h-13 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-800">
            <Thumb src={song.item && artworkUrl(song.item)} />
          </span>
          <span className="min-w-0 flex-1" title={[song.title, song.artist].filter(Boolean).join(' · ')}>
            <span dir="auto" className="block truncate text-left text-sm text-slate-200">
              {song.title}
            </span>
            {song.artist && (
              <span dir="auto" className="block truncate text-left text-xs text-slate-400">
                {song.artist}
              </span>
            )}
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
          <span className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-[0.15em] text-red-400">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
            On air
          </span>
          <span className="tabular-nums">{status.listeners} listening</span>
        </p>
        <button type="button" onClick={() => send({ action: 'stop' })} className={`${button('quietDanger', 'md')} shrink-0`}>
          <HiStop aria-hidden="true" className="w-4 h-4" /> Stop stream
        </button>
      </div>

      <div className={`grid gap-6 px-5 sm:px-8 py-6 sm:py-8 ${aside ? 'lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-10' : ''}`}>
        <div className="min-w-0">
          <div className="flex items-center gap-4 sm:gap-6">
            <span className="grid h-20 w-20 min-[360px]:h-24 min-[360px]:w-24 shrink-0 place-items-center overflow-hidden rounded-2xl bg-slate-800 sm:h-40 sm:w-40">
              <Thumb src={status.item && artworkUrl(status.item)} iconSize="w-8 h-8 sm:w-12 sm:h-12" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex text-xs text-slate-400">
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
                className="mt-1 pb-1 line-clamp-3 text-left text-lg min-[360px]:text-xl sm:line-clamp-2 sm:text-3xl font-semibold tracking-tight text-white wrap-anywhere"
              >
                {status.title || 'Starting...'}
              </h3>
              {status.artist && (
                <p dir="auto" title={status.artist} className="truncate text-left text-sm sm:text-base text-slate-300">
                  {status.artist}
                </p>
              )}
            </div>
          </div>
          <Progress status={status} />
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => send({ action: 'skip' })} className={`${button('secondary', 'md')} flex-1 sm:flex-none`}>
              <HiForward aria-hidden="true" className="w-4 h-4" /> Skip
            </button>
            {playlist && (
              <button
                type="button"
                aria-expanded={picking}
                onClick={() => setPicking(!picking)}
                className={`${button('secondary', 'md')} flex-1 whitespace-nowrap aria-expanded:bg-white/25 sm:flex-none`}
              >
                <HiQueueList aria-hidden="true" className="w-4 h-4" /> Choose track
              </button>
            )}
          </div>
          {problem && (
            <p role="alert" className="mt-4 text-sm text-red-400 wrap-anywhere">
              {problem}
            </p>
          )}
        </div>
        {aside && (
          <div className="min-w-0">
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
