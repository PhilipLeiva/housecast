import React from 'react';
import { HiChevronRight } from 'react-icons/hi2';
import type { AppConfig } from '../types';

const PATHS = [
  { key: 'outputPath', id: 'output-path', label: 'Save to', placeholder: 'Current folder' },
  { key: 'binaryPath', id: 'binary-path', label: 'yt-dlp', placeholder: 'yt-dlp' },
  { key: 'ffmpegPath', id: 'ffmpeg-path', label: 'FFmpeg', placeholder: 'Found automatically' },
] as const;

interface Props {
  config: AppConfig;
  updateConfig: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
}

/** Where the copied command saves and finds its tools. Folded: the line itself already says where files go. */
const CommandPaths: React.FC<Props> = ({ config, updateConfig }) => (
  <details className="group/paths border-t border-white/10 text-left">
    <summary className="flex items-center gap-3 px-5 sm:px-8 py-4 text-sm cursor-pointer list-none [&::-webkit-details-marker]:hidden transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400">
      <span className="font-medium text-slate-200">Locations</span>
      <span className="ml-auto min-w-0 truncate text-slate-400">{config.outputPath.trim() || 'Current folder'}</span>
      <HiChevronRight
        aria-hidden="true"
        className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/paths:rotate-90"
      />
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
