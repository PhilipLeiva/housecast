import React from 'react';
import type { OS, WindowsTerminal } from '../constants';
import type { AppConfig } from '../types';
import { FIELD } from './ui';

const PATHS = [
  { key: 'binaryPath', id: 'binary-path', label: 'yt-dlp Binary' },
  { key: 'ffmpegPath', id: 'ffmpeg-path', label: 'FFmpeg Path' },
  { key: 'outputPath', id: 'output-path', label: 'Output Path' },
] as const;

interface TargetEnvironmentProps {
  os: OS;
  terminal: WindowsTerminal;
  setTarget: (os: OS, terminal: WindowsTerminal) => void;
  config: AppConfig;
  updateConfig: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
}

/** Which computer and shell the copied command is written for, and where its tools are. Run here uses none of it. */
const TargetEnvironment: React.FC<TargetEnvironmentProps> = ({ os, terminal, setTarget, config, updateConfig }) => (
  <div className="mt-3 mb-3 space-y-3 text-left">
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label htmlFor="os-select" className="block text-xs font-semibold text-slate-400 mb-1">
          Target Operating System
        </label>
        <select
          id="os-select"
          value={os}
          onChange={(e) => setTarget(e.target.value as OS, terminal)}
          className={`${FIELD} w-full px-3 py-2 text-sm`}
        >
          <option value="mac">macOS</option>
          <option value="windows">Windows</option>
          <option value="linux">Linux</option>
        </select>
      </div>
      {os === 'windows' && (
        <div className="view-enter">
          <label htmlFor="terminal-select" className="block text-xs font-semibold text-slate-400 mb-1">
            Windows Terminal
          </label>
          <select
            id="terminal-select"
            value={terminal}
            onChange={(e) => setTarget(os, e.target.value as WindowsTerminal)}
            className={`${FIELD} w-full px-3 py-2 text-sm`}
          >
            <option value="native">Command Prompt (CMD)</option>
            <option value="powershell">PowerShell</option>
            <option value="wsl">WSL (Linux)</option>
            <option value="gitbash">Git Bash</option>
          </select>
        </div>
      )}
    </div>
    <details className="bg-slate-800/50 border border-slate-700 rounded-xl px-3 py-2">
      <summary className="text-xs font-semibold text-slate-400 cursor-pointer">Paths</summary>
      <div className="mt-3 mb-1 space-y-3">
        {PATHS.map((p) => (
          <div key={p.key}>
            <label htmlFor={p.id} className="block text-xs font-semibold text-slate-400 mb-1">
              {p.label}
            </label>
            <input
              id={p.id}
              type="text"
              value={config[p.key]}
              onChange={(e) => updateConfig(p.key, e.target.value)}
              className={`${FIELD} w-full px-3 py-2 text-xs font-mono`}
            />
          </div>
        ))}
      </div>
    </details>
  </div>
);

export default TargetEnvironment;
