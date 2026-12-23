import React, { useState } from 'react';
import { HiArrowDownTray, HiChevronRight, HiXMark } from 'react-icons/hi2';
import type { PartyRoom } from '../hooks/useParty';
import { isLink, MESSAGE_MAX, REQUEST_MAX, type PartyCommand, type RequestState, type SongRequest } from '../lib/party';
import type { Playlist } from '../lib/playlists';
import Toggle from './Toggle';
import { button, FIELD, ICON_BUTTON } from './ui';

const STATE: Record<RequestState, string> = {
  waiting: '',
  downloading: 'Downloading...',
  added: 'Added',
  declined: 'Declined',
  failed: 'The download failed. Try another title or link.',
};

const RequestRow: React.FC<{
  request: SongRequest;
  playlistId: string;
  send: (command: PartyCommand) => Promise<boolean>;
  keepSource?: boolean;
}> = ({ request, playlistId, send, keepSource }) => {
  const [text, setText] = useState(request.text);
  const open = request.state === 'waiting' || request.state === 'failed';
  return (
    <li className="space-y-2 py-3">
      <p className="text-sm text-slate-400 break-words">
        <span className="text-slate-200">{request.from}</span> asked for {open ? '' : `"${request.text}" `}
        {STATE[request.state] && (
          <span className={request.state === 'failed' ? 'text-red-400' : 'text-slate-500'}>· {STATE[request.state]}</span>
        )}
      </p>
      {open && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send({ action: 'approve', id: request.id, text, playlistId, keepSource });
          }}
        >
          <input
            aria-label={`Song ${request.from} asked for`}
            value={text}
            maxLength={REQUEST_MAX}
            onChange={(e) => setText(e.target.value)}
            className={`${FIELD} min-w-0 basis-full px-3 py-2 text-sm sm:basis-0 sm:grow`}
          />
          <button type="submit" disabled={!playlistId || text.trim().length < 2} className={button('primary')}>
            <HiArrowDownTray className="w-3.5 h-3.5" /> {isLink(text.trim()) ? 'Download link' : 'Download first match'}
          </button>
          <button type="button" onClick={() => send({ action: 'decline', id: request.id })} className={button('quiet')}>
            Decline
          </button>
        </form>
      )}
    </li>
  );
};

interface Props {
  playlists: Playlist[];
  /** The playlist on air, where requests go unless another one is chosen. */
  livePlaylistId?: string;
  /** The chat, requests and people, kept by the Party view so they load with the rest of it. */
  room: PartyRoom;
  /** "Keep history": whether an approved request's file may keep its link. */
  keepSource?: boolean;
}

/** The host's side of the listener page: who is there, the chat, and song requests to approve. */
const SECTION = 'border-t border-white/10 px-5 sm:px-8 py-5 space-y-3';
const HEADING = 'text-sm font-semibold text-slate-200';
const SUMMARY =
  'flex items-center gap-3 px-5 sm:px-8 py-4 text-sm cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400';

const ListenerRoom: React.FC<Props> = ({ playlists, livePlaylistId, room, keepSource }) => {
  const { status, error, send } = room;
  const [line, setLine] = useState('');
  const [chosen, setChosen] = useState('');
  if (!status) return null;
  const { settings, people, guests } = status;
  const wanted = chosen || livePlaylistId;
  const playlistId = playlists.some((p) => p.id === wanted) ? wanted! : (playlists[0]?.id ?? '');
  const here = [...people, ...(guests ? [`${guests} ${guests === 1 ? 'guest' : 'guests'}`] : [])];
  const open = status.requests.filter((r) => r.state !== 'added' && r.state !== 'declined');
  const answered = status.requests.filter((r) => r.state === 'added' || r.state === 'declined').slice(-5);
  const set = (change: Partial<typeof settings>) => send({ action: 'settings', settings: { ...settings, ...change } });
  const on = [settings.chat && 'Chat', settings.requests && 'Requests', settings.upNext && 'Up next', settings.ratings && 'Likes'].filter(
    Boolean,
  );
  // Likes are lines in the chat, and still arrive when the chat is off.
  const lines = settings.chat ? status.messages : status.messages.filter((m) => m.kind === 'rating');

  return (
    <section aria-label="Listeners" className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 text-left">
      <div className="px-5 sm:px-8 pt-6 pb-5">
        <h3 className="text-lg font-semibold text-slate-100">Listeners</h3>
        <p dir="auto" className="mt-1 text-sm text-slate-400 break-words">
          {here.length ? `On the page now: ${here.join(', ')}` : 'Nobody has the listen page open.'}
        </p>
      </div>
      <details className="group/page border-t border-white/10">
        <summary className={SUMMARY}>
          <span className="shrink-0 font-medium text-slate-200">Listener page</span>
          <span className="ml-auto min-w-0 truncate text-slate-400">{on.length ? on.join(' · ') : 'Player only'}</span>
          <HiChevronRight
            aria-hidden="true"
            className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/page:rotate-90"
          />
        </summary>
        <div className="px-5 sm:px-8 pb-3 divide-y divide-white/10">
          <Toggle label="Chat" description="Listeners write one-line messages" checked={settings.chat} onChange={(chat) => set({ chat })} />
          <Toggle
            label="Take song requests"
            description="Nothing is downloaded until you approve it"
            checked={settings.requests}
            onChange={(requests) => set({ requests })}
          />
          <Toggle
            label="Show what plays next"
            description="The next three songs on the page"
            checked={settings.upNext}
            onChange={(upNext) => set({ upNext })}
          />
          <Toggle
            label="Likes and dislikes"
            description="Listeners rate tracks; you see who chose what"
            checked={settings.ratings}
            onChange={(ratings) => set({ ratings })}
          />
        </div>
      </details>

      {(settings.requests || open.length > 0) && (
        <div className={SECTION}>
          <h4 className={HEADING}>
            Requests <span className="font-normal text-slate-400">{open.length}</span>
          </h4>
          {open.length === 0 && <p className="text-sm text-slate-500">No requests yet. Nothing is downloaded until you approve it here.</p>}
          {open.length > 0 && playlists.length === 0 && (
            <p className="text-sm text-slate-400">Create a playlist first; requests are added to it.</p>
          )}
          {open.length > 0 && playlists.length > 0 && (
            <label className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
              Add to
              <select value={playlistId} onChange={(e) => setChosen(e.target.value)} className={`${FIELD} min-w-0 px-3 py-2 text-sm`}>
                {playlists.map((p) => (
                  <option key={p.id} value={p.id} className="bg-slate-900">
                    {p.name}
                    {p.id === livePlaylistId ? ' (on air, plays next)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {open.length + answered.length > 0 && (
            <ul aria-label="Song requests" className="divide-y divide-white/10">
              {[...open, ...answered.reverse()].map((r) => (
                <RequestRow key={r.id} request={r} playlistId={playlistId} send={send} keepSource={keepSource} />
              ))}
            </ul>
          )}
        </div>
      )}

      {(settings.chat || lines.length > 0) && (
        <div className={SECTION}>
          <h4 className={HEADING}>{settings.chat ? 'Chat' : 'Likes'}</h4>
          {lines.length > 0 && (
            <ul aria-label="Chat messages" className="max-h-72 overflow-auto panel-scroll divide-y divide-white/5">
              {lines.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-2 text-sm text-slate-300">
                  <span
                    dir="auto"
                    title={m.detail}
                    className={`min-w-0 break-words py-2 ${m.kind === 'rating' ? 'italic text-slate-400' : ''}`}
                  >
                    {m.from && <b className={m.kind === 'host' ? 'text-amber-300' : 'text-slate-100'}>{m.from} </b>}
                    {m.text}
                    {m.detail && <span className="sr-only"> ({m.detail})</span>}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove message: ${m.text}`}
                    title="Remove for everyone"
                    onClick={() => send({ action: 'delete', id: m.id })}
                    className={ICON_BUTTON}
                  >
                    <HiXMark className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {settings.chat && (
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (line.trim() && (await send({ action: 'say', text: line }))) setLine('');
              }}
            >
              <input
                aria-label="Message to listeners"
                placeholder="Say something as Host"
                value={line}
                maxLength={MESSAGE_MAX}
                onChange={(e) => setLine(e.target.value)}
                className={`${FIELD} min-w-0 grow px-4 py-2 text-sm`}
              />
              <button type="submit" disabled={!line.trim()} className={button('secondary', 'md')}>
                Send
              </button>
            </form>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="px-5 sm:px-8 pb-5 text-sm text-red-400">
          {error}
        </p>
      )}
    </section>
  );
};

export default ListenerRoom;
