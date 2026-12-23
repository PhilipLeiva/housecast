import React from 'react';
import { useHistory } from '../../hooks/useHistory';
import type { HistoryEntry } from '../../lib/history';
import type { Health } from '../../lib/runner';
import Group from '../Group';
import HistoryPanel from '../HistoryPanel';
import { CELL } from '../ui';

interface Props {
  health: Health | null | undefined;
  keep: boolean;
  onUse: (entry: HistoryEntry) => void;
  onRun?: (entry: HistoryEntry) => void;
}

const HistoryView: React.FC<Props> = ({ health, keep, onUse, onRun }) => {
  const server = Boolean(health?.ok && health.loggedIn);
  const { history, error, pin, remove, clear } = useHistory(server, keep);
  if (health === undefined || (health && !health.loggedIn))
    return (
      <div className="view-enter">
        <Group title="History">
          <p className={`${CELL} text-sm text-slate-300`}>{health ? 'Sign in on the main page to see your history.' : 'Loading…'}</p>
        </Group>
      </div>
    );
  return (
    <div className="view-enter">
      <HistoryPanel
        history={history}
        where={server ? 'container' : 'browser'}
        keep={keep}
        error={error}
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
