// Look up tags for many tracks, one after another, then write the ones that were approved. Held by the app, so a run
// goes on while other tabs are open.
import { useRef, useState } from 'react';
import { changesFrom, isComplete, sureMatch } from '../lib/batch';
import { getMediaInfo, lookupTags, saveTags } from '../lib/runner';
import type { Tags } from '../lib/tags';

/**
 * Time between two lookups. The server takes 15 a minute, shared with the Details panel, and Apple about 20 searches.
 * `busy` is how long to wait when the server says there were too many. Tests shorten both.
 */
export const pace = { gap: 4500, busy: 15_000 };
const BUSY_TRIES = 5;

export interface Found {
  path: string;
  /** The file's tags when it was looked up. */
  tags: Tags;
  match: Tags;
  source: string;
}

export interface Problem {
  path: string;
  reason: string;
}

interface State {
  phase: 'idle' | 'looking' | 'review' | 'saving' | 'saved';
  total: number;
  done: number;
  found: Found[];
  /** No match that was sure enough, or the lookup failed. */
  unsure: Problem[];
  /** Left alone because they had album, year and genre. */
  skipped: number;
  saved: number;
  failed: Problem[];
}

const IDLE: State = { phase: 'idle', total: 0, done: 0, found: [], unsure: [], skipped: 0, saved: 0, failed: [] };

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

export const useBatchLookup = () => {
  const [state, setState] = useState<State>(IDLE);
  /** Goes up to end the run in progress: Stop and Close. */
  const run = useRef(0);
  const wake = useRef<() => void>(undefined);
  const sleep = (ms: number) =>
    new Promise<void>((ok) => {
      const timer = setTimeout(ok, ms);
      wake.current = () => {
        clearTimeout(timer);
        ok();
      };
    });

  const start = async (paths: string[], skipComplete: boolean) => {
    const mine = ++run.current;
    const stopped = () => run.current !== mine;
    setState({ ...IDLE, phase: 'looking', total: paths.length });
    let asked = 0;
    for (const path of paths) {
      try {
        const { tags } = await getMediaInfo(path);
        if (stopped()) return;
        if (skipComplete && isComplete(path, tags)) {
          setState((s) => ({ ...s, done: s.done + 1, skipped: s.skipped + 1 }));
          continue;
        }
        const title = (tags.title ?? path.replace(/^.*\//, '').replace(/\.[^.]+$/, '')).trim();
        if (asked) await sleep(Math.max(0, asked + pace.gap - Date.now()));
        let result;
        for (let tries = 1; !result; tries++) {
          if (stopped()) return;
          asked = Date.now();
          try {
            result = await lookupTags((tags.artist ?? '').trim(), title);
          } catch (e) {
            if (tries >= BUSY_TRIES || !reasonOf(e).startsWith('Too many')) throw e;
            await sleep(pace.busy);
          }
        }
        if (stopped()) return;
        const match = sureMatch(tags, result.candidates);
        const reason = result.unavailable.length ? `No sure match (${result.unavailable.join(', ')} did not answer)` : 'No sure match';
        setState((s) => ({
          ...s,
          done: s.done + 1,
          found: match ? [...s.found, { path, tags, match: match.tags, source: match.source }] : s.found,
          unsure: match ? s.unsure : [...s.unsure, { path, reason }],
        }));
      } catch (e) {
        if (stopped()) return;
        setState((s) => ({ ...s, done: s.done + 1, unsure: [...s.unsure, { path, reason: reasonOf(e) }] }));
      }
    }
    setState((s) => ({ ...s, phase: 'review' }));
  };

  /** End the lookups early and review what there is. */
  const stop = () => {
    run.current++;
    wake.current?.();
    setState((s) => ({ ...s, phase: 'review' }));
  };

  const close = () => {
    run.current++;
    wake.current?.();
    setState(IDLE);
  };

  const save = async (paths: string[], replace: boolean) => {
    const chosen = new Set(paths);
    setState((s) => ({ ...s, phase: 'saving', total: paths.length, done: 0, saved: 0, failed: [] }));
    for (const { path, match } of state.found.filter((f) => chosen.has(f.path))) {
      let problem: string | null = null;
      try {
        // Read again: the file may have been edited since it was looked up.
        const { tags } = await getMediaInfo(path);
        const changes = changesFrom(path, tags, match, replace);
        if (Object.keys(changes).length) await saveTags(path, changes);
      } catch (e) {
        problem = reasonOf(e);
      }
      setState((s) => ({
        ...s,
        done: s.done + 1,
        saved: s.saved + (problem ? 0 : 1),
        failed: problem ? [...s.failed, { path, reason: problem }] : s.failed,
      }));
    }
    setState((s) => ({ ...s, phase: 'saved' }));
  };

  return { ...state, start, stop, close, save };
};

export type BatchLookup = ReturnType<typeof useBatchLookup>;
