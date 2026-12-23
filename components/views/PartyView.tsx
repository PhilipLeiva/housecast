import React, { useCallback, useEffect, useState } from 'react';
import type { LocalFiles } from '../../hooks/useLocalFiles';
import type { Player } from '../../hooks/usePlayer';
import { useParty } from '../../hooks/useParty';
import { usePlaylists } from '../../hooks/usePlaylists';
import { useCoverTint } from '../../hooks/useCoverTint';
import { useStation } from '../../hooks/useStation';
import { serverStorage } from '../../lib/playlistStore';
import { artworkUrl, listFiles, type FileInfo, type Health } from '../../lib/runner';
import ListenerRoom from '../ListenerRoom';
import LiveStation from '../LiveStation';
import LocalLibrary from '../LocalLibrary';
import PlaylistSection from '../PlaylistSection';
import SignInForm from '../SignInForm';

interface Props {
  /** undefined while checking; null when there is no container server. */
  health: Health | null | undefined;
  reloadHealth: () => void;
  player: Player;
  localFiles: LocalFiles;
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
  const [files, setFiles] = useState<FileInfo[]>([]);
  const { reload } = playlists;
  // Asked again on coming back to the tab: a file downloaded meanwhile can then be added to a playlist.
  useEffect(() => {
    if (active) listFiles().then(setFiles);
  }, [active]);
  // A request that was downloaded is a new file in a playlist, put there by the server.
  const onAdded = useCallback(() => {
    reload();
    listFiles().then(setFiles);
  }, [reload]);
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
          files={files}
          player={player}
          store={playlists}
          livePlaylistId={station.status?.live ? station.status.playlistId : undefined}
          onGoLive={station.status ? (playlistId) => void station.send({ action: 'start', playlistId }) : undefined}
        />
      )}
    </>
  );
};

const PartyView: React.FC<Props> = ({ health, reloadHealth, player, localFiles, active = true, keepHistory }) => (
  <div className="view-enter cover-tint">
    {health === null && (
      <>
        <p className={NOTE}>
          Live radio and listen links need the Docker container. Here you can play files from this computer and keep playlists.
        </p>
        <LocalLibrary local={localFiles} player={player} />
      </>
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
