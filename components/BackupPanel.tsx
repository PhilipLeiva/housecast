import React, { useState } from 'react';
import { backUpNow } from '../lib/runner';
import Message from './Message';
import { button, CELL } from './ui';

/** Settings section for the container's "Back up now". */
const BackupPanel: React.FC<{ folder: string | null; exportText: () => string }> = ({ folder, exportText }) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { name, files, bytes } = await backUpNow(exportText());
      setMessage({ ok: true, text: `Saved and verified ${files} files (${(bytes / 1_000_000).toFixed(1)} MB) as ${name}.` });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={CELL}>
      <p className="text-sm text-slate-100">Back up this container</p>
      <p className="mt-1 mb-3 text-xs text-slate-400">
        Copies your history, downloads and these settings to <span className="font-mono break-all">{folder ?? 'the backup folder'}</span> on
        the computer running the container, checks every file, and keeps the 2 newest. The <span className="font-mono">.env</span> file is
        not included.
      </p>
      <button onClick={() => void run()} disabled={busy} className={button()}>
        {busy ? 'Backing up…' : 'Back up now'}
      </button>
      <Message message={message} className="mt-3" />
    </div>
  );
};

export default BackupPanel;
