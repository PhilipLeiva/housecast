import React, { useEffect, useRef, useState } from 'react';
import { HiArrowTopRightOnSquare, HiForward, HiQueueList, HiScale, HiSignal, HiStop } from 'react-icons/hi2';
import type { Station } from '../hooks/useStation';
import { CROSSFADES } from '../lib/party';
import type { Playlist } from '../lib/playlists';
import CopyButton from './CopyButton';
import PlannedStart from './PlannedStart';
import Segmented from './Segmented';
import StreamHealth from './StreamHealth';
import { button, FIELD } from './ui';

/** Shown where a show is started or planned. The reasons are in docs/POSITIONING.md. */
const LicenceNotice: React.FC = () => (
  <div
    role="note"
    aria-label="Music licences"
    className="flex items-start gap-3 border-t border-white/10 px-5 sm:px-8 py-4 text-xs text-slate-400"
  >
    <HiScale aria-hidden="true" className="mt-0.5 w-4 h-4 shrink-0 text-amber-400" />
    <p>
      <strong className="font-semibold text-slate-200">You are the broadcaster, so music licences are up to you.</strong> Playing music to
      other people can need a licence, even through a private link, and Housecast does not include one. Only broadcast what you have the
      right to share, send the link only to people you invite, and do not post or list it publicly.
    </p>
  </div>
);

/** Pick a playlist and go live; the commonest start, so it is the main button when nothing is on. */
const GoLive: React.FC<{ playlists: Playlist[]; send: Station['send'] }> = ({ playlists, send }) => {
  const playable = playlists.filter((p) => p.items.length > 0);
  const [chosen, setChosen] = useState('');
  const playlistId = playable.some((p) => p.id === chosen) ? chosen : (playable[0]?.id ?? '');
  if (!playable.length) return <p className="mt-6 text-sm text-slate-400">Make a playlist below and add songs to it, then go live here.</p>;
  return (
    <form
      className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        void send({ action: 'start', playlistId });
      }}
    >
      <select
        aria-label="Playlist to play"
        value={playlistId}
        onChange={(e) => setChosen(e.target.value)}
        className={`${FIELD} min-w-0 flex-1 px-4 py-3 text-base`}
      >
        {playable.map((p) => (
          <option key={p.id} value={p.id} className="bg-slate-900">
            {p.name}
          </option>
        ))}
      </select>
      <button type="submit" className={button('primary', 'lg')}>
        <HiSignal aria-hidden="true" className="w-5 h-5" /> Go live
      </button>
    </form>
  );
};

const FADES = CROSSFADES.map((s) => ({ value: String(s), label: s ? `${s} s` : 'Off', name: s ? `${s} s of crossfade` : 'Off' }));

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

/** The tracks of the playlist on air: pressing one plays it now. Only the host has this; listeners do not choose the music. */
const TrackPicker: React.FC<{ playlist: Playlist; on: string; send: Station['send'] }> = ({ playlist, on, send }) => {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Bring the one on into view, without moving the page.
    const row = list.current?.querySelector<HTMLElement>('[aria-current]');
    if (list.current && row) list.current.scrollTop = row.offsetTop - list.current.clientHeight / 2;
  }, []);
  return (
    <div className="panel-swap mx-auto mt-4 max-w-md text-left">
      <ol ref={list} aria-label="Tracks to play now" className="relative max-h-72 overflow-y-auto rounded-xl bg-white/[0.03] p-1">
        {playlist.items.map((item) => (
          <li key={item}>
            <button
              type="button"
              title={item}
              aria-current={item === on || undefined}
              onClick={() => void send({ action: 'jump', item })}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 cursor-pointer hover:bg-white/10 hover:text-white aria-[current]:bg-white/10 aria-[current]:font-semibold aria-[current]:text-emerald-300"
            >
              <span dir="auto" className="min-w-0 flex-1 truncate">
                {fileName(item)}
              </span>
              {item === on && <span className="shrink-0 text-xs">On now</span>}
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-center text-xs text-slate-500">Press a track to play it now. Approved requests still play next.</p>
    </div>
  );
};

/** The live stream: what is on, how to start it, and the link to give listeners. */
const LiveStation: React.FC<{ station: Station; playlists: Playlist[] }> = ({ station, playlists }) => {
  const { status, error, send } = station;
  const [picking, setPicking] = useState(false);
  if (!status) return null;
  const onAir = status.live ? playlists.find((p) => p.id === status.playlistId && p.items.length > 0) : undefined;
  const origin = status.publicUrl ?? `${window.location.protocol}//${window.location.hostname}:${status.port}`;
  const link = `${origin}${status.pagePath}`;
  const direct = `${origin}${status.path}`;
  const problem = error || (status.health?.state === 'down' ? '' : status.error); // the health line says it already
  const show = status.name && status.name.toLowerCase() !== 'radio' ? status.name : '';

  return (
    <section aria-label="Live stream" className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
      <div className="px-5 sm:px-8 py-8 sm:py-10 text-center">
        {status.live ? (
          <>
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-red-400">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              On air
            </p>
            <h3 dir="auto" className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-white break-words">
              {status.title || 'Starting...'}
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              {[show, `${status.index + 1} of ${status.count}`, `${status.listeners} listening`].filter(Boolean).join(' · ')}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => send({ action: 'skip' })} className={button('secondary', 'md')}>
                <HiForward className="w-4 h-4" /> Skip
              </button>
              {onAir && (
                <button type="button" aria-expanded={picking} onClick={() => setPicking(!picking)} className={button('secondary', 'md')}>
                  <HiQueueList aria-hidden="true" className="w-4 h-4" /> Choose track
                </button>
              )}
              <button type="button" onClick={() => send({ action: 'stop' })} className={button('quietDanger', 'md')}>
                <HiStop className="w-4 h-4" /> Stop stream
              </button>
            </div>
            {picking && onAir && <TrackPicker playlist={onAir} on={status.item} send={send} />}
            <div className="mx-auto mt-6 flex max-w-md flex-col items-center text-center">
              <StreamHealth health={status.health} />
            </div>
            {status.next.length > 0 && (
              <p dir="auto" className="mx-auto mt-3 max-w-md text-xs text-slate-500 break-words">
                Up next: {status.next.map((s) => s.title).join(' · ')}
              </p>
            )}
          </>
        ) : (
          <>
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              <HiSignal aria-hidden="true" className="w-4 h-4" />
              Off air
            </p>
            <h3 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-white">Start a show</h3>
            <p className="mt-2 text-sm text-slate-400">Everyone with the link hears the playlist, on repeat until you stop it.</p>
            <GoLive playlists={playlists} send={send} />
          </>
        )}
        <div className="mt-4">
          <PlannedStart planned={status.planned} playlists={playlists} send={send} />
        </div>
        {problem && (
          <p role="alert" className="mx-auto mt-4 max-w-md text-sm text-red-400">
            {problem}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-white/10 px-5 sm:px-8 py-4 sm:flex-row sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-200">Crossfade</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {status.crossfade ? 'Each track blends into the next. Skip fades quickly.' : 'Tracks play one after the other, as they are.'}
          </p>
        </div>
        <div className="sm:w-64 sm:shrink-0">
          <Segmented
            label="Crossfade"
            options={FADES}
            value={String(status.crossfade)}
            onChange={(seconds) => void send({ action: 'crossfade', seconds: Number(seconds) })}
          />
        </div>
      </div>

      <div className="border-t border-white/10 px-5 sm:px-8 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            readOnly
            aria-label="Listen link"
            value={link}
            onFocus={(e) => e.target.select()}
            className="min-w-0 basis-full truncate bg-transparent py-1.5 font-mono text-xs text-slate-300 focus:outline-none sm:basis-0 sm:grow"
          />
          <CopyButton key={link} text={link} label="Copy link" done="Listen link copied" />
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            title="Open the listener page in a new tab"
            className={button('secondary')}
          >
            <HiArrowTopRightOnSquare aria-hidden="true" className="w-3.5 h-3.5" /> Open player
          </a>
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-1 text-xs text-slate-500">
          <span>
            Anyone with the link can listen, right in their browser.
            {!status.publicUrl && ' It works on this computer only until a public address is set (STREAM_PUBLIC_URL).'}
          </span>
          <CopyButton
            key={direct}
            text={direct}
            label="Copy audio link"
            done="Audio link copied"
            tone="quiet"
            title="The audio alone, for VLC or another player"
          />
          <button
            type="button"
            title="Make a new link and cut off the old one"
            onClick={() => void send({ action: 'newLink' })}
            className={button('quiet')}
          >
            New link
          </button>
        </p>
      </div>
      <LicenceNotice />
    </section>
  );
};

export default LiveStation;
