import { useCallback, useEffect, useRef, useState } from 'react';
import type { PartyCommand, PartyStatus } from '../lib/party';
import { getParty, sendParty } from '../lib/runner';

const POLL_MS = 3000;

/** The listeners' chat and requests, refreshed while the page is open (not while `active` is false). `onAdded` runs when a request became a file. */
export const useParty = (onAdded: () => void, active = true) => {
  const [status, setStatus] = useState<PartyStatus | null>(null);
  const [error, setError] = useState('');
  const added = useRef<number | null>(null);

  const show = useCallback(
    (next: PartyStatus) => {
      setStatus(next);
      const count = next.requests.filter((r) => r.state === 'added').length;
      if (added.current !== null && count > added.current) onAdded();
      added.current = count;
    },
    [onAdded],
  );

  useEffect(() => {
    if (!active) return;
    const load = () => getParty().then(show, () => undefined);
    void load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [show, active]);

  const send = useCallback(
    async (command: PartyCommand): Promise<boolean> => {
      try {
        show(await sendParty(command));
        setError('');
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not reach the server');
        return false;
      }
    },
    [show],
  );

  return { status, error, send };
};

export type PartyRoom = ReturnType<typeof useParty>;
