import React, { useRef } from 'react';
import { HiExclamationTriangle } from 'react-icons/hi2';
import type { CommandConfig } from '../lib/types';
import type { OS, WindowsTerminal } from '../lib/constants';
import { buildYtDlpTokens, type TokenKind } from '../lib/commands';
import CopyButton from '../../../components/CopyButton';

interface TerminalOutputProps {
  config: CommandConfig;
  os: OS;
  winTerminal: WindowsTerminal;
  onCopy?: (command: string) => void;
}

/** Brightness, not colour: what you chose stands out, the flags around it recede. */
const TOKEN_STYLE: Record<TokenKind, string> = {
  program: 'text-white font-semibold',
  flag: 'text-slate-400 whitespace-nowrap',
  value: 'text-slate-100',
};

/** The app to open and the keys that paste there; they differ per terminal. */
const pasteSteps = (os: OS, terminal: WindowsTerminal): { app: string; keys: string[]; enter: string } => {
  if (os === 'mac') return { app: 'Terminal', keys: ['⌘', 'V'], enter: 'Return' };
  if (os === 'windows') {
    if (terminal === 'gitbash') return { app: 'Git Bash', keys: ['Shift', 'Insert'], enter: 'Enter' };
    if (terminal === 'wsl') return { app: 'WSL', keys: ['Ctrl', 'Shift', 'V'], enter: 'Enter' };
    return { app: terminal === 'powershell' ? 'PowerShell' : 'Command Prompt', keys: ['Ctrl', 'V'], enter: 'Enter' };
  }
  return { app: 'your terminal', keys: ['Ctrl', 'Shift', 'V'], enter: 'Enter' };
};

const Key: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="inline-block min-w-6 rounded-md bg-white/10 px-1.5 py-0.5 text-center font-sans text-xs text-slate-200">{children}</kbd>
);

/** The command, one button to copy it, and where to paste it. */
const TerminalOutput: React.FC<TerminalOutputProps> = ({ config, os, winTerminal, onCopy }) => {
  const codeRef = useRef<HTMLElement>(null);
  const empty = !config.url.trim();
  const result = buildYtDlpTokens(config, os, winTerminal);
  const tokens = 'tokens' in result ? result.tokens : [];
  const command = tokens.map((t) => t.text).join(' ');
  const steps = pasteSteps(os, winTerminal);

  /** Without the clipboard API (plain http on a home network): select the command, so it can also be copied by hand. */
  const selectAndCopy = () => {
    if (!codeRef.current) return false;
    window.getSelection()?.selectAllChildren(codeRef.current);
    return document.execCommand?.('copy') ?? false;
  };

  return (
    <div className="px-5 sm:px-8 py-8 sm:py-10 text-center">
      {empty ? (
        <p className="py-4 text-lg text-slate-400">Paste a link above and your command appears here.</p>
      ) : 'error' in result ? (
        <p role="alert" className="mx-auto flex max-w-lg items-start justify-center gap-2 py-4 text-left text-sm text-amber-300">
          <HiExclamationTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          {result.error.replace(/^# /, '')}
        </p>
      ) : (
        <code
          ref={codeRef}
          dir="ltr"
          className="block max-h-80 overflow-y-auto panel-scroll text-left font-mono text-sm sm:text-base leading-relaxed sm:leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] selection:bg-emerald-500/30"
        >
          {tokens.map((t, i) => (
            <React.Fragment key={i}>
              {i > 0 && ' '}
              <span className={TOKEN_STYLE[t.kind]}>{t.text}</span>
            </React.Fragment>
          ))}
        </code>
      )}

      <div className="mt-8 grid sm:inline-grid sm:min-w-64">
        {/* Keyed by the command: "Copied" must not stay on once the command is another one. */}
        <CopyButton
          key={command}
          text={command}
          label="Copy Command"
          done="Command copied"
          failed="Could not copy. The command is selected; copy it by hand."
          tone="primary"
          size="lg"
          disabled={!command}
          fallback={selectAndCopy}
          onCopied={() => onCopy?.(command)}
        />
      </div>
      {command && (
        <p className="view-enter mt-5 text-sm leading-7 text-slate-400">
          Open {steps.app}, press{' '}
          <span className="whitespace-nowrap">
            {steps.keys.map((k) => (
              <React.Fragment key={k}>
                <Key>{k}</Key>{' '}
              </React.Fragment>
            ))}
          </span>
          then <Key>{steps.enter}</Key>
        </p>
      )}
    </div>
  );
};

export default TerminalOutput;
