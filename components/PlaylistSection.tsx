import React, { useRef, useState } from 'react';
import {
  HiArrowDownTray,
  HiBars2,
  HiChevronDown,
  HiChevronUp,
  HiPencil,
  HiPhoto,
  HiPlay,
  HiPlus,
  HiSignal,
  HiTrash,
  HiXMark,
} from 'react-icons/hi2';
import { IS_DEMO } from '../constants';
import { useDragReorder } from '../hooks/useDragReorder';
import { trackFromFile, type Player } from '../hooks/usePlayer';
import type { PlaylistStore } from '../hooks/usePlaylists';
import { useTrackSearch } from '../hooks/useTrackSearch';
import { useTrackTags } from '../hooks/useTrackTags';
import { loadCovers, saveCovers } from '../lib/coversPref';
import {
  addManyToPlaylist,
  createPlaylist,
  deletePlaylist,
  freeName,
  matchEntries,
  movePlaylistItem,
  movePlaylistItemTo,
  parseM3u8,
  removeFromPlaylist,
  renamePlaylist,
  toM3u8,
  trackName,
  type Change,
  type Playlist,
} from '../lib/playlists';
import type { Track } from '../lib/queue';
import { artworkUrl } from '../lib/runner';
import { searchNote } from '../lib/search';
import AddTracks from './AddTracks';
import PlaylistNameForm from './PlaylistNameForm';
import SearchField from './SearchField';
import { newId } from './PlaylistPicker';
import Thumb from './Thumb';
import { button, ICON_BUTTON } from './ui';

const DIMMED = 'disabled:opacity-30 disabled:cursor-default';
const MOVE_BUTTON = `shrink-0 grid place-items-center w-7 h-8 rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer ${DIMMED}`;

interface Props {
  files: { path: string }[];
  /** There are more files than the server lists, so one that is not in `files` may still exist. */
  partial?: boolean;
  player: Player;
  store: PlaylistStore;
  /** Set when `files` are the ones opened on this computer: names are kept, and play once their file is open. */
  local?: (path: string) => Track | undefined;
  /** Set when the container can broadcast. */
  onGoLive?: (playlistId: string) => void;
  /** The playlist being broadcast, if one is. */
  livePlaylistId?: string;
}

const download = (playlist: Playlist) => {
  const url = URL.createObjectURL(new Blob([toM3u8(playlist)], { type: 'audio/x-mpegurl' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${playlist.name.replace(/[\\/:*?"<>|]/g, '_')}.m3u8`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

interface FileProps {
  path: string;
  /** Show the cover, with the title and artist from the file's tags. */
  covers: boolean;
  /** This is the file in the player. */
  current: boolean;
  missing: boolean;
  /** The file is one opened on this computer, or would be. */
  local: boolean;
  onPlay: () => void;
}

/** What a row of an open playlist says about its file; pressing it plays from there. */
const FileButton: React.FC<FileProps> = ({ path, covers, current, missing, local, onPlay }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const stored = covers && !local && !missing;
  const tags = useTrackTags(stored ? path : undefined, ref);
  const note = missing ? (local ? ' (open the file to play it)' : ' (file not found)') : '';
  const name = (covers && tags?.title) || trackName(path);
  const colour = current ? 'font-semibold text-emerald-300' : 'group-hover:text-white';

  return (
    <button
      ref={ref}
      type="button"
      disabled={missing}
      onClick={onPlay}
      title={path}
      aria-current={current || undefined}
      className={`flex min-w-0 flex-1 items-center gap-3 text-left text-sm text-slate-300 cursor-pointer disabled:text-slate-600 disabled:cursor-default ${covers ? 'h-13' : 'py-1.5'}`}
    >
      {covers && (
        <span className="relative grid place-items-center w-10 h-10 shrink-0 overflow-hidden rounded-lg bg-slate-800">
          <Thumb src={stored ? artworkUrl(path) : undefined} />
          {current && (
            <span aria-hidden="true" className="eq eq-paused absolute inset-0">
              <i />
              <i />
              <i />
            </span>
          )}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span dir="auto" className={`block truncate ${missing ? '' : colour}`}>
          {name}
          {note}
        </span>
        {/* There from the start while the tags are read, so the title does not move when the artist arrives. */}
        {stored && (!tags || tags.artist) && (
          <span dir="auto" className="block truncate text-xs text-slate-500">
            {tags?.artist ?? '\u00a0'}
          </span>
        )}
      </span>
    </button>
  );
};

interface RowProps extends Props {
  playlist: Playlist;
  covers: boolean;
  onCovers: (on: boolean) => void;
}

const Row: React.FC<RowProps> = ({
  playlist,
  files,
  partial = false,
  player,
  store,
  local,
  onGoLive,
  livePlaylistId,
  covers,
  onCovers,
}) => {
  const onAir = playlist.id === livePlaylistId;
  const [mode, setMode] = useState<'closed' | 'open' | 'rename' | 'delete'>('closed');
  const [error, setError] = useState<string | null>(null);
  const known = new Set(files.map((f) => f.path));
  const missing = (path: string) => Boolean(local || !partial) && !known.has(path);
  const playable = playlist.items.filter((i) => !missing(i));
  const { name } = playlist;
  /** The order just dropped, shown while it is being saved, so the row does not jump back. */
  const [dropped, setDropped] = useState<string[] | null>(null);
  const items = dropped ?? playlist.items;
  const listRef = useRef<HTMLOListElement>(null);
  const [adding, setAdding] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const closeAdding = () => {
    setAdding(false);
    addRef.current?.focus();
  };

  const [query, setQuery] = useState('');
  const search = useTrackSearch(mode === 'open' ? query : '', local ? [] : playable);
  /** A search narrows what is listed and played, and stops reordering: places in a part of a list mislead. */
  const filtered = search.active;
  const listed = items.map((path, i) => ({ path, i })).filter(({ path }) => !filtered || search.matches(path, trackName(path)));
  const playing = filtered ? playable.filter((path) => search.matches(path, trackName(path))) : playable;

  const track = (path: string) => local?.(path) ?? trackFromFile(path);
  const play = (path?: string) => player.play(playing.map(track), path ? playing.indexOf(path) : 0);
  const change = async (next: Change) => setError(await store.apply(next));
  const toggle = (next: typeof mode) => setMode(mode === next ? 'closed' : next);
  const { drag, offset, handleProps } = useDragReorder({
    listRef,
    count: items.length,
    gap: 0,
    page: true,
    onMove: async (from, to) => {
      const next = movePlaylistItemTo(playlist.id, items[from], to);
      const shown = next([{ ...playlist, items }]);
      if (typeof shown !== 'string') setDropped(shown[0].items);
      await change(next);
      setDropped(null);
    },
  });

  return (
    <li className="rounded-xl bg-white/[0.03] p-1.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={filtered ? `Play the files found in ${name}` : `Play playlist ${name}`}
          title={filtered ? 'Play the files found' : 'Play'}
          disabled={!playing.length}
          onClick={() => play()}
          className={`${ICON_BUTTON} ${DIMMED}`}
        >
          <HiPlay className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-expanded={mode === 'open'}
          onClick={() => toggle('open')}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm text-slate-200">{name}</span>
            <span className="flex flex-wrap gap-x-2 text-xs text-slate-500">
              <span>
                {items.length} {items.length === 1 ? 'file' : 'files'}
              </span>
              {onAir && <span className="text-red-400">On air</span>}
            </span>
          </span>
          <HiChevronDown
            aria-hidden="true"
            className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${mode === 'open' ? 'rotate-180' : ''}`}
          />
        </button>
        {onGoLive && (
          <button
            type="button"
            aria-label={`Go live with ${name}`}
            title="Go live: stream this playlist"
            disabled={!playable.length}
            onClick={() => onGoLive(playlist.id)}
            className={`${ICON_BUTTON} ${DIMMED}`}
          >
            <HiSignal className="w-4 h-4" />
          </button>
        )}
        {!IS_DEMO && (
          <button
            type="button"
            aria-label={`Export ${name}`}
            title="Export as M3U8"
            disabled={!items.length}
            onClick={() => download(playlist)}
            className={`${ICON_BUTTON} ${DIMMED}`}
          >
            <HiArrowDownTray className="w-4 h-4" />
          </button>
        )}
        <button type="button" aria-label={`Rename ${name}`} title="Rename" onClick={() => toggle('rename')} className={ICON_BUTTON}>
          <HiPencil className="w-4 h-4" />
        </button>
        <button type="button" aria-label={`Delete ${name}`} title="Delete" onClick={() => toggle('delete')} className={ICON_BUTTON}>
          <HiTrash className="w-4 h-4" />
        </button>
      </div>
      {mode === 'rename' && (
        <div className="panel-swap px-1 pt-2 pb-1">
          <PlaylistNameForm
            label={`New name for ${name}`}
            submit="Save"
            initial={name}
            autoFocus
            onSubmit={async (next) => {
              const problem = await store.apply(renamePlaylist(playlist.id, next));
              if (!problem) setMode('closed');
              return problem;
            }}
          />
        </div>
      )}
      {mode === 'delete' && (
        <div className="panel-swap flex flex-wrap items-center gap-2 px-1 pt-2 pb-1 text-xs text-slate-300">
          <span>Delete this playlist? The files stay{onAir && ', and the show goes on until you stop it'}.</span>
          <button type="button" onClick={() => change(deletePlaylist(playlist.id))} className={button('danger')}>
            Delete
          </button>
          <button type="button" onClick={() => setMode('closed')} className={button('quiet')}>
            Keep
          </button>
        </div>
      )}
      {mode === 'open' && onAir && (
        <p className="panel-swap px-2 pt-2 pb-1 text-xs text-slate-400">
          The show follows changes you make here. The song playing now always finishes, and approved requests still play next.
        </p>
      )}
      {mode === 'open' && (
        <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
          <button
            ref={addRef}
            type="button"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
            className={`${button('quiet')} flex items-center gap-1.5`}
          >
            <HiPlus aria-hidden="true" className="w-4 h-4" />
            Add tracks
          </button>
          {items.length > 0 && !local && (
            <button
              type="button"
              aria-pressed={covers}
              onClick={() => onCovers(!covers)}
              className={`${button('quiet')} flex items-center gap-1.5`}
            >
              <HiPhoto aria-hidden="true" className="w-4 h-4" />
              {covers ? 'Hide covers' : 'Show covers'}
            </button>
          )}
        </div>
      )}
      {mode === 'open' && adding && (
        <AddTracks
          playlist={playlist}
          files={files}
          cutOff={!local && partial}
          tagged={!local}
          onAdd={(paths) => store.apply(addManyToPlaylist(playlist.id, paths))}
          onClose={closeAdding}
        />
      )}
      {mode === 'open' && items.length > 1 && (
        <div className="py-1">
          <SearchField
            label={`Search ${name}`}
            value={query}
            onChange={setQuery}
            note={
              filtered
                ? `${searchNote(listed.length, items.length, 'file', search.reading)}${listed.length ? ' Play plays these; clear the search to reorder.' : ''}`
                : ''
            }
          />
        </div>
      )}
      {mode === 'open' && (
        <ol ref={listRef} aria-label={`Files in ${name}`} className="panel-swap pt-1">
          {items.length === 0 && (
            <li className="px-2 py-1 text-xs text-slate-500">Empty. Use Add tracks, or the playlist button next to a file.</li>
          )}
          {listed.map(({ path, i }) => (
            <li
              key={path}
              style={offset(i) ? { transform: `translateY(${offset(i)}px)` } : undefined}
              className={`group flex items-center gap-1 rounded-lg ${
                drag?.from === i ? 'relative z-10 bg-slate-700 shadow-xl shadow-black/50' : drag ? 'transition-transform duration-200' : ''
              }`}
            >
              {!filtered && (
                <span
                  aria-hidden="true"
                  title="Drag to reorder"
                  {...handleProps(i)}
                  className={`self-stretch grid place-items-center w-7 shrink-0 touch-none select-none text-slate-600 group-hover:text-slate-400 ${drag ? 'cursor-grabbing' : 'cursor-grab'}`}
                >
                  <HiBars2 className="w-4 h-4" />
                </span>
              )}
              <FileButton
                path={path}
                // While searching, the titles and artists searched are shown, so that each match makes sense.
                covers={(covers || filtered) && !local}
                current={player.current?.id === path}
                missing={missing(path)}
                local={Boolean(local)}
                onPlay={() => play(path)}
              />
              {(filtered ? [] : ([-1, 1] as const)).map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-label={`Move ${trackName(path)} ${step < 0 ? 'up' : 'down'} in ${name}`}
                  title={step < 0 ? 'Move up' : 'Move down'}
                  disabled={step < 0 ? i === 0 : i === items.length - 1}
                  onClick={() => change(movePlaylistItem(playlist.id, path, step))}
                  // A phone has no room for these beside a cover: the handle drags there, and they stay for keyboards and screen readers.
                  className={`${MOVE_BUTTON} ${covers && !local ? 'max-sm:sr-only max-sm:focus-visible:not-sr-only' : ''}`}
                >
                  {step < 0 ? <HiChevronUp className="w-4 h-4" /> : <HiChevronDown className="w-4 h-4" />}
                </button>
              ))}
              <button
                type="button"
                aria-label={`Remove ${trackName(path)} from ${name}`}
                title="Remove"
                onClick={() => change(removeFromPlaylist(playlist.id, path))}
                className={ICON_BUTTON}
              >
                <HiXMark className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {error && (
        <p role="alert" className="px-1 pt-1 text-xs text-red-400">
          {error}
        </p>
      )}
    </li>
  );
};

const ImportButton: React.FC<Props> = ({ files, store, local }) => {
  const [message, setMessage] = useState('');

  const load = async (file: File) => {
    if (file.size > 1_000_000) return setMessage('That file is too large to be a playlist');
    const { name, entries } = parseM3u8(await file.text());
    const { items, skipped } = matchEntries(entries, local ? undefined : files.map((f) => f.path));
    if (!items.length) return setMessage('None of the files in that playlist were found');
    const wanted = name || file.name.replace(/\.[^.]+$/, '');
    let used = wanted;
    const problem = await store.apply((all) => {
      used = freeName(all, wanted);
      return createPlaylist(newId(), used, items)(all);
    });
    setMessage(problem ?? `Imported "${used}"${skipped ? `; ${skipped} not found` : ''}`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className={`${button('quiet')} focus-within:outline-2 focus-within:outline-emerald-400`}>
        Import M3U8
        <input
          type="file"
          accept=".m3u8,.m3u"
          aria-label="Import M3U8"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void load(file);
          }}
        />
      </label>
      <span role="status" className="text-xs text-slate-400">
        {message}
      </span>
    </div>
  );
};

/** The user's own playlists. */
const PlaylistSection: React.FC<Props> = (props) => {
  const [covers, setCovers] = useState(loadCovers);
  const chooseCovers = (on: boolean) => {
    saveCovers(on);
    setCovers(on);
  };

  return (
    <section aria-label="Playlists" className="mt-10 space-y-3 text-left">
      <h2 className="px-1 text-lg font-semibold text-fuchsia-400">
        Playlists <span className="font-normal text-slate-400">{props.store.playlists.length}</span>
      </h2>
      <PlaylistNameForm
        label="Playlist name"
        submit="Create playlist"
        onSubmit={(name) => props.store.apply(createPlaylist(newId(), name))}
      />
      <ImportButton {...props} />
      {props.store.playlists.length > 0 && (
        <ul className="space-y-1">
          {props.store.playlists.map((p) => (
            <Row key={p.id} playlist={p} covers={covers} onCovers={chooseCovers} {...props} />
          ))}
        </ul>
      )}
    </section>
  );
};

export default PlaylistSection;
