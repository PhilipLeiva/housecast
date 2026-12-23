import React, { useEffect, useRef, useState } from 'react';
import type { RunRecord } from '../lib/history';
import { HiArrowDownTray, HiChevronRight, HiStop } from 'react-icons/hi2';
import type { CommandConfig } from '../types';
import { looksLikePlaylist } from '../lib/args';
import { keptFiles, needsLoginHint, runStage, ytDlpAgeDays } from '../lib/progress';
import {
  cancelJob,
  deleteFile,
  listFiles,
  listJobs,
  logout,
  type FileInfo,
  type Health,
  type JobStatus,
  type JobSummary,
} from '../lib/runner';
import Toggle from './Toggle';
import type { Player } from '../hooks/usePlayer';
import type { RunJob } from '../hooks/useRunJob';
import FileList from './FileList';
import SaveAsPlaylist from './SaveAsPlaylist';
import SignInForm from './SignInForm';
import { serverStorage } from '../lib/playlistStore';
import { usePlaylists } from '../hooks/usePlaylists';
import { button } from './ui';
import { loadUseCookies, saveUseCookies } from '../lib/cookiesPref';

const STATUS_STYLE: Record<JobStatus, string> = {
  running: 'text-yellow-400',
  done: 'text-green-400',
  failed: 'text-red-400',
  cancelled: 'text-slate-400',
};
const STATUS_TEXT: Record<JobStatus, string> = { running: 'Downloading', done: 'Done', failed: 'Failed', cancelled: 'Cancelled' };

/** Folded rows at the foot of the card, like Locations in the copy view. */
const ROW = 'border-t border-white/10 text-left';
const SUMMARY =
  'flex items-center gap-3 px-5 sm:px-8 py-4 text-sm cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400';
const CHEVRON = 'w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300';

const OLD_YTDLP_DAYS = 90;

interface Props {
  config: CommandConfig & { keepHistory?: boolean };
  health: Health | null | undefined;
  reload: () => void;
  player: Player;
  /** The run on screen; held by `App` so it survives a visit to another tab. */
  job: RunJob;
  /** What the history keeps about a run started now. */
  record?: () => RunRecord;
  /** A link to start as soon as it is the one in the box, as if "Run here" had been pressed. */
  runRequest?: string | null;
  onRunRequestHandled?: () => void;
}

/** Shown only when the app is served by the container server (GET /api/health succeeds). */
const RunPanel: React.FC<Props> = ({ config, health, reload, player, job, record, runRequest, onRunRequestHandled }) => {
  const { jobId, status, lines, made, error } = job;
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [past, setPast] = useState<JobSummary[]>([]);
  const [useCookies, setUseCookies] = useState(loadUseCookies);
  const chooseCookies = (on: boolean) => {
    setUseCookies(on);
    saveUseCookies(on);
  };
  // The link and options the user was warned about; a different link or option set is a new question.
  const [warnedKey, setWarnedKey] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const startedRef = useRef<string | null>(null);
  const runButtonRef = useRef<HTMLButtonElement>(null);
  const playlists = usePlaylists(health?.loggedIn ? serverStorage : null);

  const refresh = () => {
    listFiles().then(setFiles);
    listJobs().then(setPast);
  };

  /** Move a file to the trash, then show it gone: in the list, in playlists and in the queue. */
  const trash = async (path: string): Promise<string | null> => {
    try {
      await deleteFile(path);
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not delete the file';
    }
    const index = player.queue.tracks.findIndex((t) => t.file === path);
    if (index >= 0) player.remove(index);
    setFiles((f) => f.filter((x) => x.path !== path));
    playlists.reload();
    return null;
  };

  // Once signed in (or when no sign-in is needed), load the file list and past runs; close the log stream on unmount.
  const ready = Boolean(health?.loggedIn);
  useEffect(() => {
    if (ready) refresh();
  }, [ready]);
  // When the run ends, reload the file list and past runs while this panel is on screen.
  const { onEnd } = job;
  useEffect(() => {
    onEnd(refresh);
    return () => onEnd(null);
  }, [onEnd]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [lines]);

  const requestKey = JSON.stringify([config.url, config.playlistMode, config.playlistItems, config.stripUrlParams]);
  const confirmPlaylist = warnedKey === requestKey;

  useEffect(() => {
    if (!runRequest) {
      startedRef.current = null;
      return;
    }
    if (!ready || config.url !== runRequest || startedRef.current === runRequest) return;
    startedRef.current = runRequest;
    onRunRequestHandled?.();
    panelRef.current?.scrollIntoView?.({ block: 'nearest' });
    // Press the button itself, so a requested run asks about playlists exactly like a click does.
    runButtonRef.current?.click();
  }, [runRequest, ready, config.url, onRunRequestHandled]);

  if (!health) return null;

  if (health.authRequired && !health.loggedIn) return <SignInForm title="Sign in to run downloads in the container" reload={reload} />;

  const run = async () => {
    setWarnedKey(null);
    await job.start(config, useCookies && Boolean(health.cookiesFile), record?.());
  };

  const onRunClick = () => {
    if (!confirmPlaylist && looksLikePlaylist(config.url, config)) return setWarnedKey(requestKey);
    void run();
  };

  const showPast = (j: JobSummary) => job.open(j);

  const running = status === 'running';
  const stage = running ? runStage(lines) : null;
  const age = ytDlpAgeDays(health.ytDlp ?? null);
  const folder = health.hostDownloadDir ?? health.downloadDir;
  const empty = !config.url.trim();
  const kept = status === 'done' ? keptFiles(lines, made) : [];
  const nothingNew = kept.length > 0 && kept.length === made.length;
  const downloadAgain = () => void job.again?.();
  // The files of the run on screen come first: one that was there before keeps its old date, so it would be far down.
  const ofRun = new Set(made);
  const listed = [...files.filter((f) => ofRun.has(f.path)), ...files.filter((f) => !ofRun.has(f.path))];
  return (
    <>
      <div ref={panelRef} className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
        <div className="px-5 sm:px-8 py-8 sm:py-10 text-center">
          {running ? (
            <div className="mx-auto max-w-md">
              <progress
                value={stage?.percent}
                max={100}
                aria-label="Download progress"
                className="block w-full h-1.5 overflow-hidden rounded-full appearance-none [&::-webkit-progress-bar]:bg-white/10 [&::-webkit-progress-value]:bg-emerald-400 [&::-webkit-progress-value]:transition-all [&::-moz-progress-bar]:bg-emerald-400"
              />
              <p className="mt-3 text-sm tabular-nums text-slate-300">
                {stage
                  ? [
                      stage.label,
                      stage.percent !== undefined && `${stage.percent.toFixed(0)}%`,
                      stage.speed,
                      stage.eta && `${stage.eta} left`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Starting...'}
              </p>
              <button onClick={() => jobId && cancelJob(jobId)} className={`mt-6 ${button('secondary', 'md')}`}>
                <HiStop className="w-4 h-4" /> Cancel
              </button>
            </div>
          ) : (
            <>
              <button
                ref={runButtonRef}
                onClick={onRunClick}
                disabled={empty}
                className={`w-full sm:w-auto sm:min-w-64 ${button('primary', 'lg')}`}
              >
                <HiArrowDownTray aria-hidden="true" className="w-5 h-5" />
                {confirmPlaylist ? 'Download the whole playlist' : 'Start download'}
              </button>
              <p role="status" className="mt-5 text-sm text-slate-400">
                {status === 'failed' ? (
                  <>
                    <span className={STATUS_STYLE.failed}>Failed.</span> The log below says why.
                  </>
                ) : status === 'cancelled' ? (
                  'Cancelled.'
                ) : nothingNew ? (
                  <>
                    <span className={STATUS_STYLE.done}>Already downloaded.</span>{' '}
                    {made.length === 1 ? 'The file you have was kept. It is' : 'The files you have were kept. They are'} at the top of the
                    list below.
                  </>
                ) : (
                  <>
                    {status === 'done' ? (
                      <span className={STATUS_STYLE.done}>Done. Saved to </span>
                    ) : empty ? (
                      'Paste a link above to download it. Saves to '
                    ) : (
                      'Saves to '
                    )}
                    <span className="font-mono text-slate-300 break-all">{folder}</span>
                  </>
                )}
              </p>
            </>
          )}
          {!running && kept.length > 0 && (
            <div className="mx-auto mt-3 max-w-lg text-sm text-slate-300">
              {!nothingNew && (
                <p className="mb-1 text-slate-400">
                  {kept.length} of {made.length} were already downloaded, so they were skipped:
                </p>
              )}
              <ul className="max-h-32 overflow-auto panel-scroll">
                {kept.map((path) => (
                  <li key={path} dir="auto" className="font-mono text-xs break-all">
                    {path}
                  </li>
                ))}
              </ul>
              {job.again && (
                <button onClick={downloadAgain} className={`mt-3 ${button('secondary', 'md')}`}>
                  {made.length === 1 ? 'Download again and replace the file' : 'Download all again and replace the files'}
                </button>
              )}
            </div>
          )}
          {confirmPlaylist && (
            <p role="alert" className="mx-auto mt-4 max-w-lg text-sm text-amber-300">
              This link looks like a playlist, so every item in it will be downloaded. To limit it, choose "Only this video" or enter
              playlist items under Options, or press the button again to continue.
            </p>
          )}
          {error && (
            <p role="alert" className="mx-auto mt-4 max-w-lg text-sm text-red-400">
              {error}
            </p>
          )}
          {status === 'failed' && needsLoginHint(lines) && (
            <p role="alert" className="mx-auto mt-4 max-w-lg text-sm text-amber-300">
              {health.cookiesFile
                ? 'YouTube says this video is unavailable. If you can play it in your browser, turn on "Use cookies.txt" and try again; the cookies may need re-exporting.'
                : 'YouTube says this video is unavailable. If you can play it in your browser, it probably needs your login: export cookies.txt from a signed-in private window and save it as cookies/cookies.txt next to compose.yaml, then try again.'}
            </p>
          )}
          {age !== null && age > OLD_YTDLP_DAYS && (
            <p className="mx-auto mt-4 max-w-lg text-xs text-amber-300">
              This yt-dlp is {age} days old. Sites change often, so downloads may fail. Update it with{' '}
              <code className="font-mono">npm run docker:update</code>.
            </p>
          )}
          {playlists.available && made.length > 1 && (
            <div className="mx-auto max-w-md text-left">
              <SaveAsPlaylist key={jobId} files={made} store={playlists} />
            </div>
          )}
        </div>

        {health.cookiesFile && (
          <div className="border-t border-white/10 px-5 sm:px-8">
            <Toggle checked={useCookies} onChange={chooseCookies} label="Use cookies.txt" description="For videos that need a login" />
          </div>
        )}
        {lines.length > 0 && (
          <details key={`${jobId}-${status}`} open={status === 'failed'} className={`${ROW} group/log`}>
            <summary className={SUMMARY}>
              <span className="font-medium text-slate-200">Log</span>
              <span className="ml-auto text-slate-400">{lines.length} lines</span>
              <HiChevronRight aria-hidden="true" className={`${CHEVRON} group-open/log:rotate-90`} />
            </summary>
            <pre
              role="log"
              aria-live="polite"
              ref={logRef}
              className="mx-5 sm:mx-8 mb-5 max-h-72 overflow-auto panel-scroll rounded-xl bg-black/30 p-3 text-xs font-mono text-slate-300 whitespace-pre-wrap break-all"
            >
              {lines.join('\n')}
            </pre>
          </details>
        )}
        {past.length > 0 && (
          <details className={`${ROW} group/past`}>
            <summary className={SUMMARY}>
              <span className="font-medium text-slate-200">Past runs</span>
              <span className="ml-auto text-slate-400">{past.length}</span>
              <HiChevronRight aria-hidden="true" className={`${CHEVRON} group-open/past:rotate-90`} />
            </summary>
            <ul className="px-5 sm:px-8 pb-4 max-h-60 overflow-auto panel-scroll divide-y divide-white/10">
              {past.map((j) => (
                <li key={j.id} className="flex items-center gap-3 py-2 text-xs">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-slate-200" title={j.url}>
                      {j.url}
                    </span>
                    <span className="text-slate-400">
                      <span className={STATUS_STYLE[j.status]}>{STATUS_TEXT[j.status]}</span> · {new Date(j.startedAt).toLocaleString()}
                    </span>
                  </span>
                  <button onClick={() => showPast(j)} className={`shrink-0 ${button('quiet')}`}>
                    View log
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className={`${ROW} flex flex-wrap items-center gap-x-3 gap-y-1 px-5 sm:px-8 py-3 text-xs text-slate-500`}>
          <span>{health.ytDlp ? `yt-dlp ${health.ytDlp}` : 'yt-dlp version unknown'}</span>
          {health.authRequired && (
            <button
              onClick={() =>
                logout().then(() => {
                  player.close();
                  reload();
                })
              }
              className="ml-auto underline decoration-dotted hover:text-slate-200 cursor-pointer"
            >
              Sign out
            </button>
          )}
        </div>
      </div>

      {files.length > 0 && (
        <section aria-labelledby="downloads-heading" className="mt-10 text-left">
          <h2 id="downloads-heading" className="mb-3 px-1 text-lg font-semibold text-sky-400">
            Downloads <span className="font-normal text-slate-400">{files.length}</span>
          </h2>
          <FileList files={listed} player={player} playlists={playlists} onDelete={trash} />
        </section>
      )}
    </>
  );
};

export default RunPanel;
