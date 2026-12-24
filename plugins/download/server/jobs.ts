// Runs yt-dlp with an argv array (never through a shell).
// Download jobs: starting yt-dlp, keeping its log, retries after YouTube's bot check, cancelling, and a history that survives restarts.
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { argValues, buildYtDlpArgs } from '../lib/args.ts';
import { parseReport, REPORT_FIELDS, type Report } from '../../../lib/library.ts';
import { mediaType } from '../../../lib/media.ts';
import { parseRunRequest, type RunRequest } from './validate.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { DownloadConfig } from './config.ts';
import type { Attempt, AttemptStatus } from '../lib/history.ts';
import { send, readJson, yieldToStream, promoteDownloads } from '../../../server/plugin.ts';

const MAX_LOG_LINES = 5000;
const SAVED_LOG_LINES = 300;
const MAX_JOBS_KEPT = 50;
const KILL_GRACE_MS = 5000;

// YouTube's bot check is intermittent: the same link often works on another try. Retries also ask one
// more player client (web_safari), which gets through noticeably more often than yt-dlp's defaults.
const BOT_CHECK = /confirm you.{1,3}re not a bot/i;
const MAX_ATTEMPTS = 3;
const RETRY_ARGS = ['--extractor-args', 'youtube:player_client=default,web_safari'];
/** What yt-dlp prints for an item its download archive holds: the id, then the title if it got that far. */
const SKIPPED = /^\[download\] ([^\s:]+): (?:.* )?has already been recorded in the archive$/;

export type Status = 'running' | 'done' | 'failed' | 'cancelled';
export interface Job {
  id: string;
  url: string;
  status: Status;
  startedAt: number;
  exitCode: number | null;
  lines: string[];
  /** Media files this run produced, relative to the download folder, in the order they were finished. */
  files: string[];
  child?: ChildProcess;
  cancelRequested?: boolean;
  /** How many times yt-dlp has been started for this job. */
  tries?: number;
  /** Set while waiting to run yt-dlp again. */
  retry?: NodeJS.Timeout;
  /** Private copy of cookies.txt for this run: yt-dlp rewrites the file it is given, and the mounted one is read-only. */
  cookiesCopy?: string;
  listeners: Set<ServerResponse>;
  /** Whether the record of each file may say where it came from. */
  keepSource?: boolean;
  /** Files that were here already, for items of this run that were skipped. */
  had: Set<string>;
  /** The download archive made for this run, and what was in it at the start. */
  skipList?: { file: string; start: Set<string>; keep: boolean };
  /** Called once when the run is over, whatever the outcome. */
  onEnd?: (job: Job) => void;
}

const isStatus = (v: unknown): v is Status => v === 'running' || v === 'done' || v === 'failed' || v === 'cancelled';

/** `onFiles` hears of the files of every run, whatever its outcome, with what yt-dlp says about them. */
export const createJobs = (
  cfg: DownloadConfig,
  {
    history,
    onFiles,
    have,
  }: {
    /** Keeps the runs started from the page, and how they ended. */
    history: {
      started: (url: string, record: unknown, id: string, at: number) => void;
      ended: (id: string, status: AttemptStatus, error?: string) => void;
    };
    onFiles?: (reports: Report[], startedAt: number, keepSource: boolean) => void;
    /** Archive lines of what is here already, each with its file; audio files or video files. */
    have?: (audio: boolean) => Promise<Map<string, string>>;
  },
) => {
  const jobs = new Map<string, Job>();
  // ---- persistence ----
  const jobsFile = cfg.dataDir ? join(cfg.dataDir, 'jobs.json') : '';
  const persist = () => {
    if (!jobsFile) return;
    try {
      mkdirSync(cfg.dataDir, { recursive: true });
      const data = [...jobs.values()].map((j) => ({
        id: j.id,
        url: j.url,
        status: j.status,
        startedAt: j.startedAt,
        exitCode: j.exitCode,
        lines: j.lines.slice(-SAVED_LOG_LINES),
        files: j.files,
        tries: j.tries,
      }));
      writeFileSync(`${jobsFile}.tmp`, JSON.stringify(data));
      renameSync(`${jobsFile}.tmp`, jobsFile);
    } catch (e) {
      console.error('Could not save job history:', (e as Error).message);
    }
  };
  if (jobsFile && existsSync(jobsFile)) {
    try {
      const raw: unknown = JSON.parse(readFileSync(jobsFile, 'utf8'));
      for (const r of Array.isArray(raw) ? raw.slice(-MAX_JOBS_KEPT) : []) {
        if (typeof r?.id !== 'string' || typeof r.url !== 'string' || !isStatus(r.status) || !/^[0-9a-f-]{36}$/.test(r.id)) continue;
        const interrupted = r.status === 'running';
        const lines: string[] = Array.isArray(r.lines) ? r.lines.filter((l: unknown) => typeof l === 'string') : [];
        if (interrupted) lines.push('(interrupted: the server restarted while this was running)');
        jobs.set(r.id, {
          id: r.id,
          url: r.url,
          status: interrupted ? 'failed' : r.status,
          startedAt: Number(r.startedAt) || 0,
          exitCode: typeof r.exitCode === 'number' ? r.exitCode : null,
          lines,
          files: Array.isArray(r.files) ? r.files.filter((f: unknown) => typeof f === 'string') : [],
          tries: Number(r.tries) || undefined,
          had: new Set(),
          listeners: new Set(),
        });
      }
    } catch {
      // Unreadable history: start empty.
    }
  }

  const emit = (job: Job, event: string, data: unknown) => {
    const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const l of job.listeners) l.write(msg);
  };

  const addLine = (job: Job, line: string) => {
    if (!line) return;
    job.lines.push(line);
    if (job.lines.length > MAX_LOG_LINES) job.lines.shift();
    emit(job, 'line', line);
  };

  /** yt-dlp appends each finished file's path here (--print-to-file). */
  const producedList = (id: string) => join(tmpdir(), `dlc-files-${id}`);
  /** The same, with what the site says about each: one JSON object per line. */
  const reportList = (id: string) => join(tmpdir(), `dlc-about-${id}`);
  const linesOf = (file: string): string[] => {
    try {
      return readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
    } catch {
      return []; // nothing was finished
    } finally {
      rmSync(file, { force: true });
    }
  };
  const inLibrary = (path: string) => relative(cfg.downloadDir, resolve(cfg.downloadDir, path)).split(sep).join('/');
  const usable = (path: string) => !path.startsWith('../') && Boolean(mediaType(path));
  /** Before the files are recorded and reported. The list of them is left for `collectFiles`. */
  const tidyFiles = async (job: Job) => {
    let lines: string[];
    try {
      lines = readFileSync(producedList(job.id), 'utf8').split(/\r?\n/).filter(Boolean);
    } catch {
      return; // nothing was finished
    }
    const paths = [...new Set(lines.map(inLibrary).filter(usable))];
    await promoteDownloads(paths.map((path) => join(cfg.downloadDir, path)));
  };

  const collectFiles = (job: Job) => {
    const produced = [...new Set(linesOf(producedList(job.id)).map(inLibrary).filter(usable))];
    job.files = [...new Set([...produced, ...job.had])];
    const about = new Map<string, Report>();
    for (const line of linesOf(reportList(job.id))) {
      const report = parseReport(line);
      if (report) about.set(inLibrary(report.path), report);
    }
    // A file without a usable report still counts as downloaded.
    const reports = produced.map((path) => ({ about: {}, ...about.get(path), path }));
    onFiles?.(reports, job.startedAt, job.keepSource !== false);
  };

  /** Remove the run's download archive; with "archive.txt" on, what yt-dlp added to it goes there first. */
  const closeSkipList = (job: Job) => {
    const list = job.skipList;
    job.skipList = undefined;
    if (!list) return;
    try {
      const added = list.keep ? linesOf(list.file).filter((l) => !list.start.has(l)) : [];
      if (added.length) appendFileSync(join(cfg.downloadDir, 'archive.txt'), `${added.join('\n')}\n`);
    } catch (e) {
      console.error('Could not add to archive.txt:', (e as Error).message);
    }
    rmSync(list.file, { force: true });
  };

  const finish = (job: Job, status: Status, code: number | null) => {
    if (job.status !== 'running') return;
    job.status = status;
    job.exitCode = code;
    job.child = undefined;
    if (job.cookiesCopy) rmSync(job.cookiesCopy, { force: true });
    job.cookiesCopy = undefined;
    closeSkipList(job);
    collectFiles(job);
    history.ended(job.id, status, status === 'failed' ? failureOf(job) : undefined);
    emit(job, 'end', { status, exitCode: code, files: job.files });
    for (const l of job.listeners) l.end();
    job.listeners.clear();
    const finished = [...jobs.values()].filter((j) => j.status !== 'running');
    for (const j of finished.slice(0, Math.max(0, finished.length - MAX_JOBS_KEPT))) jobs.delete(j.id);
    persist();
    job.onEnd?.(job);
  };

  /** Signal yt-dlp and everything it started (ffmpeg, the PyInstaller child): they share a process group. */
  const killGroup = (child: ChildProcess, signal: NodeJS.Signals) => {
    if (child.pid === undefined) return;
    try {
      if (process.platform === 'win32') child.kill(signal);
      else process.kill(-child.pid, signal);
    } catch {
      // Already gone.
    }
  };

  const cancel = (job: Job) => {
    if (job.retry) {
      clearTimeout(job.retry);
      job.retry = undefined;
      finish(job, 'cancelled', null);
      return;
    }
    const child = job.child;
    if (!child) return;
    job.cancelRequested = true;
    killGroup(child, 'SIGTERM');
    setTimeout(() => {
      if (job.child === child) killGroup(child, 'SIGKILL');
    }, KILL_GRACE_MS).unref();
  };

  const running = () => [...jobs.values()].some((j) => j.status === 'running');
  const busy = () => [...jobs.values()].filter((j) => j.status === 'running').length >= cfg.maxRunning;
  /** `here` is what yt-dlp is to skip; without it nothing is (a listener's request needs its file either way). */
  const launch = ({ useCookiesFile, keepSource, again, ...opts }: RunRequest, onEnd?: Job['onEnd'], here?: Map<string, string>): Job => {
    if (useCookiesFile && !(cfg.cookiesFile && existsSync(cfg.cookiesFile))) throw new Error('No cookies file is mounted in the container');
    const id = randomUUID();
    let cookiesCopy: string | undefined;
    if (useCookiesFile) {
      cookiesCopy = join(tmpdir(), `dlc-cookies-${id}.txt`);
      copyFileSync(cfg.cookiesFile, cookiesCopy);
      chmodSync(cookiesCopy, 0o600);
    }
    const report = [
      ...['--print-to-file', 'after_move:filepath', producedList(id)],
      ...['--print-to-file', `after_move:%(.{${REPORT_FIELDS.join(',')}})j`, reportList(id)],
    ];
    let skipList: Job['skipList'];
    const byId = new Map<string, string>();
    if (here?.size && !again && !opts.listFormats) {
      // yt-dlp takes one archive, so the user's own archive.txt goes into the run's when it is on.
      const own = join(cfg.downloadDir, 'archive.txt');
      const kept = opts.useArchive && existsSync(own) ? readFileSync(own, 'utf8').split(/\r?\n/).filter(Boolean) : [];
      const lines = [...kept, ...here.keys()];
      skipList = { file: join(tmpdir(), `dlc-have-${id}`), start: new Set(lines), keep: opts.useArchive === true };
      writeFileSync(skipList.file, `${lines.join('\n')}\n`);
      for (const [line, path] of here) byId.set(line.split(' ')[1], path);
    }
    const extra = skipList ? ['--download-archive', skipList.file] : again ? ['--force-overwrites'] : [];
    const argv = [
      ...cfg.ytDlpPrefix,
      '--newline',
      '--color',
      'never',
      ...report,
      ...argValues(
        buildYtDlpArgs({
          ...opts,
          useArchive: opts.useArchive && !skipList && !again,
          cookiesFile: cookiesCopy,
          ffmpegPath: undefined,
          outputPath: cfg.downloadDir,
          separator: '/',
        }),
      ),
    ];
    argv.splice(argv.lastIndexOf('--'), 0, ...extra);
    // The log shows the command without the parts that are the app's own.
    const hidden = skipList ? [...report, ...extra] : report;
    const job: Job = {
      id,
      url: opts.url,
      status: 'running',
      startedAt: Date.now(),
      exitCode: null,
      lines: [],
      files: [],
      listeners: new Set(),
      cookiesCopy,
      keepSource,
      had: new Set(),
      skipList,
      onEnd,
    };
    jobs.set(job.id, job);
    const run = (attempt: number) => {
      job.retry = undefined;
      job.tries = attempt;
      const end = argv.lastIndexOf('--'); // options must come before the URL separator
      const args = attempt === 1 ? argv : [...argv.slice(0, end), ...RETRY_ARGS, ...argv.slice(end)];
      addLine(
        job,
        `$ ${cfg.ytDlpBin} ${args
          .slice(cfg.ytDlpPrefix.length)
          .filter((a) => !hidden.includes(a))
          .join(' ')}`,
      );
      const child = spawn(cfg.ytDlpBin, args, {
        cwd: cfg.downloadDir,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false,
        detached: process.platform !== 'win32', // own process group, so cancel can stop ffmpeg too
      });
      job.child = yieldToStream(child);
      let blocked = false;
      const read = (line: string) => {
        blocked ||= BOT_CHECK.test(line);
        addLine(job, line);
        const path = byId.get(SKIPPED.exec(line)?.[1] ?? '');
        if (path && !job.had.has(path)) {
          job.had.add(path);
          // Said the way yt-dlp says it of a file with the same name, which the page already understands.
          addLine(job, `[download] ${cfg.downloadDir}/${path} has already been downloaded`);
        }
      };
      for (const stream of [child.stdout, child.stderr]) {
        let tail = '';
        stream.setEncoding('utf8');
        stream.on('data', (chunk: string) => {
          const parts = (tail + chunk).split(/\r?\n|\r/);
          tail = parts.pop() ?? '';
          parts.forEach(read);
        });
        stream.on('end', () => read(tail));
      }
      child.on('error', (err) => {
        addLine(job, `Failed to start: ${err.message}`);
        finish(job, 'failed', null);
      });
      child.on('close', (code, signal) => {
        const end = (status: Status, exit: number | null) => void tidyFiles(job).then(() => finish(job, status, exit));
        if (signal || job.cancelRequested) return end('cancelled', null);
        if (code === 0) return end('done', code);
        if (blocked && job.status === 'running') {
          if (attempt < MAX_ATTEMPTS) {
            job.child = undefined;
            addLine(job, `(YouTube's bot check blocked this try; retrying, ${attempt + 1} of ${MAX_ATTEMPTS})`);
            job.retry = setTimeout(() => run(attempt + 1), cfg.retryDelayMs);
            return;
          }
          const stale = job.lines.some((l) => l.includes('account cookies are no longer valid'));
          addLine(
            job,
            stale
              ? `(Still blocked after ${MAX_ATTEMPTS} tries. The cookies in cookies.txt have expired: press Refresh cookies, then try again.)`
              : `(Still blocked after ${MAX_ATTEMPTS} tries. Try again later, or add or refresh cookies.txt: see the README.)`,
          );
        }
        end('failed', code);
      });
    };
    run(1);
    return job;
  };

  /** Why a run failed: yt-dlp's last error, or else the last thing the log says. */
  const failureOf = (j: Job) => ([...j.lines].reverse().find((l) => l.startsWith('ERROR:')) ?? j.lines.at(-1))?.slice(0, 300);
  const summary = (j: Job) => ({
    id: j.id,
    url: j.url,
    status: j.status,
    startedAt: j.startedAt,
    exitCode: j.exitCode,
    ...(j.status === 'failed' ? { error: failureOf(j) } : {}),
  });

  /** The finished jobs, as attempts for the history. */
  const attempts = (): (Attempt & { url: string })[] =>
    [...jobs.values()].map((j) => ({
      url: j.url,
      id: j.id,
      at: j.startedAt,
      status: j.status,
      ...(j.status === 'failed' ? { error: failureOf(j) } : {}),
    }));

  /** GET /api/jobs: every job, newest first. */
  const handleList = (res: ServerResponse) => send(res, 200, [...jobs.values()].map(summary).reverse());

  /** POST /api/jobs: start a download. */
  const handleStart = async (req: IncomingMessage, res: ServerResponse) => {
    if (!(req.headers['content-type'] ?? '').startsWith('application/json'))
      return send(res, 415, { error: 'Content-Type must be application/json' });
    if (busy()) return send(res, 429, { error: 'Too many running jobs' });
    let body: unknown;
    try {
      body = await readJson(req);
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
    try {
      const run = parseRunRequest(body); // throws on invalid input
      const here = run.again ? undefined : await have?.(run.isAudioOnly);
      if (busy()) return send(res, 429, { error: 'Too many running jobs' });
      const job = launch(run, undefined, here);
      // Left out by the page when "Keep history" is off.
      const record = (body as { record?: unknown }).record;
      if (record) history.started(job.url, record, job.id, job.startedAt);
      return send(res, 201, summary(job));
    } catch (e) {
      return send(res, 400, { error: (e as Error).message });
    }
  };

  /** /api/jobs/<id> (GET the job, DELETE cancels it) and /api/jobs/<id>/events (GET the log as a stream). False: not a job path. */
  const handleOne = (req: IncomingMessage, res: ServerResponse, path: string): boolean => {
    const m = path.match(/^\/api\/jobs\/([0-9a-f-]{36})(\/events)?$/);
    if (!m) return false;
    const job = jobs.get(m[1]);
    if (!job) {
      send(res, 404, { error: 'Unknown job' });
      return true;
    }
    const method = req.method ?? 'GET';
    if (m[2] && method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      for (const l of job.lines) res.write(`event: line\ndata: ${JSON.stringify(l)}\n\n`);
      if (job.status !== 'running') {
        res.write(`event: end\ndata: ${JSON.stringify({ status: job.status, exitCode: job.exitCode, files: job.files })}\n\n`);
        res.end();
        return true;
      }
      job.listeners.add(res);
      req.on('close', () => job.listeners.delete(res));
      return true;
    }
    if (!m[2] && method === 'GET') {
      send(res, 200, { ...summary(job), lines: job.lines, files: job.files });
      return true;
    }
    if (!m[2] && method === 'DELETE') {
      cancel(job);
      send(res, 202, summary(job));
      return true;
    }
    return false;
  };

  /** Stop everything that is running, when the server shuts down. */
  const stopAll = () => {
    for (const j of jobs.values()) {
      clearTimeout(j.retry);
      if (j.child) killGroup(j.child, 'SIGTERM');
    }
  };

  return { jobs, attempts, launch, busy, running, handleList, handleStart, handleOne, stopAll };
};

export type JobRunner = ReturnType<typeof createJobs>;
