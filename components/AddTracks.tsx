import React, { useState } from 'react';
import { useRowBatches } from '../hooks/useRowBatches';
import { useTrackSearch } from '../hooks/useTrackSearch';
import { mediaType } from '../lib/media';
import { trackName, type Playlist } from '../lib/playlists';
import { searchNote } from '../lib/search';
import SearchField from './SearchField';
import { button } from './ui';

interface Props {
  playlist: Playlist;
  files: { path: string }[];
  /** True when the file list was cut off, so there may be files it does not offer. */
  cutOff: boolean;
  /** The files are in the container, so a search can read the artist and title in their tags. */
  tagged: boolean;
  /** Answers with why the files could not be added, or null. */
  onAdd: (paths: string[]) => Promise<string | null>;
  onClose: () => void;
}

/** Tick downloaded files to add to a playlist, narrowed by a search. */
const AddTracks: React.FC<Props> = ({ playlist, files, cutOff, tagged, onAdd, onClose }) => {
  const [query, setQuery] = useState('');
  /** In the order ticked, which is the order they are added in. A tick stays when a search hides its row. */
  const [ticked, setTicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listed = new Set(playlist.items);
  const offered = files.map((f) => f.path).filter((path) => mediaType(path) && !listed.has(path));
  const search = useTrackSearch(query, tagged ? offered : []);
  const shown = offered.filter((path) => search.matches(path));
  const available = new Set(offered);
  const chosen = ticked.filter((path) => available.has(path));
  const { rows, more, moreRef, showMore } = useRowBatches(shown.length);

  const add = async () => {
    setBusy(true);
    const problem = await onAdd(chosen);
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <div role="group" aria-label={`Add tracks to ${playlist.name}`} className="panel-swap space-y-2 px-1 pt-2 pb-1">
      {offered.length === 0 ? (
        <p className="px-1 text-xs text-slate-500">
          {files.some((f) => mediaType(f.path)) ? 'Every file is already in this playlist.' : 'There are no files to add yet.'}
        </p>
      ) : (
        <>
          <SearchField
            label="Search files"
            value={query}
            onChange={setQuery}
            note={search.active ? searchNote(shown.length, offered.length, 'file', search.reading) : ''}
          />
          <ul className="max-h-72 overflow-y-auto overscroll-contain rounded-xl bg-black/20 py-1">
            {shown.slice(0, rows).map((path) => {
              const folder = path.slice(0, Math.max(0, path.lastIndexOf('/')));
              return (
                <li key={path}>
                  <label title={path} className="flex items-center gap-3 px-3 py-1.5 cursor-pointer hover:bg-white/5">
                    <input
                      type="checkbox"
                      checked={ticked.includes(path)}
                      onChange={(e) => setTicked(e.target.checked ? [...ticked, path] : ticked.filter((p) => p !== path))}
                      className="w-4 h-4 shrink-0 accent-emerald-500"
                    />
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className="block truncate text-sm text-slate-300">
                        {trackName(path)}
                      </span>
                      {folder && (
                        <span dir="auto" className="block truncate text-xs text-slate-500">
                          {folder}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
            {more && (
              <li className="py-1 text-center">
                <button ref={moreRef} type="button" onClick={showMore} className={button('quiet')}>
                  Show more
                </button>
              </li>
            )}
          </ul>
          {cutOff && <p className="px-1 text-xs text-slate-500">Only the newest {files.length.toLocaleString()} files are listed.</p>}
        </>
      )}
      {error && (
        <p role="alert" className="px-1 text-xs text-red-400">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={button('quiet')}>
          Cancel
        </button>
        {offered.length > 0 && (
          <button type="button" disabled={busy || chosen.length === 0} onClick={add} className={button('primary')}>
            {chosen.length === 0 ? 'Add' : `Add ${chosen.length} ${chosen.length === 1 ? 'track' : 'tracks'}`}
          </button>
        )}
      </div>
    </div>
  );
};

export default AddTracks;
