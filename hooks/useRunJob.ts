import { useCallback, useEffect, useRef, useState } from 'react';
import type { CommandConfig } from '../types';
import type { RunRecord } from '../lib/history';
import { getJob, startJob, type JobStatus, type JobSummary } from '../lib/runner';

/** The newest lines of a log kept on screen. */
const MAX_LINES = 2000;

export interface RunJob {
  jobId: string | null;
  status: JobStatus | null;
  lines: string[];
  /** Media files of the run on screen, once it has ended. */
  made: string[];
  error: string | null;
  /** Start a run. Resolves true once the container accepted it. */
  start: (config: CommandConfig & { keepHistory?: boolean }, useCookies: boolean, record?: RunRecord) => Promise<boolean>;
  /** Start the run on screen over, downloading what was skipped; null for a run that was not started here. */
  again: (() => Promise<boolean>) | null;
  /** Show an earlier run, and follow it if it is still going. */
  open: (job: JobSummary) => Promise<void>;
  /** The panel on screen says what to do when a run ends (reload its past runs); null when none is. */
  onEnd: (fn: (() => void) | null) => void;
}

/**
 * The run on screen, its log and its status. Held by `App` rather than the Download tab, so that a download
 * goes on being followed while you look at another tab and is still there when you come back.
 */
export const useRunJob = (): RunJob => {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [made, setMade] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<{
    config: CommandConfig & { keepHistory?: boolean };
    useCookies: boolean;
    record?: RunRecord;
  } | null>(null);
  const sourceRef = useRef<EventSource | null>(null);
  const endRef = useRef<(() => void) | null>(null);

  useEffect(() => () => sourceRef.current?.close(), []);

  const attach = useCallback((id: string) => {
    sourceRef.current?.close();
    const es = new EventSource(`/api/jobs/${id}/events`);
    sourceRef.current = es;
    es.addEventListener('line', (e) => setLines((prev) => [...prev.slice(1 - MAX_LINES), JSON.parse((e as MessageEvent).data)]));
    es.addEventListener('end', (e) => {
      const end = JSON.parse((e as MessageEvent).data);
      setStatus(end.status);
      setMade(end.files ?? []);
      es.close();
      endRef.current?.();
    });
    es.onerror = () => {
      es.close();
      setStatus((s) => (s === 'running' ? 'failed' : s));
    };
  }, []);

  const start = useCallback(
    async (config: CommandConfig & { keepHistory?: boolean }, useCookies: boolean, record?: RunRecord, again = false) => {
      setError(null);
      setAsked(null);
      setLines([]);
      setMade([]);
      try {
        const { id } = await startJob(config, useCookies, again, record);
        setAsked({ config, useCookies, record });
        setJobId(id);
        setStatus('running');
        attach(id);
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to start');
        return false;
      }
    },
    [attach],
  );

  const open = useCallback(
    async (j: JobSummary) => {
      sourceRef.current?.close();
      setAsked(null);
      setJobId(j.id);
      setStatus(j.status);
      setError(null);
      const job = await getJob(j.id);
      setLines(job.lines);
      setMade(job.files);
      if (j.status === 'running') attach(j.id);
    },
    [attach],
  );

  const onEnd = useCallback((fn: (() => void) | null) => {
    endRef.current = fn;
  }, []);

  const again = asked ? () => start(asked.config, asked.useCookies, asked.record, true) : null;

  return { jobId, status, lines, made, error, start, again, open, onEnd };
};
