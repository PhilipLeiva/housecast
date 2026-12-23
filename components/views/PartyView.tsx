import React, { useCallback, useEffect, useState } from 'react';
import type { Player } from '../../hooks/usePlayer';
import { useParty } from '../../hooks/useParty';
import { usePlaylists } from '../../hooks/usePlaylists';
import { useCoverTint } from '../../hooks/useCoverTint';
import { useStation } from '../../hooks/useStation';
import { serverStorage } from '../../lib/playlistStore';
import { artworkUrl, listFiles, type FileListing, type Health } from '../../lib/runner';
import ListenerRoom from '../ListenerRoom';
import LiveStation from '../LiveStation';
import PlaylistSection from '../PlaylistSection';
import SignInForm from '../SignInForm';
import { button } from '../ui';

interface Props {
  /** undefined while checking; null when there is no container server. */
  health: Health | null | undefined;
  reloadHealth: () => void;
  player: Player;
  onLibrary: () => void;
  /** False while another tab is shown: the view stays mounted, hidden, and stops polling. */
  active?: boolean;
  keepHistory?: boolean;
}

/** The longest the view waits to show everything at once; after it, what has arrived is shown. */
const SETTLE_MS = 1500;

const NOTE = 'mb-6 px-1 text-left text-sm text-slate-400';

/** Live radio, the link that shares it, and the playlists that feed it. */
const Party: React.FC<{ health: Health; player: Player; active: boolean; keepHistory?: boolean }> = ({
  health,
  player,
  active,
  keepHistory,
}) => {
  const playlists = usePlaylists(serverStorage);
  const station = useStation(Boolean(health.stream), active);
  const on = station.status?.live ? station.status.item : '';
  useCoverTint(active && on ? artworkUrl(on) : undefined);
  const [files, setFiles] = useState<FileListing>({ files: [], total: 0 });
  const { reload } = playlists;
  /** A list that cannot be read now leaves the last one. */
  const readFiles = useCallback(() => void listFiles().then(setFiles, () => undefined), []);
  // Asked again on coming back to the tab: files may be new, and the Library tab changes playlists too.
  useEffect(() => {
    if (!active) return;
    readFiles();
    reload();
  }, [active, readFiles, reload]);
  // A request that was downloaded is a new file in a playlist, put there by the server.
  const onAdded = useCallback(() => {
    reload();
    readFiles();
  }, [reload, readFiles]);
  const room = useParty(onAdded, active);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);

  // Each part answers at its own pace; showing them as they come makes the page jump. One placeholder until all are in.
  const loading = !waited && (!playlists.available || (Boolean(health.stream) && (!station.status || !room.status)));
  if (loading)
    return (
      <div role="status" aria-label="Loading" className="h-72 rounded-3xl border border-white/10 bg-white/5 motion-safe:animate-pulse" />
    );

  return (
    <>
      {!health.stream && <p className={NOTE}>Live radio is not set up on this server. See the README.</p>}
      <div className="space-y-6">
        <LiveStation station={station} playlists={playlists.playlists} />
        {health.stream && (
          <ListenerRoom playlists={playlists.playlists} livePlaylistId={station.status?.playlistId} room={room} keepSource={keepHistory} />
        )}
      </div>
      {playlists.available && (
        <PlaylistSection
          files={files.files}
          partial={files.total > files.files.length}
          player={player}
          store={playlists}
          livePlaylistId={station.status?.live ? station.status.playlistId : undefined}
          onGoLive={station.status ? (playlistId) => void station.send({ action: 'start', playlistId }) : undefined}
        />
      )}
    </>
  );
};

const PartyView: React.FC<Props> = ({ health, reloadHealth, player, onLibrary, active = true, keepHistory }) => (
  <div className="view-enter">
    {health === null && (
      <div className="rounded-3xl border border-white/10 bg-white/5 px-5 sm:px-8 py-10 text-center">
        <p className="text-slate-100">Live radio needs the Docker container</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
          So do listen links. Without it you can play files from this computer and keep playlists, on the Library tab.
        </p>
        <button type="button" onClick={onLibrary} className={`mt-5 ${button('primary', 'md')}`}>
          Go to Library
        </button>
      </div>
    )}
    {health &&
      (health.authRequired && !health.loggedIn ? (
        <SignInForm title="Sign in to use playlists and live radio" reload={reloadHealth} />
      ) : (
        <Party health={health} player={player} active={active} keepHistory={keepHistory} />
      ))}
  </div>
);

export default PartyView;
