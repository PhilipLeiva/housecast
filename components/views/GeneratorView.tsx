import React, { useEffect, useState } from 'react';
import { HiMusicalNote, HiVideoCamera, HiXMark } from 'react-icons/hi2';
import type { OS, WindowsTerminal } from '../../constants';
import type { AppConfig } from '../../types';
import CommandPaths from '../CommandPaths';
import DownloadOptions from '../DownloadOptions';
import HistoryPanel from '../HistoryPanel';
import LinkCheck from '../LinkCheck';
import LinkPreview, { type PreviewSite } from '../LinkPreview';
import { useHistory } from '../../hooks/useHistory';
import type { Player } from '../../hooks/usePlayer';
import type { RunJob } from '../../hooks/useRunJob';
import { isMusicLink } from '../../lib/args';
import { buildYtDlpCommand } from '../../lib/commands';
import { snapshotOf, type HistoryEntry, type LinkInfo } from '../../lib/history';
import ModeNotice from '../ModeNotice';
import RunPanel from '../RunPanel';
import Segmented from '../Segmented';
import type { Health } from '../../lib/runner';
import TargetEnvironment from '../TargetEnvironment';
import TerminalOutput from '../TerminalOutput';
import { button, iconButton } from '../ui';

const PLACEHOLDER_EXAMPLES = ['video', 'song', 'lecture', 'podcast', 'talk', 'playlist'];
const FORMATS = [
  { value: 'video', label: 'Video', icon: <HiVideoCamera aria-hidden="true" className="w-5 h-5" /> },
  { value: 'audio', label: 'Audio', icon: <HiMusicalNote aria-hidden="true" className="w-5 h-5" /> },
] as const;

interface GeneratorViewProps {
  config: AppConfig;
  updateConfig: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
  os: OS;
  terminal: WindowsTerminal;
  setTarget: (os: OS, terminal: WindowsTerminal) => void;
  health: Health | null | undefined;
  reloadHealth: () => void;
  player: Player;
  job: RunJob;
  runRequest?: string | null;
  onRunRequestHandled?: () => void;
  previewSites: PreviewSite[];
  setPreviewSites: React.Dispatch<React.SetStateAction<PreviewSite[]>>;
}

const GeneratorView: React.FC<GeneratorViewProps> = ({
  config,
  updateConfig,
  os,
  terminal,
  setTarget,
  health,
  reloadHealth,
  player,
  job,
  runRequest,
  onRunRequestHandled,
  previewSites,
  setPreviewSites,
}) => {
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const server = Boolean(health?.ok && health.loggedIn);
  // Without a container there is only the command. While that is still being checked, show nothing for a user who chose Run here.
  const showRun = Boolean(health) && config.downloadMode === 'run';
  const showCommand = health ? config.downloadMode === 'copy' : health === null || config.downloadMode === 'copy';
  const { history, error: historyError, record, setInfo, pin, remove, clear } = useHistory(server, config.keepHistory);
  /** What a check just found, until the link changes. History supplies what was found before. */
  const [checked, setChecked] = useState<{ url: string; info: LinkInfo } | null>(null);
  const url = config.url.trim();
  const known = checked?.url === url ? checked.info : history.find((e) => e.url === url && e.info)?.info;
  const options = () => snapshotOf(config as unknown as Record<string, unknown>);
  const save = (command: string, via: HistoryEntry['via']) => record(config.url, command, via, { info: known, options: options() });
  /** Put back the link and the options it was used with. The settings that are not about the link stay as they are. */
  const reuse = (e: HistoryEntry) => {
    updateConfig('url', e.url);
    for (const [key, value] of Object.entries(e.options ?? {})) updateConfig(key as keyof AppConfig, value as never);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) updateConfig('url', text);
    } catch (err) {
      console.error('Failed to read clipboard:', err);
    }
  };

  // "/" focuses the URL box unless the user is already typing somewhere.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        document.getElementById('url-input')?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const id = setInterval(() => setPlaceholderIndex((i) => (i + 1) % PLACEHOLDER_EXAMPLES.length), 2500);
    return () => clearInterval(id);
  }, []);

  const format = config.isAudioOnly
    ? 'MP3, best quality'
    : [
        config.videoQuality === 'best' ? 'Best quality' : `Up to ${config.videoQuality}p`,
        config.videoContainer === 'auto' ? '' : config.videoContainer.toUpperCase(),
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <div className="view-enter space-y-6">
      <div className="space-y-3">
        <div className="relative flex items-center rounded-2xl border border-white/10 bg-white/5 transition focus-within:border-white/25 focus-within:bg-white/10 focus-within:ring-2 focus-within:ring-emerald-500/40">
          <input
            id="url-input"
            type="text"
            inputMode="url"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            value={config.url}
            onChange={(e) => updateConfig('url', e.target.value)}
            placeholder=""
            aria-label="Media URL"
            aria-keyshortcuts="/"
            className="relative z-10 w-full bg-transparent py-4 pl-5 pr-24 text-lg text-white focus:outline-none"
            autoFocus
          />
          {!config.url && (
            <div
              className="pointer-events-none absolute inset-y-0 left-5 flex items-center text-base sm:text-lg text-slate-400"
              aria-hidden="true"
            >
              <span>Paste a&nbsp;</span>
              <span className="relative">
                {/* Invisible: sets the width for the word that fades in. */}
                <span className="invisible">{PLACEHOLDER_EXAMPLES[placeholderIndex]}</span>
                {PLACEHOLDER_EXAMPLES.map((example, index) => (
                  <span
                    key={example}
                    className={`absolute left-0 top-0 transition-opacity duration-500 ${index === placeholderIndex ? 'opacity-100' : 'opacity-0'}`}
                  >
                    {example}
                  </span>
                ))}
              </span>
              <span>&nbsp;link</span>
            </div>
          )}
          <div className="absolute right-2 z-20 flex items-center">
            {config.url ? (
              <button onClick={() => updateConfig('url', '')} aria-label="Clear URL" title="Clear" className={iconButton()}>
                <HiXMark className="w-5 h-5" />
              </button>
            ) : (
              <button onClick={handlePaste} aria-label="Paste from clipboard" className={button('secondary', 'md')}>
                Paste
              </button>
            )}
          </div>
        </div>

        <LinkCheck
          url={config.url}
          enabled={server}
          cookies={Boolean(health?.cookiesFile)}
          picture={config.keepHistory}
          userAgent={config.userAgent}
          known={known}
          onInfo={(u, info) => {
            setChecked({ url: u, info });
            setInfo(u, info);
          }}
        />

        <LinkPreview
          url={config.url}
          allowed={previewSites}
          onAllow={(site) => setPreviewSites((s) => [...s, site])}
          onStop={(site) => setPreviewSites((s) => s.filter((x) => x !== site))}
        />
      </div>

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
        <div className="px-3 sm:px-8 pt-5 sm:pt-8 pb-4 sm:pb-6 text-center">
          <Segmented
            label="What to download"
            size="lg"
            options={FORMATS}
            value={config.isAudioOnly ? 'audio' : 'video'}
            onChange={(v) => updateConfig('isAudioOnly', v === 'audio')}
            disabled={config.listFormats}
          />
          <p className="mt-3 text-sm text-slate-400">{config.listFormats ? 'Lists the formats, downloads nothing' : format}</p>
          {!config.isAudioOnly && !config.listFormats && isMusicLink(config.url) && (
            <p role="status" className="mx-auto mt-3 max-w-md text-sm text-amber-300">
              This is a YouTube Music link, so you probably want the song, not its video.{' '}
              <button
                onClick={() => updateConfig('isAudioOnly', true)}
                className="underline decoration-dotted hover:text-amber-200 cursor-pointer"
              >
                Switch to Audio
              </button>
            </p>
          )}
        </div>
        <DownloadOptions config={config} updateConfig={updateConfig} os={os} container={Boolean(health)} />
      </div>

      <section aria-label="Download">
        <ModeNotice health={health} mode={config.downloadMode} onMode={(m) => updateConfig('downloadMode', m)} />
        {showCommand && (
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
            <div className="px-3 sm:px-8 pt-5 sm:pt-8">
              <TargetEnvironment os={os} terminal={terminal} setTarget={setTarget} />
            </div>
            <TerminalOutput config={config} os={os} winTerminal={terminal} onCopy={(c) => save(c, 'copy')} />
            <CommandPaths config={config} updateConfig={updateConfig} />
          </div>
        )}
        {showRun && (
          <RunPanel
            config={config}
            health={health}
            reload={reloadHealth}
            player={player}
            job={job}
            runRequest={runRequest}
            onRunRequestHandled={onRunRequestHandled}
            onRun={() => save(buildYtDlpCommand(config, os, terminal), 'run')}
          />
        )}
        <HistoryPanel
          history={history}
          where={server ? 'container' : 'browser'}
          keep={config.keepHistory}
          error={historyError}
          onUse={reuse}
          onPin={pin}
          onRemove={remove}
          onClear={clear}
        />
      </section>
    </div>
  );
};

export default GeneratorView;
