import React, { useEffect, useRef, useState } from 'react';
import { askCookieRefresh, getCookieRefresh } from '../lib/runner';
import { button } from './ui';

const POLL_MS = 1000;
const GIVE_UP_MS = 120_000;

/** Asks the PC to rewrite cookies.txt from Firefox, and says how it went. */
const RefreshCookies: React.FC<{ onRefreshed?: () => void }> = ({ onRefreshed }) => {
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const refresh = async () => {
    setState({ busy: true });
    try {
      const id = await askCookieRefresh();
      const until = Date.now() + GIVE_UP_MS;
      while (live.current && Date.now() < until) {
        await new Promise((done) => setTimeout(done, POLL_MS));
        const result = await getCookieRefresh();
        if (result?.id !== id) continue;
        if (!live.current) return;
        setState({
          busy: false,
          ok: result.ok,
          message: result.ok ? 'Cookies refreshed. Try the download again.' : result.message,
        });
        if (result.ok) onRefreshed?.();
        return;
      }
      if (live.current) setState({ busy: false, ok: false, message: 'Your PC did not answer in time.' });
    } catch (e) {
      if (live.current) setState({ busy: false, ok: false, message: (e as Error).message });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => void refresh()} disabled={state.busy} className={button()}>
        {state.busy ? 'Refreshing…' : 'Refresh cookies'}
      </button>
      <span role="status" className={`min-w-0 text-xs ${state.ok ? 'text-emerald-300' : 'text-amber-300'}`}>
        {state.message}
      </span>
    </div>
  );
};

export default RefreshCookies;
