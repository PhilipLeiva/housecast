import { useCallback, useEffect, useState } from 'react';
import { getStream, sendStream, type StreamCommand, type StreamStatus } from '../lib/runner';

const POLL_MS = 4000;
/** A skip is answered before the next track is on: look again soon after, once a fade has passed too. */
const SETTLED_MS = 1500;

/** The container's live stream, refreshed while the page is open. While `active` is false it is not refreshed but keeps what it had. */
export const useStation = (ready: boolean, active = true) => {
  const [status, setStatus] = useState<StreamStatus | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || !active) return;
    const load = () => getStream().then(setStatus, () => undefined);
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [ready, active]);

  const send = useCallback(async (command: StreamCommand) => {
    try {
      setStatus(await sendStream(command));
      setError('');
      if (command.action === 'skip' || command.action === 'jump' || command.action === 'start')
        setTimeout(() => void getStream().then(setStatus, () => undefined), SETTLED_MS);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the server');
    }
  }, []);

  return { status: ready ? status : null, error, send };
};

export type Station = ReturnType<typeof useStation>;
