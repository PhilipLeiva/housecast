import React from 'react';
import type { OS, WindowsTerminal } from '../constants';
import { FIELD } from './ui';

interface TargetPickerProps {
  os: OS;
  terminal: WindowsTerminal;
  setTarget: (os: OS, terminal: WindowsTerminal) => void;
}

/** Which computer and shell the copied command is written for. Run here does not use it. */
const TargetPicker: React.FC<TargetPickerProps> = ({ os, terminal, setTarget }) => (
  <div className="mt-3 mb-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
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
);

export default TargetPicker;
