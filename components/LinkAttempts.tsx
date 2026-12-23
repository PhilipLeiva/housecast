import React from 'react';
import type { Attempt, AttemptStatus } from '../lib/history';

const STATE: Record<AttemptStatus, [label: string, style: string]> = {
  done: ['Downloaded', 'text-green-400'],
  running: ['Running', 'text-yellow-400'],
  failed: ['Failed', 'text-red-400'],
  cancelled: ['Cancelled', 'text-slate-400'],
};

const reason = (error: string) => (
  <span dir="auto" className="block text-red-300 break-words [overflow-wrap:anywhere]">
    {error}
  </span>
);

/** How the newest run of a link ended, with the reason, and the earlier runs behind a disclosure. */
const LinkAttempts: React.FC<{ attempts: Attempt[] }> = ({ attempts }) => {
  const [latest, ...earlier] = attempts;
  const [label, style] = STATE[latest.status];
  return (
    <div className="mt-1 text-xs text-slate-400">
      <p>
        <span className={style}>{label}</span> · {new Date(latest.at).toLocaleString()}
        {latest.error && reason(latest.error)}
      </p>
      {earlier.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer select-none">
            {earlier.length} earlier {earlier.length === 1 ? 'try' : 'tries'}
          </summary>
          <ul className="mt-1 space-y-1">
            {earlier.map((a) => (
              <li key={a.id} className="rounded-lg bg-black/20 px-3 py-1.5">
                {new Date(a.at).toLocaleString()} · <span className={STATE[a.status][1]}>{STATE[a.status][0]}</span>
                {a.error && reason(a.error)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};

export default LinkAttempts;
