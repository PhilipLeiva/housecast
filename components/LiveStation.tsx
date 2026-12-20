import React from 'react';
import { HiArrowTopRightOnSquare, HiForward, HiScale, HiSignal, HiStop } from 'react-icons/hi2';
import type { Station } from '../hooks/useStation';
import type { Playlist } from '../lib/playlists';
import CopyButton from './CopyButton';
import PlannedStart from './PlannedStart';
import StreamHealth from './StreamHealth';
import { button, FIELD } from './ui';

/** Shown where a show is started or planned. The reasons are in docs/POSITIONING.md. */
const LicenceNotice: React.FC = () => (
  <div
    role="note"
    aria-label="Music licences"
    className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-slate-300"
  >
    <HiScale aria-hidden="true" className="mt-0.5 w-4 h-4 shrink-0 text-amber-400" />
    <p>
      <strong className="font-semibold text-slate-100">You are the broadcaster, so music licences are up to you.</strong> Playing music to
      other people can need a licence, even through a private link, and Housecast does not include one. Only broadcast what you have the
      right to share, send the link only to people you invite, and do not post or list it publicly.
    </p>
  </div>
);

/** The live stream: what is on, and the link to give listeners. */
const LiveStation: React.FC<{ station: Station; playlists: Playlist[] }> = ({ station, playlists }) => {
  const { status, error, send } = station;
  if (!status) return null;
  const origin = status.publicUrl ?? `${window.location.protocol}//${window.location.hostname}:${status.port}`;
  const link = `${origin}${status.pagePath}`;
  const direct = `${origin}${status.path}`;
  const problem = error || (status.health?.state === 'down' ? '' : status.error); // the health line says it already

  return (
    <section aria-label="Live stream" className="mt-4 space-y-2 rounded-xl bg-white/[0.03] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <HiSignal aria-hidden="true" className={`w-4 h-4 ${status.live ? 'text-red-400 animate-pulse' : 'text-slate-500'}`} />
          {status.live ? (status.name.toLowerCase() === 'radio' ? 'Live Radio' : `Live Radio: ${status.name}`) : 'Live stream is off'}
        </h4>
        {status.live && (
          <div className="flex gap-2">
            <button type="button" onClick={() => send({ action: 'skip' })} className={button('secondary')}>
              <HiForward className="w-3.5 h-3.5" /> Skip
            </button>
            <button type="button" onClick={() => send({ action: 'stop' })} className={button('danger')}>
              <HiStop className="w-3.5 h-3.5" /> Stop stream
            </button>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400">
        {status.live
          ? `${status.title || 'Starting'} · ${status.index + 1} of ${status.count} · ${status.listeners} listening`
          : 'Press the broadcast button on a playlist to go live. It repeats until you stop it.'}
      </p>
      <LicenceNotice />
      {status.live && <StreamHealth health={status.health} />}
      {status.live && status.next.length > 0 && (
        <p className="text-xs text-slate-500 break-words">Next: {status.next.map((s) => s.title).join(' · ')}</p>
      )}
      <PlannedStart planned={status.planned} playlists={playlists} send={send} />
      <div className="flex flex-wrap gap-2">
        <input
          readOnly
          aria-label="Listen link"
          value={link}
          onFocus={(e) => e.target.select()}
          className={`${FIELD} min-w-0 basis-full px-3 py-1.5 text-xs font-mono sm:basis-0 sm:grow`}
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
      </div>
      <p className="text-xs text-slate-500">
        Anyone with the link can listen, right in their browser.
        {!status.publicUrl && ' This link works on this computer only until a public address is set (STREAM_PUBLIC_URL).'}
      </p>
      {problem && (
        <p role="alert" className="text-xs text-red-400">
          {problem}
        </p>
      )}
    </section>
  );
};

export default LiveStation;
