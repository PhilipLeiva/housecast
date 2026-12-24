import React from 'react';
import FoldIcon from '../../../components/FoldIcon';
import type { DownloadPrefs } from '../lib/types';
import { FOLD_SUMMARY } from '../../../components/ui';

const PATHS = [
  { key: 'outputPath', id: 'output-path', label: 'Save to', placeholder: 'Current folder' },
  { key: 'binaryPath', id: 'binary-path', label: 'yt-dlp', placeholder: 'yt-dlp' },
  { key: 'ffmpegPath', id: 'ffmpeg-path', label: 'FFmpeg', placeholder: 'Found automatically' },
] as const;

interface Props {
  config: DownloadPrefs;
  updateConfig: <K extends keyof DownloadPrefs>(key: K, value: DownloadPrefs[K]) => void;
}

/** Where the copied command saves and finds its tools. Folded: the line itself already says where files go. */
const CommandPaths: React.FC<Props> = ({ config, updateConfig }) => (
  <details className="border-t border-white/10 text-left">
    <summary className={FOLD_SUMMARY}>
      <span className="font-medium text-slate-200">Locations</span>
      <span className="ml-auto min-w-0 truncate text-slate-400">{config.outputPath.trim() || 'Current folder'}</span>
      <FoldIcon />
    </summary>
    <div className="px-5 sm:px-8 pb-4 divide-y divide-white/10">
      {PATHS.map((p) => (
        <div key={p.key} className="flex items-center gap-4">
          <label htmlFor={p.id} className="w-16 shrink-0 text-sm text-slate-400">
            {p.label}
          </label>
          <input
            id={p.id}
            type="text"
            value={config[p.key]}
            placeholder={p.placeholder}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => updateConfig(p.key, e.target.value)}
            className="flex-1 min-w-0 rounded-lg bg-transparent px-2 py-3 text-base sm:text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          />
        </div>
      ))}
    </div>
  </details>
);

export default CommandPaths;
