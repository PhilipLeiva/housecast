import { useCallback, useEffect, useRef, useState } from 'react';
import { getUploads, sendUpload } from '../lib/runner';
import { cleanName, fileSize, type UploadStatus } from '../lib/uploads';

/** Files on their way at the same time. */
const AT_ONCE = 2;

export interface Upload {
  id: number;
  name: string;
  size: number;
  /** `checking`: everything has arrived, and the container looks at the file. */
  state: 'waiting' | 'sending' | 'checking' | UploadStatus;
  sent: number;
  path?: string;
  reason?: string;
  /** It is the file that will not do: no use in trying again. */
  final?: boolean;
}

interface Job {
  file: File;
  batch: string;
}

export interface Uploads {
  items: Upload[];
  /** Files are waiting or on their way. */
  active: boolean;
  /** How many files have arrived so far: changes when the library has a new one. */
  arrived: number;
  add: (files: File[]) => void;
  /** Send a file again that failed or was cancelled. */
  retry: (id: number) => void;
  cancel: (id: number) => void;
  cancelAll: () => void;
  /** Empty the list once everything has ended. */
  dismiss: () => void;
}

const isOver = (u: Upload) => !['waiting', 'sending', 'checking'].includes(u.state);
// `crypto.randomUUID` is missing on a plain http address other than localhost.
const newBatch = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Sends files into the container's library, two at a time. Held by `App`, so it goes on while other tabs are open. */
export const useUploads = (keep: boolean): Uploads => {
  const [items, setItems] = useState<Upload[]>([]);
  const [arrived, setArrived] = useState(0);
  const jobs = useRef(new Map<number, Job>());
  const running = useRef(new Map<number, () => void>());
  const lastId = useRef(0);
  const keeping = useRef(keep);
  useEffect(() => {
    keeping.current = keep;
  }, [keep]);

  const change = useCallback(
    (id: number, to: Partial<Upload>) => setItems((all) => all.map((u) => (u.id === id ? { ...u, ...to } : u))),
    [],
  );

  // Starts what is waiting whenever there is room.
  useEffect(() => {
    for (const { id, name, size } of items.filter((u) => u.state === 'waiting' && !running.current.has(u.id))) {
      if (running.current.size >= AT_ONCE) break;
      const job = jobs.current.get(id)!;
      const { done, cancel } = sendUpload(job.file, { name, batch: job.batch, keep: keeping.current }, (sent) =>
        change(id, sent >= size ? { state: 'checking', sent: size } : { state: 'sending', sent }),
      );
      running.current.set(id, cancel);
      void done.then((end) => {
        running.current.delete(id);
        if (end.status === 'added' || end.status === 'duplicate') jobs.current.delete(id); // lets go of the file
        if (end.status === 'added') setArrived((n) => n + 1);
        change(id, { state: end.status, path: end.path, reason: end.reason, final: end.final });
      });
      change(id, { state: 'sending' });
    }
  }, [items, change]);

  const active = items.some((u) => !isOver(u));
  useEffect(() => {
    if (!active) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [active]);

  const add = useCallback((files: File[]) => {
    if (!files.length) return;
    const batch = newBatch();
    const added = files.map((file): Upload => {
      const id = ++lastId.current;
      jobs.current.set(id, { file, batch });
      return { id, name: file.name, size: file.size, state: 'waiting', sent: 0 };
    });
    // What can be told here is told at once, rather than after sending it all.
    void getUploads()
      .catch(() => undefined) // sending them says what is wrong
      .then((limits) => {
        let left = limits?.freeBytes ?? Infinity;
        const checked = added.map((u): Upload => {
          const reason = !cleanName(u.name)
            ? 'This type of file cannot be added.'
            : u.size === 0
              ? 'The file is empty.'
              : limits && u.size > limits.maxBytes
                ? `Larger than ${fileSize(limits.maxBytes)}, the most for one file.`
                : u.size > left
                  ? 'Not enough free space on the disk of the library.'
                  : undefined;
          if (reason) return { ...u, state: 'failed', reason, final: true };
          left -= u.size;
          return u;
        });
        setItems((all) => [...(all.every(isOver) ? [] : all), ...checked]);
      });
  }, []);

  const cancel = useCallback(
    (id: number) => {
      const stop = running.current.get(id);
      if (stop) stop();
      else change(id, { state: 'cancelled' });
    },
    [change],
  );
  const cancelAll = useCallback(() => {
    setItems((all) => all.map((u) => (u.state === 'waiting' ? { ...u, state: 'cancelled' } : u)));
    for (const stop of running.current.values()) stop();
  }, []);
  const retry = useCallback((id: number) => change(id, { state: 'waiting', sent: 0, reason: undefined }), [change]);
  const dismiss = useCallback(() => {
    jobs.current.clear();
    setItems([]);
  }, []);
  return { items, active, arrived, add, retry, cancel, cancelAll, dismiss };
};
