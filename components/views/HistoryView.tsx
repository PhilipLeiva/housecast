import React, { useEffect, useState } from 'react';
import { useHistory } from '../../hooks/useHistory';
import type { HistoryEntry } from '../../lib/history';
import { forgetUploads, getUploads, type Health } from '../../lib/runner';
import type { UploadEntry } from '../../lib/uploads';
import Group from '../Group';
import HistoryPanel from '../HistoryPanel';
import RefreshCookies from '../RefreshCookies';
import { CELL } from '../ui';

interface Props {
  health: Health | null | undefined;
  keep: boolean;
  keepUploads: boolean;
  /** Changes when an uploaded file has arrived. */
  arrived: number;
  onShowFiles: (paths: string[]) => void;
  onUse: (entry: HistoryEntry) => void;
  onRun?: (entry: HistoryEntry) => void;
}

const HistoryView: React.FC<Props> = ({ health, keep, keepUploads, arrived, onShowFiles, onUse, onRun }) => {
  const server = Boolean(health?.ok && health.loggedIn);
  const { history, error, pin, remove, clear } = useHistory(server, keep);
  const [uploads, setUploads] = useState<UploadEntry[]>([]);
  const [uploadError, setUploadError] = useState('');
  useEffect(() => {
    if (!server) return;
    let live = true;
    getUploads().then(
      (info) => live && setUploads(info.entries),
      (e: unknown) => live && setUploadError(e instanceof Error ? e.message : 'Could not read the uploads'),
    );
    return () => {
      live = false;
    };
  }, [server, arrived]);
  const forget = (batch?: string) =>
    forgetUploads(batch).then(
      (info) => {
        setUploadError('');
        setUploads(info.entries);
      },
      (e: unknown) => setUploadError(e instanceof Error ? e.message : 'Could not change the history'),
    );
  if (health === undefined || (health && !health.loggedIn))
    return (
      <div className="view-enter">
        <Group title="History">
          <p className={`${CELL} text-sm text-slate-300`}>{health ? 'Sign in on the main page to see your history.' : 'Loading…'}</p>
        </Group>
      </div>
    );
  // A link whose last try hit the sign-in wall: the cookies are the usual reason.
  const blocked = history.some((e) => {
    const last = e.attempts?.[0];
    return last?.status === 'failed' && /not a bot|cookies/i.test(last.error ?? '');
  });
  return (
    <div className="view-enter space-y-8">
      {server && health?.plugins?.download?.cookiesFile && health.plugins.download.cookieRefresh && blocked && (
        <Group title="Sign-in" footer="A download was turned away. Refresh the cookies from Firefox on your PC, then run it again.">
          <div className={CELL}>
            <RefreshCookies />
          </div>
        </Group>
      )}
      <HistoryPanel
        history={history}
        where={server ? 'container' : 'browser'}
        keep={keep}
        error={error || uploadError}
        uploads={server ? { entries: uploads, keep: keepUploads, onShow: onShowFiles, onForget: forget } : undefined}
        onUse={onUse}
        onRun={onRun}
        onPin={pin}
        onRemove={remove}
        onClear={clear}
      />
    </div>
  );
};

export default HistoryView;
