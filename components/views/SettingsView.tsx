import React, { useState } from 'react';
import { HiChevronRight } from 'react-icons/hi2';
import { BROWSERS, IS_DEMO } from '../../constants';
import { isValidUserAgent } from '../../lib/args';
import type { AppConfig, Theme } from '../../types';
import BackupPanel from '../BackupPanel';
import CookieFile from '../CookieFile';
import Group from '../Group';
import Segmented from '../Segmented';
import Toggle from '../Toggle';
import { button, CELL, FIELD, FOLD_SUMMARY } from '../ui';

const TEMPLATE_VARIABLES = [
  { label: 'Title', value: '%(title)s' },
  { label: 'ID', value: '%(id)s' },
  { label: 'Ext', value: '%(ext)s' },
  { label: 'Uploader', value: '%(uploader)s' },
  { label: 'Date', value: '%(upload_date)s' },
  { label: 'Playlist #', value: '%(playlist_index)s' },
];

const TEMPLATE_PRESETS = [
  { label: 'Simple', value: '%(title)s.%(ext)s' },
  { label: 'By uploader', value: '%(uploader)s/%(title)s.%(ext)s' },
  { label: 'Playlist', value: '%(playlist)s/%(playlist_index)03d - %(title)s.%(ext)s' },
];

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'vivid', label: 'Vivid' },
  { value: 'dark', label: 'Dark' },
] as const;

const LABEL = 'block text-sm text-slate-100';
const HINT = 'mt-1 text-xs text-slate-400';
const CHIP = 'rounded-full bg-white/10 px-3 py-1 text-xs text-slate-200 transition hover:bg-white/20 cursor-pointer';

/** Marks a setting that only changes the copyable command, not Run here, when connected to the container. */
const CopyOnly: React.FC<{ show: boolean }> = ({ show }) =>
  show ? <span className="ml-2 text-xs font-normal text-amber-400">copied command only</span> : null;

interface SettingsViewProps {
  /** Served by the container: Run here exists and ignores the path and target settings. */
  container: boolean;
  downloadFolder: string | null;
  config: AppConfig;
  updateConfig: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
  rememberApiKey: boolean;
  setRememberApiKey: (remember: boolean) => void;
  onReset: () => void;
  exportText: () => string;
  importFrom: (text: string) => string | null;
  /** Set when the container has a backup folder. */
  backup?: { folder: string | null } | null;
  /** The container has a cookies.txt mounted, so its contents can be shown. */
  cookiesFile?: boolean;
}

const SettingsView: React.FC<SettingsViewProps> = ({
  container,
  downloadFolder,
  config,
  updateConfig,
  rememberApiKey,
  setRememberApiKey,
  onReset,
  exportText,
  importFrom,
  backup,
  cookiesFile,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [shareMessage, setShareMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'housecast-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    setShareMessage({ ok: true, text: 'Saved. The file has your options and paths, but not your API key or the current link.' });
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 100_000) return setShareMessage({ ok: false, text: 'That file is too large to be a settings file.' });
    const error = importFrom(await file.text());
    setShareMessage(error ? { ok: false, text: error } : { ok: true, text: 'Settings imported.' });
  };

  return (
    <div className="space-y-8 view-enter">
      {container && (
        <p className="px-5 sm:px-8 text-left text-sm text-slate-400">
          <span className="text-emerald-400">You are connected to your container.</span> Run here uses its own yt-dlp and ffmpeg and saves
          to <span className="font-mono text-slate-300 break-all">{downloadFolder ?? '/downloads'}</span>, so settings marked copied command
          only change just the command you copy.
        </p>
      )}

      <Group title="Appearance" footer="System follows your computer's light or dark setting.">
        <div className={`${CELL} flex flex-wrap items-center gap-x-6 gap-y-3`}>
          <span className="text-sm text-slate-100">Theme</span>
          <div className="min-w-0 flex-1 sm:max-w-sm sm:ml-auto">
            <Segmented label="Theme" options={THEME_OPTIONS} value={config.theme} onChange={(t) => updateConfig('theme', t as Theme)} />
          </div>
        </div>
      </Group>

      <Group
        title="Downloads"
        footer={`Links can be private. History stays on this device${container ? ' or on your container' : ''} and is never sent anywhere; it is left out of exported settings.`}
      >
        <div className={CELL}>
          <label htmlFor="output-template" className={LABEL}>
            File names
          </label>
          <input
            id="output-template"
            type="text"
            value={config.outputTemplate}
            spellCheck={false}
            onChange={(e) => updateConfig('outputTemplate', e.target.value)}
            className={`${FIELD} mt-2 w-full px-3 py-2 text-sm font-mono`}
          />
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-500">Start from</span>
            {TEMPLATE_PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => updateConfig('outputTemplate', p.value)} title={p.value} className={CHIP}>
                {p.label}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-slate-500">Add</span>
            {TEMPLATE_VARIABLES.map((v) => (
              <button
                key={v.label}
                type="button"
                onClick={() => updateConfig('outputTemplate', config.outputTemplate + v.value)}
                title={`Append ${v.value}`}
                className={CHIP}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <div className="px-5 sm:px-8 py-1">
          <Toggle
            checked={config.keepHistory}
            onChange={(v) => updateConfig('keepHistory', v)}
            label="Keep history"
            description={
              config.keepHistory
                ? `Links you copy or run are remembered, with their title if you checked them. Pin one to keep it.${container ? ' The container also records where each file came from.' : ''}`
                : `No new links are recorded${container ? ', also not for the files you download' : ''}. Clear what is already there from the History list on the Download tab.`
            }
          />
        </div>
      </Group>

      <Group title="Sign-in">
        <div className={CELL}>
          <label htmlFor="cookies-select" className={LABEL}>
            Use your browser login
            <CopyOnly show={container} />
          </label>
          <p className={HINT}>For content you can already open in that browser, such as members-only videos.</p>
          <select
            id="cookies-select"
            value={config.cookiesBrowser}
            onChange={(e) => updateConfig('cookiesBrowser', e.target.value)}
            className={`${FIELD} mt-2 w-full px-3 py-2 text-sm`}
          >
            {BROWSERS.map((b) => (
              <option key={b.value} value={b.value} className="bg-slate-900">
                {b.label}
              </option>
            ))}
          </select>
        </div>
        <div className={CELL}>
          <label htmlFor="user-agent" className={LABEL}>
            Browser identity (user agent)
          </label>
          <p id="user-agent-hint" className={HINT}>
            Sites tie a login to the browser that made it, so cookies often only work with that browser&apos;s user agent. Paste it, or use
            this browser&apos;s if that is where you signed in. Empty: yt-dlp&apos;s own. Used by Run here as well.
          </p>
          <input
            id="user-agent"
            type="text"
            value={config.userAgent}
            onChange={(e) => updateConfig('userAgent', e.target.value)}
            placeholder="Mozilla/5.0 (...) ..."
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!isValidUserAgent(config.userAgent)}
            aria-describedby="user-agent-hint"
            className={`${FIELD} mt-2 w-full px-3 py-2 text-sm font-mono`}
          />
          {!isValidUserAgent(config.userAgent) && (
            <p role="alert" className="mt-1 text-xs text-red-400">
              Not valid, so it is left out. Use plain letters, digits and punctuation on one line, at most 300 characters.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => updateConfig('userAgent', navigator.userAgent)} className={CHIP}>
              Use this browser&apos;s
            </button>
            {config.userAgent && (
              <button type="button" onClick={() => updateConfig('userAgent', '')} className={CHIP}>
                Clear
              </button>
            )}
          </div>
        </div>
        {container && cookiesFile && <CookieFile />}
        <details className="group/fixes">
          <summary className={FOLD_SUMMARY}>
            <span className="font-medium text-slate-200">Fixes for errors</span>
            <span className="ml-auto min-w-0 truncate text-slate-400">
              {[config.useQuickJS && 'QuickJS', config.enableRemoteSolvers && 'Remote solvers'].filter(Boolean).join(' · ') || 'Off'}
            </span>
            <HiChevronRight
              aria-hidden="true"
              className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/fixes:rotate-90"
            />
          </summary>
          <div className="px-5 sm:px-8 pb-3 divide-y divide-white/10">
            {container && (
              <p className="pb-3 text-xs text-slate-400">
                The container ships deno, so leave QuickJS off for Run here: QuickJS is not installed there.
              </p>
            )}
            <Toggle
              checked={config.useQuickJS}
              onChange={(v) => updateConfig('useQuickJS', v)}
              label="Use QuickJS engine"
              description='Fixes "No supported runtime"'
            />
            <Toggle
              checked={config.enableRemoteSolvers}
              onChange={(v) => updateConfig('enableRemoteSolvers', v)}
              label="Enable remote solvers"
              description='Fixes "Signature solving failed" (--remote-components)'
            />
          </div>
        </details>
      </Group>

      {!IS_DEMO && (
        <Group title="AI Metadata" footer="The key is sent only to Google's API, from your browser.">
          <div className={CELL}>
            <label htmlFor="api-key" className={LABEL}>
              Gemini API key
            </label>
            <input
              id="api-key"
              type="password"
              value={config.apiKey}
              onChange={(e) => updateConfig('apiKey', e.target.value)}
              placeholder="Needed for the AI Metadata tab"
              className={`${FIELD} mt-2 w-full px-3 py-2 text-sm`}
            />
          </div>
          <div className="px-5 sm:px-8 py-1">
            <Toggle
              checked={rememberApiKey}
              onChange={setRememberApiKey}
              label="Remember the key on this device"
              description={
                rememberApiKey ? 'Stored in this browser profile until you clear it.' : 'Kept for this tab only; forgotten when it closes.'
              }
            />
          </div>
        </Group>
      )}

      {(!IS_DEMO || backup) && (
        <Group title="Back up and move">
          {!IS_DEMO && (
            <div className={CELL}>
              <p className={LABEL}>Settings file</p>
              <p className={HINT}>Your options and paths, to keep or to load on another computer.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button onClick={download} className={button()}>
                  Export settings
                </button>
                <label htmlFor="import-settings" className={`${button()} focus-within:ring-2 focus-within:ring-emerald-400`}>
                  Import settings
                  <input
                    id="import-settings"
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={(e) => {
                      void upload(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {shareMessage && (
                <p
                  role={shareMessage.ok ? 'status' : 'alert'}
                  className={`mt-3 text-xs ${shareMessage.ok ? 'text-emerald-400' : 'text-red-400'}`}
                >
                  {shareMessage.text}
                </p>
              )}
            </div>
          )}
          {backup && <BackupPanel folder={backup.folder} exportText={exportText} />}
        </Group>
      )}

      <div className="text-center">
        <button
          onClick={() => {
            if (confirmReset) {
              onReset();
              setConfirmReset(false);
            } else setConfirmReset(true);
          }}
          onBlur={() => setConfirmReset(false)}
          className={button('quietDanger', 'md')}
        >
          {confirmReset ? 'Click again to confirm reset' : 'Reset to defaults'}
        </button>
      </div>
    </div>
  );
};

export default SettingsView;
