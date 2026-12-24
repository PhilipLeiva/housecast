import React, { useCallback, useState } from 'react';
import { HiChevronRight } from 'react-icons/hi2';
import { getCookieView, type CookieView } from '../lib/runner';
import RefreshCookies from './RefreshCookies';
import { button, FOLD_SUMMARY } from './ui';

/** A file older than this is probably not being refreshed. */
const STALE_HOURS = 12;

export const ago = (iso: string, now = Date.now()): string => {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 90) return 'just now';
  const m = Math.round(s / 60);
  if (m < 90) return `${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hours ago`;
  return `${Math.round(h / 24)} days ago`;
};

const expiry = (expires: number, now: number) =>
  expires === 0
    ? { text: 'when the browser closes', expired: false }
    : { text: new Date(expires * 1000).toLocaleString(), expired: expires * 1000 < now };

/**
 * Shows what the container reads from cookies.txt, read-only, so a refresh can be checked by eye:
 * when the file was written, which sites and cookies it has, and when each runs out. Values are cut by the server.
 */
const CookieFile: React.FC<{ canRefresh?: boolean }> = ({ canRefresh }) => {
  const [view, setView] = useState<CookieView | null>(null);
  // When the file was read: the clock is read here, not while drawing.
  const [now, setNow] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setView(await getCookieView());
      setNow(Date.now());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);

  const stale = view?.modified ? now - Date.parse(view.modified) > STALE_HOURS * 3_600_000 : false;
  const sites = view ? new Set(view.cookies.map((c) => c.domain.replace(/^\./, ''))).size : 0;
  const expired = view ? view.cookies.filter((c) => expiry(c.expires, now).expired).length : 0;

  return (
    <details
      className="group/cookies"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open && !view && !busy) void load();
      }}
    >
      <summary className={FOLD_SUMMARY}>
        <span className="font-medium text-slate-200">Cookie file the container uses</span>
        <span className={`ml-auto min-w-0 truncate ${stale ? 'text-amber-400' : 'text-slate-400'}`}>
          {view?.modified ? `Updated ${ago(view.modified, now)}` : 'Check'}
        </span>
        <HiChevronRight
          aria-hidden="true"
          className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/cookies:rotate-90"
        />
      </summary>
      <div className="px-5 sm:px-8 pb-4 text-xs text-slate-400">
        <p>
          This is what Run here and Show title and length read from <span className="font-mono">cookies.txt</span>. Values are hidden: only the first
          characters are shown, so you can tell a refresh changed them.
        </p>
        {canRefresh && (
          <div className="mt-3">
            <RefreshCookies onRefreshed={() => void load()} />
          </div>
        )}
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={() => void load()} disabled={busy} className={button()}>
            {busy ? 'Reading…' : 'Reload'}
          </button>
          {view?.present && view.modified && (
            <span role="status" className={stale ? 'text-amber-400' : 'text-emerald-300'}>
              Written {new Date(view.modified).toLocaleString()} ({ago(view.modified, now)})
              {stale && `, more than ${STALE_HOURS} hours old: is the refresh task running?`}
            </span>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-red-400">
            {error}
          </p>
        )}
        {view && !view.present && <p className="mt-3 text-amber-400">No file at {view.path || 'the cookies path'}.</p>}
        {view?.present && (
          <>
            <p className="mt-3 text-slate-300">
              {view.cookies.length} cookies for {sites} {sites === 1 ? 'site' : 'sites'}, {view.size} bytes
              {expired > 0 && <span className="text-amber-400">, {expired} already expired</span>}
              {view.skipped > 0 && <span className="text-amber-400">, {view.skipped} lines not understood</span>}.
            </p>
            <div className="mt-2 max-h-80 overflow-auto rounded-xl border border-white/10">
              <table className="w-full min-w-[36rem] text-left font-mono">
                <thead className="sticky top-0 bg-slate-900 text-slate-400">
                  <tr>
                    <th className="px-3 py-2 font-medium">Site</th>
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Value</th>
                    <th className="px-3 py-2 font-medium">Runs out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {view.cookies.map((c, i) => {
                    const x = expiry(c.expires, now);
                    return (
                      <tr key={`${c.domain}|${c.name}|${i}`}>
                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-300">{c.domain}</td>
                        <td className="px-3 py-1.5 whitespace-nowrap text-slate-200">{c.name}</td>
                        <td className="px-3 py-1.5 whitespace-nowrap">
                          {c.preview} <span className="text-slate-500">({c.length})</span>
                        </td>
                        <td className={`px-3 py-1.5 ${x.expired ? 'text-amber-400' : ''}`}>{x.expired ? `${x.text} (expired)` : x.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </details>
  );
};

export default CookieFile;
