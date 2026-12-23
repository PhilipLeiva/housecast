import React, { useEffect } from 'react';
import type { Files } from '../../hooks/useFiles';
import type { LocalFiles } from '../../hooks/useLocalFiles';
import type { Player } from '../../hooks/usePlayer';
import { usePlaylists } from '../../hooks/usePlaylists';
import { serverStorage } from '../../lib/playlistStore';
import { deleteFile, type Health } from '../../lib/runner';
import FileList from '../FileList';
import LocalLibrary from '../LocalLibrary';
import SignInForm from '../SignInForm';
import { button } from '../ui';

interface Props {
  /** undefined while checking; null when there is no container server. */
  health: Health | null | undefined;
  reloadHealth: () => void;
  player: Player;
  files: Files;
  localFiles: LocalFiles;
  /** Changes when a download starts or ends, so that its files appear here. */
  jobStatus: string | null;
  /** Files another tab asked to be shown: they come first and are marked. */
  shown: string[];
  onDownload: () => void;
}

/** The files in the container: play them, queue them, put them in playlists, save them or move them to the trash. */
const Library: React.FC<Pick<Props, 'player' | 'files' | 'jobStatus' | 'shown' | 'onDownload'>> = ({
  player,
  files: library,
  jobStatus,
  shown,
  onDownload,
}) => {
  const { files, total, ok, reload, forget } = library;
  const playlists = usePlaylists(serverStorage);
  useEffect(reload, [reload, jobStatus]);

  /** Move a file to the trash, then show it gone: in the list, in playlists and in the queue. */
  const trash = async (path: string): Promise<string | null> => {
    try {
      await deleteFile(path);
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not delete the file';
    }
    const index = player.queue.tracks.findIndex((t) => t.file === path);
    if (index >= 0) player.remove(index);
    forget(path);
    playlists.reload();
    return null;
  };

  // A file that was there before a run keeps its old date, so by date alone it could be far down.
  const first = new Set(shown);
  const listed = first.size ? [...files.filter((f) => first.has(f.path)), ...files.filter((f) => !first.has(f.path))] : files;

  return (
    <section aria-labelledby="library-heading" className="text-left">
      <h2 id="library-heading" className="mb-3 px-1 text-lg font-semibold text-sky-400">
        Library {ok !== null && <span className="font-normal text-slate-400">{total.toLocaleString()}</span>}
      </h2>
      {ok === false && (
        <p role="alert" className="mb-3 px-1 text-sm text-red-400">
          The files could not be read.{' '}
          <button type="button" onClick={reload} className="underline decoration-dotted cursor-pointer">
            Try again
          </button>
        </p>
      )}
      {total > files.length && (
        <p role="status" className="mb-3 px-1 text-sm text-slate-400">
          Showing the newest {files.length.toLocaleString()} of {total.toLocaleString()} files.
        </p>
      )}
      {ok === null && (
        <div role="status" aria-label="Loading" className="h-72 rounded-3xl border border-white/10 bg-white/5 motion-safe:animate-pulse" />
      )}
      {ok && files.length === 0 && (
        <div className="rounded-3xl border border-white/10 bg-white/5 px-5 sm:px-8 py-10 text-center">
          <p className="text-slate-100">Your library is empty</p>
          <p className="mt-1 text-sm text-slate-400">Files you download appear here.</p>
          <button type="button" onClick={onDownload} className={`mt-5 ${button('primary', 'md')}`}>
            Go to Download
          </button>
        </div>
      )}
      {files.length > 0 && <FileList files={listed} marked={first} player={player} playlists={playlists} onDelete={trash} />}
    </section>
  );
};

const LibraryView: React.FC<Props> = ({ health, reloadHealth, localFiles, ...rest }) => (
  <div className="view-enter">
    {health === null && <LocalLibrary local={localFiles} player={rest.player} />}
    {health &&
      (health.authRequired && !health.loggedIn ? (
        <SignInForm title="Sign in to see your library" reload={reloadHealth} />
      ) : (
        <Library {...rest} />
      ))}
  </div>
);

export default LibraryView;
