import { BROWSERS, type OS, type WindowsTerminal } from '../constants';
import type { CommandConfig } from '../types';
import { buildYtDlpArgs } from './args';
import { ShellQuoteError, getShellKind, quoteArg, quoteProgram } from './shell';

export const WAITING_MESSAGE = '# Waiting for URL input...';

export type TokenKind = 'program' | 'flag' | 'value';
export interface Token {
  text: string;
  kind: TokenKind;
}

/** yt-dlp command as typed tokens so the UI can style them; an error when there is no link or a value cannot be quoted safely. */
export const buildYtDlpTokens = (config: CommandConfig, os: OS, winTerminal: WindowsTerminal): { tokens: Token[] } | { error: string } => {
  if (!config.url.trim()) return { error: WAITING_MESSAGE };
  const shell = getShellKind(os, winTerminal);
  try {
    // Whitelist: the value comes from localStorage and must not reach the shell unchecked.
    if (config.cookiesBrowser !== 'none' && !BROWSERS.some((b) => b.value === config.cookiesBrowser)) {
      throw new ShellQuoteError('Unknown browser selected for cookies.');
    }
    const args = buildYtDlpArgs({
      ...config,
      addToAppleMusic: config.addToAppleMusic && os === 'mac',
      ffmpegPath: config.ffmpegPath ?? '',
      outputPath: config.outputPath ?? '',
      separator: shell === 'cmd' || shell === 'powershell' ? '\\' : '/',
    });
    const words = args.map((a): Token => {
      if (typeof a !== 'string') return { text: quoteArg(a.value, shell), kind: 'value' };
      return { text: a, kind: a.startsWith('-') ? 'flag' : 'value' };
    });
    return { tokens: [{ text: quoteProgram((config.binaryPath ?? '').trim() || 'yt-dlp', shell), kind: 'program' }, ...words] };
  } catch (e) {
    if (e instanceof ShellQuoteError) return { error: `# Cannot generate a safe command: ${e.message}` };
    throw e;
  }
};

/** Plain-text form: what is kept in History, and used in tests. */
export const buildYtDlpCommand = (config: CommandConfig, os: OS, winTerminal: WindowsTerminal): string => {
  const result = buildYtDlpTokens(config, os, winTerminal);
  return 'error' in result ? result.error : result.tokens.map((t) => t.text).join(' ');
};

export const isPlaceholder = (command: string) => command.startsWith('#');
