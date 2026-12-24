import React from 'react';
import type { OS, WindowsTerminal } from '../lib/constants';
import Segmented, { type Segment } from '../../../components/Segmented';

const SYSTEMS: readonly Segment<OS>[] = [
  { value: 'mac', label: 'macOS' },
  { value: 'windows', label: 'Windows' },
  { value: 'linux', label: 'Linux' },
];

const TERMINALS: readonly Segment<WindowsTerminal>[] = [
  { value: 'native', label: 'CMD', name: 'Command Prompt (CMD)' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'wsl', label: 'WSL', name: 'WSL (Linux)' },
  { value: 'gitbash', label: 'Git Bash' },
];

interface TargetEnvironmentProps {
  os: OS;
  terminal: WindowsTerminal;
  setTarget: (os: OS, terminal: WindowsTerminal) => void;
}

/** Which computer and shell the copied command is written for. Run here uses none of it. */
const TargetEnvironment: React.FC<TargetEnvironmentProps> = ({ os, terminal, setTarget }) => (
  <div className="mx-auto max-w-md space-y-2">
    <Segmented label="Your computer" options={SYSTEMS} value={os} onChange={(v) => setTarget(v, terminal)} />
    {os === 'windows' && (
      <div className="view-enter">
        <Segmented label="Your terminal" options={TERMINALS} value={terminal} onChange={(v) => setTarget(os, v)} />
      </div>
    )}
  </div>
);

export default TargetEnvironment;
