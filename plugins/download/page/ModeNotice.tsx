import React from 'react';
import type { DownloadMode } from '../lib/types';
import type { Health } from '../../../lib/runner';
import Segmented from '../../../components/Segmented';

interface Props {
  /** undefined while checking; null when there is no container server. */
  health: Health | null | undefined;
  mode: DownloadMode;
  onMode: (mode: DownloadMode) => void;
}

const MODES = [
  { value: 'run', label: 'Run here' },
  { value: 'copy', label: 'Copy to my terminal' },
] as const;

/** How to download: with the container, a choice between running it there and copying the command; without, one line. */
const ModeNotice: React.FC<Props> = ({ health, mode, onMode }) => {
  if (health === undefined) return null;

  if (!health) {
    return (
      <div className="mb-4 px-1 text-sm text-slate-400">
        <p>
          <span className="text-slate-200">This page only builds the command.</span> Paste it into your own terminal, with{' '}
          <span className="font-mono">yt-dlp</span> and <span className="font-mono">ffmpeg</span> installed (see Help).
        </p>
        <p className="mt-1 text-xs text-slate-500">
          For one-click downloads with nothing to install, run Housecast in Docker. See the README.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4 text-center">
      <Segmented label="How to download" options={MODES} value={mode} onChange={onMode} />
      <p className="mt-3 text-sm text-slate-400">
        {mode === 'run' ? 'Your container downloads it, with nothing to install.' : 'A command for the yt-dlp and FFmpeg on your computer.'}
      </p>
    </div>
  );
};

export default ModeNotice;
