import React, { useEffect, useRef, useState } from 'react';
import { syncStripColor } from '../lib/stripColor';
import {
  HiArrowPath,
  HiArrowsPointingIn,
  HiArrowsRightLeft,
  HiArrowsPointingOut,
  HiBackward,
  HiChatBubbleBottomCenterText,
  HiChevronDown,
  HiChevronUp,
  HiForward,
  HiInformationCircle,
  HiMusicalNote,
  HiPause,
  HiPlay,
  HiQueueList,
  HiSpeakerWave,
  HiSpeakerXMark,
} from 'react-icons/hi2';
import type { Player } from '../hooks/usePlayer';
import { nextIndex, previousIndex } from '../lib/queue';
import { resumeAt, savePosition } from '../lib/resume';
import { loadAutoLyrics, saveAutoLyrics } from '../lib/lyricsPref';
import { loadVolume, saveVolume } from '../lib/volumePref';
import { chooseWords, parseSidecar } from '../lib/lyrics';
import { getMediaInfo, getSidecar, saveTags } from '../lib/runner';
import type { Sidecar } from '../lib/lyrics';
import type { MediaInfo } from '../lib/tags';
import { useConvert } from '../hooks/useConvert';
import { convertedUrl } from '../lib/runner';
import Artwork, { useArtwork } from './Artwork';
import FullControls from './FullControls';
import LyricsView from './LyricsView';
import PlayerPanel, { type Panel } from './PlayerPanel';
import QueueList from './QueueList';
import SeekBar from './SeekBar';
import TrackDetails from './TrackDetails';
import VolumeSlider from './VolumeSlider';
import { button, iconButton } from './ui';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SKIP_SECONDS = 10;
const SAVE_EVERY_MS = 5000;
/** Matches the exit animation in index.css. */
const PANEL_EXIT_MS = 180;
/** A little longer than the fade in index.css. */
const FADE_MS = 1700;
const BUTTON = `${button()} aria-expanded:bg-white aria-expanded:text-slate-900`;

/** Minimized: one row, two on a phone. Bar: the normal player. Full: covers the window. */
type Size = 'mini' | 'bar' | 'full';

/** `on`: a setting that is switched on, shown in the player's strong color. */
const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; on?: boolean }> = ({
  label,
  on,
  children,
  ...props
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`relative ${iconButton(on ? 'text-emerald-400' : 'text-slate-300', 'w-8 h-8')} aria-expanded:bg-white aria-expanded:text-slate-900`}
    {...props}
  >
    {children}
  </button>
);

/** Player pinned to the bottom of the page, in three sizes. The media element stays put, so changing size never restarts it. */
const PlayerBar: React.FC<{ player: Player }> = ({ player }) => {
  const { queue, repeat, current } = player;
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const lastSave = useRef(0);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  /** "Play anyway": a file the browser could not play, converted by the container. */
  const convert = useConvert(current?.file);
  const [speed, setSpeed] = useState(1);
  const [size, setSize] = useState<Size>('bar');
  /** What our own controls show. Only a video's picture keeps the browser's controls, outside the minimized size. */
  const [status, setStatus] = useState({ paused: true, muted: false, time: 0, duration: 0 });
  const [volume, setVolume] = useState(loadVolume);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [closing, setClosing] = useState(false);
  const [autoLyrics, setAutoLyrics] = useState(loadAutoLyrics);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Tags of the last file read; `info` is null if reading failed. */
  const [loaded, setLoaded] = useState<{ file: string; info: MediaInfo | null } | null>(null);
  /** Where to carry on after the file under the player was rewritten. */
  const reloadAt = useRef<{ src: string; at: number } | null>(null);

  const showPanel = (which: Panel | null) => {
    clearTimeout(closeTimer.current);
    setClosing(false);
    setPanel(which);
  };
  const closePanel = () => {
    setClosing(true);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => showPanel(null), PANEL_EXIT_MS);
  };
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const file = current?.file;
  useEffect(() => {
    if (!file) return;
    let live = true;
    getMediaInfo(file)
      .then((info) => live && setLoaded({ file, info }))
      .catch(() => live && setLoaded({ file, info: null })); // no tags: the file name is shown instead
    return () => {
      live = false;
    };
  }, [file]);
  const pending = Boolean(file) && loaded?.file !== file;
  const info = (!pending && file && loaded?.info) || undefined;
  const title = info?.tags.title || current?.title || '';
  const byline = [info?.tags.artist, info?.tags.album, info?.tags.genre].filter(Boolean).join(' · ');
  /** Bumped when a save may have changed the picture, so it is fetched again. */
  const [artRev, setArtRev] = useState(0);
  const art = info?.hasArtwork && current?.artworkUrl ? (artRev ? `${current.artworkUrl}&v=${artRev}` : current.artworkUrl) : undefined;
  const [sidecar, setSidecar] = useState<{ file: string; found: Sidecar | null } | null>(null);
  const [savingLyrics, setSavingLyrics] = useState(false);
  const [lyricsMessage, setLyricsMessage] = useState<{ file: string; text: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!file) return;
    let live = true;
    getSidecar(file)
      .then((found) => live && setSidecar({ file, found }))
      .catch(() => live && setSidecar({ file, found: null }));
    return () => {
      live = false;
    };
  }, [file]);
  /** A `.lrc` file was just written beside the track: read it again. */
  const refreshSidecar = () => {
    if (file) void getSidecar(file).then((found) => setSidecar({ file, found }));
  };
  // Captions belong to what is said, not sung, so they are only offered as lyrics for audio. An .lrc file always is.
  const found = sidecar?.file === file ? sidecar?.found : null;
  const beside = found && (found.kind === 'lrc' || !current?.video) ? found : null;
  const words = file && !pending ? chooseWords(info?.tags.lyrics, beside ? parseSidecar(beside) : []) : null;
  const lyrics = words?.text;
  // What is on screen: the last picture stays until the next track's is ready.
  const picture = useArtwork(pending ? null : art);

  // The player has the colors of its own cover; without one, those of the open tab, like the rest of the page.
  const palette = picture?.palette;
  const surface = useRef<HTMLElement>(null);
  // While they fade, colors inside must not have transitions of their own (index.css).
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    el.setAttribute('data-fading', '');
    const timer = setTimeout(() => el.removeAttribute('data-fading'), FADE_MS);
    return () => clearTimeout(timer);
  }, [palette]);

  // Opt-in: bring up the lyrics when a track with lyrics loads, but never take over a panel that is already open.
  const autoShown = useRef<string>('');
  useEffect(() => {
    // Never over the minimized player: it was made small to be out of the way.
    if (size === 'mini' || !autoLyrics || !lyrics || !file || autoShown.current === file) return;
    autoShown.current = file;
    setPanel((open) => open ?? 'lyrics');
  }, [autoLyrics, lyrics, file, size]);

  // A paused reload switches autoplay off; a new track must have it on again.
  useEffect(() => {
    if (mediaRef.current) mediaRef.current.autoplay = true;
  }, [current?.src]);

  const previous = previousIndex(queue, repeat);
  const next = nextIndex(queue, repeat);

  const restart = () => {
    const el = mediaRef.current;
    if (!el) return;
    el.currentTime = 0;
    void el.play();
  };
  /** Moving to an entry with the same source would not reload the element, so start it again by hand. */
  const goTo = (index: number | null) => {
    if (index === null) return;
    if (queue.tracks[index].src === current?.src) restart();
    player.jump(index);
  };

  // Hardware media keys and the operating system's "now playing" panel.
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!session || !current) return;
    if (typeof MediaMetadata !== 'undefined')
      session.metadata = new MediaMetadata({
        title,
        artist: info?.tags.artist ?? '',
        album: info?.tags.album ?? '',
        artwork: art ? [{ src: art }] : [],
      });
    const seekBy = (seconds: number) => {
      if (mediaRef.current) mediaRef.current.currentTime += seconds;
    };
    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => void mediaRef.current?.play()],
      ['pause', () => mediaRef.current?.pause()],
      ['previoustrack', previous === null ? null : () => goTo(previous)],
      ['nexttrack', next === null ? null : () => goTo(next)],
      ['seekbackward', (d) => seekBy(-(d.seekOffset ?? SKIP_SECONDS))],
      ['seekforward', (d) => seekBy(d.seekOffset ?? SKIP_SECONDS)],
    ];
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // This browser does not know the action.
      }
    };
    handlers.forEach(([action, handler]) => set(action, handler));
    return () => {
      handlers.forEach(([action]) => set(action, null));
      session.metadata = null;
    };
  });

  const covering = size === 'full' && Boolean(current);
  const panelOpen = Boolean(current) && panel !== null && !closing;
  // While the player or its panel covers the window: no scrolling behind it.
  const hidesPage = covering || panelOpen;
  useEffect(() => {
    if (!hidesPage) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [hidesPage]);
  // Escape closes the panel first, then leaves the full window.
  useEffect(() => {
    if (!covering && !panelOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (panelOpen) closePanel();
      else setSize('bar');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // The full window and the panel cover the page, so the strip behind a phone's status bar takes their color.
  const covered = covering || panelOpen;
  useEffect(syncStripColor, [covered, palette]);

  if (!current) return null;
  const playingConverted = convert.ready && Boolean(current.file);
  const src = playingConverted ? convertedUrl(current.file!) : current.src;
  const mini = size === 'mini';
  const full = size === 'full';

  const remember = (el: HTMLMediaElement) => {
    lastSave.current = Date.now();
    savePosition(current.id, el.currentTime, el.duration);
  };
  const mediaProps = {
    ref: (el: HTMLMediaElement | null) => {
      mediaRef.current = el;
    },
    src,
    controls: current.video && size !== 'mini',
    autoPlay: true,
    preload: 'metadata' as const,
    'aria-label': `Playing ${title}`,
    onError: () => setFailedSrc(src),
    onPlay: () => setStatus((v) => ({ ...v, paused: false })),
    onEmptied: () => setStatus((v) => ({ ...v, paused: true, time: 0, duration: 0 })),
    onDurationChange: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const { duration } = e.currentTarget;
      setStatus((v) => ({ ...v, duration }));
    },
    onVolumeChange: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const { muted } = e.currentTarget;
      setStatus((v) => ({ ...v, muted }));
    },
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const el = e.currentTarget;
      el.defaultPlaybackRate = el.playbackRate = speed;
      el.volume = volume; // a new element (sound after video, or back) starts at full
      const reload = reloadAt.current?.src === current.src ? reloadAt.current.at : 0;
      reloadAt.current = null;
      const at = reload || resumeAt(current.id);
      if (at > 0 && at < el.duration) el.currentTime = at;
    },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const { currentTime } = e.currentTarget;
      setStatus((v) => ({ ...v, time: currentTime }));
      if (Date.now() - lastSave.current >= SAVE_EVERY_MS) remember(e.currentTarget);
    },
    onPause: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      setStatus((v) => ({ ...v, paused: true }));
      remember(e.currentTarget);
    },
    onEnded: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      remember(e.currentTarget);
      goTo(nextIndex(queue, repeat, true));
    },
  };

  /** The full window shows music as a large cover; everything else has the small one beside the title. */
  const cover = full && !current.video;
  // While the next track is read, its predecessor's form stays (inert) so the open panel does not collapse.
  const details = file && loaded?.info ? { file: loaded.file, info: loaded.info } : undefined;
  const playPause = () => (status.paused ? void mediaRef.current?.play() : mediaRef.current?.pause());
  const seek = (time: number) => {
    if (mediaRef.current) mediaRef.current.currentTime = time;
    setStatus((v) => ({ ...v, time }));
  };
  const mute = () => {
    if (mediaRef.current) mediaRef.current.muted = !mediaRef.current.muted;
  };
  const changeVolume = (value: number) => {
    setVolume(value);
    saveVolume(value);
    if (!mediaRef.current) return;
    mediaRef.current.volume = value;
    mediaRef.current.muted = false;
  };
  const volumeSlider = <VolumeSlider volume={status.muted ? 0 : volume} onVolume={changeVolume} />;
  const clearQueue = () => {
    setSize('bar');
    showPanel(null);
    player.close();
  };
  const togglePanel = (which: Panel) => (panel === which && !closing ? closePanel() : showPanel(which));
  /** A file without a path has no tags to show, so only the queue is offered. */
  const shown: Panel | null = (panel === 'details' && !file) || (panel === 'lyrics' && !lyrics) ? 'queue' : panel;
  const openPanel = closing ? null : shown;
  // The visible pill matches the other buttons; the real select lies invisibly over it, so the whole pill opens it.
  const speedSelect = (
    <label
      className={`relative flex items-center gap-1.5 rounded-full bg-white/10 text-slate-200 hover:bg-white/20 cursor-pointer transition active:scale-95 focus-within:outline-2 focus-within:outline-emerald-300 ${full ? 'px-3.5 py-2' : 'px-2.5 sm:px-3 py-1.5'}`}
    >
      {/* The normal size has no room for the word on a phone. */}
      <span className={full ? undefined : 'hidden sm:inline'}>Speed</span>
      <span aria-hidden="true" className="tabular-nums">
        {speed}×
      </span>
      <HiChevronDown aria-hidden="true" className="w-3 h-3 text-slate-400" />
      <select
        aria-label="Speed"
        value={speed}
        onChange={(e) => {
          const value = Number(e.target.value);
          setSpeed(value);
          if (mediaRef.current) mediaRef.current.defaultPlaybackRate = mediaRef.current.playbackRate = value;
        }}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer [color-scheme:dark]"
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s} className="bg-slate-900 text-slate-200">
            {s}×
          </option>
        ))}
      </select>
    </label>
  );

  /** The server replaced the file, so fetch it again from the same position. */
  const onSaved = (saved: MediaInfo) => {
    setArtRev((n) => n + 1);
    if (file) setLoaded({ file, info: saved });
    const el = mediaRef.current;
    if (!el) return;
    reloadAt.current = { src: current.src, at: el.currentTime };
    el.autoplay = !el.paused;
    el.load();
  };

  // The buttons the minimized and the normal player share.
  const previousButton = (
    <IconButton label="Previous" onClick={() => goTo(previous)} disabled={previous === null}>
      <HiBackward className="w-4 h-4" />
    </IconButton>
  );
  const nextButton = (
    <IconButton label="Next" onClick={() => goTo(next)} disabled={next === null}>
      <HiForward className="w-4 h-4" />
    </IconButton>
  );
  const shuffleButton = (
    <IconButton
      label={`Shuffle: ${queue.unshuffled ? 'on' : 'off'}`}
      on={Boolean(queue.unshuffled)}
      aria-pressed={Boolean(queue.unshuffled)}
      onClick={player.toggleShuffle}
    >
      <HiArrowsRightLeft className="w-4 h-4" />
    </IconButton>
  );
  const repeatButton = (
    <IconButton label={`Repeat: ${repeat}`} on={repeat !== 'off'} onClick={player.cycleRepeat}>
      <HiArrowPath className="w-4 h-4" />
      {repeat === 'one' && (
        <span aria-hidden="true" className="absolute bottom-0 right-0.5 text-[9px] font-bold">
          1
        </span>
      )}
    </IconButton>
  );
  const muteButton = (
    <IconButton label={status.muted ? 'Unmute' : 'Mute'} onClick={mute}>
      {status.muted ? <HiSpeakerXMark className="w-4 h-4" /> : <HiSpeakerWave className="w-4 h-4" />}
    </IconButton>
  );
  const detailsButton = file && (
    <IconButton label="Details" aria-expanded={openPanel === 'details'} onClick={() => togglePanel('details')}>
      <HiInformationCircle className="w-4 h-4" />
    </IconButton>
  );
  const queueButton = (
    <IconButton
      label={`Queue (${queue.index + 1}/${queue.tracks.length})`}
      aria-expanded={openPanel === 'queue'}
      onClick={() => togglePanel('queue')}
    >
      <HiQueueList className="w-4 h-4" />
    </IconButton>
  );

  /** The normal size of a sound file: a large cover on the left, as tall as what stands beside it. */
  const tall = size === 'bar' && !current.video;

  return (
    <section
      ref={surface}
      aria-label="Player"
      data-own={palette ? '' : undefined}
      style={
        palette
          ? (Object.fromEntries(Object.entries(palette).map(([name, value]) => [`--cover-${name}`, value])) as React.CSSProperties)
          : undefined
      }
      className={`cover-tint player-surface text-xs ${full ? 'player-full player-rise fixed inset-0 z-50 overflow-hidden' : 'sticky bottom-0 z-30 border-t border-slate-700'}`}
    >
      {shown && (
        <PlayerPanel
          panel={shown}
          hasDetails={Boolean(file)}
          hasLyrics={Boolean(lyrics)}
          closing={closing}
          onPanel={showPanel}
          onClose={closePanel}
        >
          {shown === 'queue' ? (
            <QueueList
              queue={queue}
              playing={!status.paused}
              onPlay={goTo}
              onMove={player.move}
              onRemove={player.remove}
              onClear={clearQueue}
            />
          ) : shown === 'lyrics' && words ? (
            <LyricsView
              words={words}
              time={status.time}
              onSeek={seek}
              saving={savingLyrics}
              message={lyricsMessage?.file === file ? lyricsMessage : null}
              onSave={
                words.fromSidecar && !info?.tags.lyrics && file
                  ? async () => {
                      setSavingLyrics(true);
                      setLyricsMessage(null);
                      try {
                        onSaved(await saveTags(file, { lyrics: words.text }));
                        setLyricsMessage({ file, text: 'Saved into the file.', ok: true });
                      } catch (err) {
                        setLyricsMessage({ file, text: err instanceof Error ? err.message : 'Could not save', ok: false });
                      } finally {
                        setSavingLyrics(false);
                      }
                    }
                  : undefined
              }
              auto={autoLyrics}
              onAuto={(on) => {
                setAutoLyrics(on);
                saveAutoLyrics(on);
              }}
            />
          ) : details && (pending || info) ? (
            <div key={details.file} inert={pending} className="flex flex-col min-h-0">
              <TrackDetails
                file={details.file}
                info={details.info}
                artworkUrl={pending ? picture?.src : (picture?.src ?? current.artworkUrl)}
                onSaved={onSaved}
                duration={status.duration || undefined}
                onLrcSaved={refreshSidecar}
              />
            </div>
          ) : (
            <p className="px-5 pb-4 text-slate-400">No details could be read for this file.</p>
          )}
        </PlayerPanel>
      )}
      <div className={full ? 'relative h-full overflow-x-hidden overflow-y-auto overscroll-contain' : ''}>
        <div
          className={
            full
              ? 'relative mx-auto w-full max-w-[min(32rem,max(20rem,48vh))] min-h-full flex flex-col justify-center pt-14 pb-[max(1.5rem,env(safe-area-inset-bottom))]'
              : `max-w-4xl mx-auto px-4 ${mini ? 'py-2' : 'py-3'} ${tall ? 'grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 sm:gap-x-4' : ''}`
          }
        >
          {tall && (
            // As tall as all that stands beside it; smaller on the narrowest phones, to leave the buttons room.
            <div className="row-span-3 h-26 w-26 self-center min-[360px]:h-35 min-[360px]:w-35 sm:h-31 sm:w-31">
              {picture ? (
                <img src={picture.src} alt="" className="h-full w-full rounded-xl object-cover bg-black" />
              ) : (
                <span aria-hidden="true" className="flex h-full w-full items-center justify-center rounded-xl bg-white/10 text-slate-500">
                  <HiMusicalNote className="w-8 h-8" />
                </span>
              )}
            </div>
          )}
          {cover && (
            <div className="mb-5">
              <Artwork picture={picture} playing={!status.paused} />
            </div>
          )}
          <div
            className={`flex items-center gap-3 ${mini ? 'flex-wrap sm:flex-nowrap' : tall ? 'h-10' : 'mb-2'} ${full ? 'h-14 px-5 sm:px-0' : ''}`}
          >
            {cover || tall ? null : picture ? (
              <img src={picture.src} alt="" className={`${mini ? 'w-9 h-9' : 'w-14 h-14'} shrink-0 rounded-lg object-cover bg-black`} />
            ) : (
              <span
                aria-hidden="true"
                className={`${mini ? 'w-9 h-9' : 'w-14 h-14'} shrink-0 rounded-lg bg-white/10 flex items-center justify-center text-slate-500`}
              >
                <HiMusicalNote className={mini ? 'w-4 h-4' : 'w-6 h-6'} />
              </span>
            )}
            <div className="min-w-0 flex-1" title={current.id}>
              <div className={`truncate ${full ? 'text-2xl font-bold text-white' : 'text-sm text-slate-200'}`}>{title}</div>
              {/* The full window keeps this line even when empty, so nothing below it moves. */}
              {(byline || full) && <div className={`truncate text-slate-400 ${full ? 'text-sm mt-0.5 h-5' : ''}`}>{byline}</div>}
            </div>
            {mini && (
              // On a phone a row of their own, under the title.
              <div className="order-last flex w-full items-center justify-between sm:order-none sm:w-auto sm:justify-start">
                {previousButton}
                <IconButton label={status.paused ? 'Play' : 'Pause'} onClick={playPause}>
                  {status.paused ? <HiPlay className="w-5 h-5" /> : <HiPause className="w-5 h-5" />}
                </IconButton>
                {nextButton}
                {/* Set apart: the buttons before it move between tracks, these two set how. */}
                <span className="ml-3 flex">{shuffleButton}</span>
                {repeatButton}
                {muteButton}
                {detailsButton}
                {queueButton}
              </div>
            )}
            <div className={full ? 'absolute top-3 right-3 flex items-center gap-1' : `flex items-center ${mini ? '' : 'self-start'}`}>
              {mini ? (
                <IconButton label="Restore player" onClick={() => setSize('bar')}>
                  <HiChevronUp className="w-4 h-4" />
                </IconButton>
              ) : (
                <IconButton
                  label="Minimize player"
                  onClick={() => {
                    showPanel(null);
                    setSize('mini');
                  }}
                >
                  <HiChevronDown className="w-4 h-4" />
                </IconButton>
              )}
              {full ? (
                <IconButton label="Exit full screen" onClick={() => setSize('bar')}>
                  <HiArrowsPointingIn className="w-4 h-4" />
                </IconButton>
              ) : (
                <IconButton label="Maximize player" onClick={() => setSize('full')}>
                  <HiArrowsPointingOut className="w-4 h-4" />
                </IconButton>
              )}
            </div>
          </div>
          {mini && <SeekBar time={status.time} duration={status.duration} onSeek={seek} />}
          {/* A fixed shape, so loading the next video does not resize it. Full window: the same square as cover art. */}
          {current.video ? (
            <video
              {...mediaProps}
              className={`w-full rounded ${mini ? 'hidden' : full ? 'aspect-square mb-5' : 'aspect-video max-h-64 bg-black'}`}
            />
          ) : (
            <audio {...mediaProps} className="hidden" />
          )}
          {failedSrc === src && (
            <div role="alert" className={`mt-2 text-amber-300 ${tall ? 'order-last col-span-2' : ''}`}>
              {playingConverted ? (
                <p>Even the converted copy would not play here.</p>
              ) : (
                <p>Your browser cannot play this file (common for .mkv or some codecs).</p>
              )}
              {!playingConverted && current.file && (
                <p className="mt-1 flex flex-wrap items-center gap-2">
                  {convert.status?.state === 'running' ? (
                    <>
                      <span aria-live="polite">Converting so it plays here… {convert.status.percent}%</span>
                      <button type="button" onClick={convert.cancel} className={BUTTON}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={convert.start} className={BUTTON}>
                      {convert.status?.state === 'failed' ? 'Try converting again' : 'Play anyway'}
                    </button>
                  )}
                  {convert.status?.state === 'failed' && <span>{convert.status.error ?? 'Could not convert this file.'}</span>}
                </p>
              )}
              {current.downloadUrl && (
                <p className="mt-1">
                  <a href={current.downloadUrl} download className="underline">
                    Download it
                  </a>{' '}
                  and open it in a media player instead.
                </p>
              )}
            </div>
          )}
          {size === 'bar' && (
            <div className={tall ? 'contents select-none' : 'mt-2 select-none'}>
              <div className={`flex items-center justify-end gap-2 ${tall ? 'col-start-2 h-7 sm:mt-2 sm:h-8' : ''}`}>
                {/* A video has its seek bar and volume on the picture. */}
                {!current.video && (
                  <>
                    {/* No wider than it needs to be: the rest of a wide screen goes to the volume. */}
                    <div className="mr-auto min-w-0 flex-1 sm:max-w-sm">
                      <SeekBar time={status.time} duration={status.duration} onSeek={seek} />
                    </div>
                    {/* A phone has keys for the volume; a muted player must still offer the way back. */}
                    <span className={status.muted ? 'flex' : 'hidden sm:flex'}>{muteButton}</span>
                    {volumeSlider}
                  </>
                )}
              </div>
              <div
                className={`flex flex-wrap items-center justify-between ${tall ? 'col-start-2 flex-col items-stretch sm:mt-1 sm:h-10 sm:flex-row sm:items-center' : 'mt-1'}`}
              >
                <div className="flex items-center justify-between sm:justify-start sm:gap-2">
                  {shuffleButton}
                  {previousButton}
                  <button
                    type="button"
                    aria-label={status.paused ? 'Play' : 'Pause'}
                    title={status.paused ? 'Play' : 'Pause'}
                    onClick={playPause}
                    className="shrink-0 grid place-items-center w-10 h-10 rounded-full bg-white text-slate-900 cursor-pointer transition hover:scale-105 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
                  >
                    {status.paused ? <HiPlay className="w-5 h-5 ml-0.5" /> : <HiPause className="w-5 h-5" />}
                  </button>
                  {nextButton}
                  {repeatButton}
                </div>
                <div className="ml-auto flex items-center justify-between sm:justify-end sm:gap-2">
                  {speedSelect}
                  {lyrics && (
                    <IconButton label="Lyrics" aria-expanded={openPanel === 'lyrics'} onClick={() => togglePanel('lyrics')}>
                      <HiChatBubbleBottomCenterText className="w-4 h-4" />
                    </IconButton>
                  )}
                  {detailsButton}
                  {queueButton}
                </div>
              </div>
            </div>
          )}
          {full && (
            <div className="px-5 sm:px-0">
              <FullControls
                video={current.video}
                status={status}
                onSeek={seek}
                onPlayPause={playPause}
                onMute={mute}
                onPrevious={previous === null ? undefined : () => goTo(previous)}
                onNext={next === null ? undefined : () => goTo(next)}
                shuffle={Boolean(queue.unshuffled)}
                onShuffle={player.toggleShuffle}
                repeat={repeat}
                onRepeat={player.cycleRepeat}
                speedSelect={speedSelect}
                volumeSlider={volumeSlider}
                panel={openPanel}
                onPanel={togglePanel}
                hasDetails={Boolean(file)}
                hasLyrics={Boolean(lyrics)}
                position={`${queue.index + 1}/${queue.tracks.length}`}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default PlayerBar;
