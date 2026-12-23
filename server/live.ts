// The live stream and the party around it, over HTTP: station, listen port, planned start, chat and requests.
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { basename, extname, join } from 'node:path';
import { mediaType } from '../lib/media.ts';
import { isLink, isPublicLink, cleanLine, REQUEST_MAX } from '../lib/party.ts';
import { addToPlaylist, type Playlist } from '../lib/playlists.ts';
import { readArtwork, readDuration, readInfo } from './tags.ts';
import { drawThumb } from './thumbs.ts';
import { readJson } from './json.ts';
import { timedLines } from './lyrics.ts';
import { createParty, type ListedTrack, type Party } from './party.ts';
import { createSchedule, MAX_AHEAD_MS } from './schedule.ts';
import { createListenServer, createStation } from './stream.ts';
import { parseRunRequest, type RunRequest } from './validate.ts';
import type { ServerConfig } from './config.ts';
import { send } from './http.ts';
import type { JobRunner } from './jobs.ts';
import type { PlaylistStore } from './playlists.ts';
import type { ResolveInside } from './playback.ts';
import type { Tools } from './tags.ts';

export const createLive = (
  cfg: ServerConfig,
  { playlists, resolveInside, tools, runner }: { playlists: PlaylistStore; resolveInside: ResolveInside; tools: Tools; runner: JobRunner },
) => {
  const { launch, busy } = runner;
  const inData = (name: string) => (cfg.dataDir ? join(cfg.dataDir, name) : '');
  /** Who asked for a file, for as long as the app runs. */
  const requesters = new Map<string, string>();
  const party: Party | undefined =
    cfg.icecastUrl && cfg.icecastPassword
      ? createParty(inData('party.json'), inData('ratings.json'), (): ListedTrack[] => station?.listed() ?? [])
      : undefined;
  const station =
    cfg.icecastUrl && cfg.icecastPassword
      ? createStation({
          party,
          startsAt: (): number | undefined => schedule?.get()?.at,
          requestedBy: (item) => requesters.get(item),
          ffmpeg: cfg.ffmpegBin,
          icecastUrl: cfg.icecastUrl,
          password: cfg.icecastPassword,
          tokenFile: cfg.dataDir ? join(cfg.dataDir, 'stream.json') : '',
          showFile: cfg.dataDir ? join(cfg.dataDir, 'onair.json') : '',
          resolve: async (item) => (mediaType(item) ? (await resolveInside(item))?.real : undefined),
          artwork: (file) => readArtwork(tools, file),
          thumb: async (file) => {
            const art = await readArtwork(tools, file);
            return art && drawThumb(cfg.ffmpegBin, art.data);
          },
          duration: (file) => readDuration(tools, file),
          lines: (item) => timedLines(resolveInside, item),
          tags: async (file) => (await readInfo(tools, file)).tags,
        })
      : undefined;
  const listener = station && createListenServer(station);

  /** The show on air follows edits of its playlist. One that was deleted is left as it was. */
  const followPlaylists = (all: Playlist[]) => {
    for (const p of all) station?.follow(p.id, p.items);
  };
  playlists.onSaved(followPlaylists);

  /** A saved playlist with something in it. */
  const playlistToPlay = (id: unknown) => {
    const playlist = playlists.file ? playlists.read().playlists.find((p) => p.id === id) : undefined;
    return playlist?.items.length ? playlist : undefined;
  };
  const schedule =
    station &&
    createSchedule(cfg.dataDir ? join(cfg.dataDir, 'schedule.json') : '', ({ playlistId }) => {
      const { live, playlistId: onNow } = station.status();
      if (live && onNow === playlistId) return; // the host went live early
      try {
        const playlist = playlistToPlay(playlistId);
        if (playlist) station.start(playlist.name, playlist.items, playlist.id);
        else station.report('The planned start did not happen: the playlist is empty or gone');
      } catch (e) {
        console.error('Planned start:', (e as Error).message);
        station.report('The planned start did not happen: the playlists could not be read');
      }
    });

  /** GET: what is on. POST `{ action }`: start a playlist, skip, jump to a track, stop, set the crossfade, or make a new listen link. */
  const handleStream = async (req: IncomingMessage, res: ServerResponse) => {
    if (!station) return send(res, 404, { error: 'Streaming is not set up' });
    const reply = () =>
      send(res, 200, {
        ...station.status(),
        planned: schedule?.get() ?? null,
        port: cfg.streamPort,
        publicUrl: cfg.streamPublicUrl || null,
      });
    if (req.method === 'GET') return reply();
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let body: { action?: unknown; playlistId?: unknown; at?: unknown; item?: unknown; seconds?: unknown } | null;
    try {
      body = (await readJson(req)) as typeof body;
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    if (body?.action === 'start') {
      const playlist = playlistToPlay(body.playlistId);
      if (!playlist) return send(res, 400, { error: 'Choose a playlist with files in it' });
      station.start(playlist.name, playlist.items, playlist.id);
    } else if (body?.action === 'schedule') {
      const { at } = body;
      const playlist = playlistToPlay(body.playlistId);
      if (!playlist) return send(res, 400, { error: 'Choose a playlist with files in it' });
      if (typeof at !== 'number' || !(at > Date.now())) return send(res, 400, { error: 'Choose a time that is still to come' });
      if (at > Date.now() + MAX_AHEAD_MS) return send(res, 400, { error: 'Choose a time within the next 14 days' });
      schedule?.set({ at, playlistId: playlist.id });
    } else if (body?.action === 'unschedule') schedule?.set(undefined);
    else if (body?.action === 'skip') station.skip();
    else if (body?.action === 'jump') {
      if (typeof body.item !== 'string' || !station.jump(body.item)) return send(res, 409, { error: 'That track is not in the show' });
    } else if (body?.action === 'crossfade') {
      if (!station.setCrossfade(body.seconds)) return send(res, 400, { error: 'Unknown crossfade length' });
    } else if (body?.action === 'stop') station.stop();
    else if (body?.action === 'newLink') station.newLink();
    else return send(res, 400, { error: 'Unknown action' });
    return reply();
  };

  /** Download a listener's request and put it in the playlist, next up if that playlist is on. Throws if it cannot start. */
  const approveRequest = (id: number, from: string, text: string, playlistId: string, keepSource: boolean) => {
    const run: RunRequest = {
      ...parseRunRequest({
        url: isLink(text) ? text : 'https://www.youtube.com/',
        isAudioOnly: true,
        embedMetadata: true,
        embedThumbnail: true,
        keepSource,
      }),
      // One song, even if the link turns out to be a whole playlist.
      ...{ playlistMode: 'single', playlistItems: '1', stripUrlParams: isLink(text) },
      ...(isLink(text) ? {} : { url: `ytsearch1:${text}` }),
    };
    const job = launch(run, (ended) => {
      try {
        const [file] = ended.files;
        if (ended.status !== 'done' || !file) return party?.setRequest(id, 'failed');
        const current = playlists.read();
        const next = addToPlaylist(playlistId, file)(current.playlists);
        if (typeof next === 'string') return party?.setRequest(id, 'failed');
        playlists.write(next, current.rev + 1);
        requesters.set(file, from);
        station?.playNext(playlistId, file);
        party?.setRequest(id, 'added');
        party?.note(`${from}'s request was added: ${basename(file, extname(file))}`);
      } catch (e) {
        console.error('Request:', (e as Error).message);
        party?.setRequest(id, 'failed');
      }
    });
    party?.setRequest(id, 'downloading');
    return job;
  };

  /** GET: who is here, the chat and the requests. POST `{ action }`: the host's side of them. */
  const handleParty = async (req: IncomingMessage, res: ServerResponse) => {
    if (!party) return send(res, 404, { error: 'Streaming is not set up' });
    if (req.method === 'GET') return send(res, 200, party.status());
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    let body: {
      action?: unknown;
      id?: unknown;
      text?: unknown;
      playlistId?: unknown;
      keepSource?: unknown;
      settings?: { chat?: unknown; requests?: unknown; upNext?: unknown; ratings?: unknown };
    } | null;
    try {
      body = (await readJson(req)) as typeof body;
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    const action = body?.action;
    if (action === 'say') {
      if (!party.hostSays(body?.text)) return send(res, 400, { error: 'Write something first' });
    } else if (action === 'delete') party.remove(body?.id);
    else if (action === 'settings') {
      const { chat, requests, upNext, ratings } = body?.settings ?? {};
      if (typeof chat !== 'boolean' || typeof requests !== 'boolean' || typeof upNext !== 'boolean' || typeof ratings !== 'boolean')
        return send(res, 400, { error: 'Invalid settings' });
      party.setSettings({ chat, requests, upNext, ratings });
    } else if (action === 'decline' || action === 'approve') {
      const asked = party.request(body?.id);
      if (!asked || (asked.state !== 'waiting' && asked.state !== 'failed'))
        return send(res, 409, { error: 'That request was already answered' });
      if (action === 'decline') party.setRequest(asked.id, 'declined');
      else {
        const text = cleanLine(body?.text, REQUEST_MAX);
        if (text.length < 2) return send(res, 400, { error: 'Enter a title or a link' });
        if (isLink(text) && !isPublicLink(text)) return send(res, 400, { error: 'That link is not a public web address' });
        if (!playlists.file || !playlists.read().playlists.some((p) => p.id === body?.playlistId))
          return send(res, 400, { error: 'Choose a playlist for it' });
        if (busy()) return send(res, 429, { error: 'Too many running jobs. Try again when one has finished.' });
        try {
          approveRequest(asked.id, asked.from, text, body?.playlistId as string, body?.keepSource !== false);
        } catch (e) {
          return send(res, 400, { error: (e as Error).message });
        }
      }
    } else return send(res, 400, { error: 'Unknown action' });
    return send(res, 200, party.status());
  };

  const close = () => {
    station?.suspend();
    party?.close();
    schedule?.close();
    listener?.closeAllConnections();
    listener?.close();
  };

  /** Go on with the show from before a restart, in the order its playlist has now. */
  const resume = () => {
    station?.resume();
    if (!station?.status().live || !playlists.file) return;
    try {
      followPlaylists(playlists.read().playlists);
    } catch (e) {
      console.error('Playlists:', (e as Error).message); // the show goes on with the order it had
    }
  };

  return { station, listener, handleStream, handleParty, resume, close };
};
