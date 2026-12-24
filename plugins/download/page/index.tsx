// The page part of the download plugin: its tab, its links on the History tab, its menu in Settings and its page of Help.
import { useCallback, useMemo, useState } from 'react';
import { HiArrowDownTray } from 'react-icons/hi2';
import Group from '../../../components/Group';
import { CELL } from '../../../components/ui';
import { pluginView, type HistorySource, type PageHost, type PagePlugin, type PluginPage } from '../../../lib/pagePlugin';
import { getOS, type OS, type WindowsTerminal } from '../lib/constants';
import type { HistoryEntry } from '../lib/history';
import { changeTarget, readSettings, resetSettings, writeSettings, type DownloadSettings as Settings } from '../lib/settings';
import type { DownloadPrefs } from '../lib/types';
import { downloadHealth } from './api';
import DownloadHelp from './DownloadHelp';
import DownloadSettings from './DownloadSettings';
import DownloadView from './DownloadView';
import { linkSource } from './LinkHistory';
import type { PreviewSite } from './LinkPreview';
import Notice from './Notice';
import RefreshCookies from './RefreshCookies';
import { useHistory } from './useHistory';
import { useIncomingUrl } from './useIncomingUrl';
import { useRunJob } from './useRunJob';

const ID = 'download';
const TAB = pluginView(ID);

const useDownloadPage = ({ health, reloadHealth, player, show, showFiles, settings: part, saveSettings }: PageHost): PluginPage => {
  const { config, os, terminal } = useMemo(() => readSettings(part, getOS()), [part]);
  const change = useCallback(
    (next: (s: Settings) => Settings) => saveSettings((stored) => writeSettings(next(readSettings(stored, getOS())))),
    [saveSettings],
  );
  const updateConfig = useCallback(
    <K extends keyof DownloadPrefs>(key: K, value: DownloadPrefs[K]) => change((s) => ({ ...s, config: { ...s.config, [key]: value } })),
    [change],
  );
  const setTarget = useCallback((os: OS, terminal: WindowsTerminal) => change((s) => changeTarget(s, os, terminal)), [change]);
  const reset = useCallback(() => change(resetSettings), [change]);
  useIncomingUrl(
    useCallback(
      (url: string) => {
        updateConfig('url', url);
        show(TAB);
      },
      [updateConfig, show],
    ),
  );
  // Kept here so a download goes on being followed, and shows its log, while you visit another tab.
  const job = useRunJob();
  // A link the History tab asked to have run; the Download tab starts it once and clears this.
  const [runRequest, setRunRequest] = useState<string | null>(null);
  // Sites whose own player may be shown for a link. Memory only: a reload asks again.
  const [previewSites, setPreviewSites] = useState<PreviewSite[]>([]);

  const container = Boolean(health);
  const server = Boolean(health?.ok && health.loggedIn);
  const { cookiesFile, cookieRefresh } = downloadHealth(health) ?? {};

  /** Put back a link and the options it was used with. The settings that are not about the link stay as they are. */
  const reuse = (e: HistoryEntry) => {
    updateConfig('url', e.url);
    for (const [key, value] of Object.entries(e.options ?? {})) updateConfig(key as keyof DownloadPrefs, value as never);
    show(TAB);
  };
  const run = (e: HistoryEntry) => {
    reuse(e);
    updateConfig('downloadMode', 'run');
    setRunRequest(e.url);
  };
  const useLinks = (): HistorySource => {
    const { history, error, pin, remove, clear } = useHistory(server, config.keepHistory);
    // A link whose last try hit the sign-in wall: the cookies are the usual reason.
    const blocked = history.some((e) => {
      const last = e.attempts?.[0];
      return last?.status === 'failed' && /not a bot|cookies/i.test(last.error ?? '');
    });
    return linkSource({
      history,
      where: server ? 'container' : 'browser',
      keep: config.keepHistory,
      error,
      onUse: reuse,
      onRun: server ? run : undefined,
      onPin: pin,
      onRemove: remove,
      onClear: clear,
      above: server && cookiesFile && cookieRefresh && blocked && (
        <Group title="Sign-in" footer="A download was turned away. Refresh the cookies from Firefox on your PC, then run it again.">
          <div className={CELL}>
            <RefreshCookies />
          </div>
        </Group>
      ),
    });
  };

  return {
    tab: {
      label: 'Download',
      Icon: HiArrowDownTray,
      hover: 'hover:text-sky-300',
      on: 'bg-blue-600',
      colors: { main: [37, 99, 235], second: [147, 51, 234] }, // blue-600, purple-600
      content: (
        <DownloadView
          config={config}
          updateConfig={updateConfig}
          os={os}
          terminal={terminal}
          setTarget={setTarget}
          health={health}
          reloadHealth={reloadHealth}
          player={player}
          job={job}
          runRequest={runRequest}
          onRunRequestHandled={() => setRunRequest(null)}
          onShowFiles={showFiles}
          previewSites={previewSites}
          setPreviewSites={setPreviewSites}
        />
      ),
    },
    settings: {
      summary: 'Downloads, sign-in',
      content: (
        <DownloadSettings
          container={container}
          downloadFolder={health?.hostDownloadDir ?? health?.downloadDir ?? null}
          config={config}
          updateConfig={updateConfig}
          onReset={reset}
          cookiesFile={cookiesFile}
          cookieRefresh={cookieRefresh}
        />
      ),
    },
    help: {
      summary: 'Steps, setup, sign-in',
      content: (
        <DownloadHelp
          container={container}
          os={os}
          onConfirmInstall={() => {
            updateConfig('hasConfirmedInstall', true);
            show(TAB);
          }}
        />
      ),
    },
    useHistory: useLinks,
    setup: { done: config.hasConfirmedInstall, ready: 'yt-dlp ready' },
    library: { hint: 'or download some', label: 'Go to Download', changes: job.status },
    keepSource: config.keepHistory,
    notice: <Notice />,
  };
};

const downloadPage: PagePlugin = { id: ID, name: 'Download', usePage: useDownloadPage };
export default downloadPage;
