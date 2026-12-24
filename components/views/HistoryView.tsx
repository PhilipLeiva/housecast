import React, { useEffect, useState } from 'react';
import type { ShownPlugin } from '../../hooks/usePluginPage';
import { forgetUploads, getUploads, type Health } from '../../lib/runner';
import type { HistorySource } from '../../lib/pagePlugin';
import type { UploadEntry } from '../../lib/uploads';
import Group from '../Group';
import HistoryPanel from '../HistoryPanel';
import { uploadSource } from '../UploadHistory';
import { CELL } from '../ui';

interface Props {
  health: Health | null | undefined;
  keepUploads: boolean;
  /** Changes when an uploaded file has arrived. */
  arrived: number;
  onShowFiles: (paths: string[]) => void;
  /** Always the same ones: each may add its own kind of entries. */
  plugins: Pick<ShownPlugin, 'id' | 'useHistory'>[];
}

const HistoryView: React.FC<Props> = ({ health, keepUploads, arrived, onShowFiles, plugins }) => {
  const server = Boolean(health?.ok && health.loggedIn);
  // eslint-disable-next-line react-hooks/rules-of-hooks -- always the same plugins, in the same order
  const fromPlugins = plugins.flatMap(({ useHistory }): HistorySource[] => (useHistory ? [useHistory()] : []));
  const [uploads, setUploads] = useState<UploadEntry[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!server) return;
    let live = true;
    getUploads().then(
      (info) => live && setUploads(info.entries),
      (e: unknown) => live && setError(e instanceof Error ? e.message : 'Could not read the uploads'),
    );
    return () => {
      live = false;
    };
  }, [server, arrived]);
  const forget = (batch?: string) =>
    void forgetUploads(batch).then(
      (info) => {
        setError('');
        setUploads(info.entries);
      },
      (e: unknown) => setError(e instanceof Error ? e.message : 'Could not change the history'),
    );
  if (health === undefined || (health && !health.loggedIn))
    return (
      <div className="view-enter">
        <Group title="History">
          <p className={`${CELL} text-sm text-slate-300`}>{health ? 'Sign in on the main page to see your history.' : 'Loading…'}</p>
        </Group>
      </div>
    );
  const own = server ? [uploadSource({ entries: uploads, keep: keepUploads, error, onShow: onShowFiles, onForget: forget })] : [];
  return (
    <div className="view-enter space-y-8">
      <HistoryPanel sources={[...own, ...fromPlugins]} where={server ? 'container' : 'browser'} />
    </div>
  );
};

export default HistoryView;
