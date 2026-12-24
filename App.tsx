import { useCallback, useEffect, useState } from 'react';
import Footer from './components/Footer';
import type { PreviewSite } from './components/LinkPreview';
import Header, { type MainView, type View } from './components/Header';
import { pageScroller } from './lib/pageScroller';
import PlayerBar from './components/PlayerBar';
import GeneratorView from './components/views/GeneratorView';
import HelpView from './components/views/HelpView';
import HistoryView from './components/views/HistoryView';
import LibraryView from './components/views/LibraryView';
import PartyView from './components/views/PartyView';
import SettingsView from './components/views/SettingsView';
import { useTabTint } from './hooks/useCoverTint';
import { useFiles } from './hooks/useFiles';
import { useHealth } from './hooks/useHealth';
import { useIncomingUrl } from './hooks/useIncomingUrl';
import { useLocalFiles } from './hooks/useLocalFiles';
import { usePlayer } from './hooks/usePlayer';
import { useRunJob } from './hooks/useRunJob';
import { useSettings } from './hooks/useSettings';
import { useUploads } from './hooks/useUploads';
import { useResolvedTheme } from './hooks/useTheme';
import { syncStripColor } from './lib/stripColor';
import type { HistoryEntry } from './lib/history';

const App = () => {
  const [view, setView] = useState<View>('download');
  // The main tab to return to when Help, History and the other screens are closed.
  const [home, setHome] = useState<MainView>('download');
  // Party stays mounted once opened, hidden on other tabs, so coming back to it does not load it from blank again.
  const [partyOpened, setPartyOpened] = useState(false);
  // Files the Download tab asked the Library to show first; until another tab is opened.
  const [shownFiles, setShownFiles] = useState<string[]>([]);
  const show = useCallback((next: View) => {
    if (next === 'library' || next === 'download' || next === 'party') setHome(next);
    if (next !== 'library') setShownFiles([]);
    if (next === 'party') setPartyOpened(true);
    setView(next);
  }, []);
  const showFiles = (paths: string[]) => {
    show('library');
    setShownFiles(paths);
    (pageScroller() ?? window).scrollTo({ top: 0 });
  };
  const { settings, config, updateConfig, setTarget, reset, exportText, importFrom } = useSettings();
  const { os, terminal } = settings;
  useIncomingUrl(
    useCallback(
      (url: string) => {
        updateConfig('url', url);
        show('download');
      },
      [updateConfig, show],
    ),
  );
  const { health, reload: reloadHealth } = useHealth();
  const container = Boolean(health);
  const player = usePlayer();
  // Kept here so a download goes on being followed, and shows its log, while you visit another tab.
  const job = useRunJob();
  // Kept here so files you opened stay open while you switch tabs.
  const localFiles = useLocalFiles();
  const files = useFiles();
  const uploads = useUploads(config.keepUploads);
  // A link another tab asked to have run; the Download tab starts it once and clears this.
  const [runRequest, setRunRequest] = useState<string | null>(null);
  // Sites whose own player may be shown for a link. Memory only: a reload asks again.
  const [previewSites, setPreviewSites] = useState<PreviewSite[]>([]);
  const resolvedTheme = useResolvedTheme(config.theme);
  useTabTint(view);
  useEffect(syncStripColor, [resolvedTheme]); // the Dark theme dims the colors, so the strip changes too

  /** Put back a link and the options it was used with. The settings that are not about the link stay as they are. */
  const reuse = (e: HistoryEntry) => {
    updateConfig('url', e.url);
    for (const [key, value] of Object.entries(e.options ?? {})) updateConfig(key as keyof typeof config, value as never);
  };

  return (
    <div
      className={`app-shell min-h-screen flex flex-col bg-zinc-900 ${resolvedTheme === 'dark' ? 'bg-gradient-to-br from-violet-950/25 via-violet-950/25 to-violet-600/25' : 'bg-gradient-to-br from-violet-950 via-violet-950 to-violet-600'} text-violet-100 font-sans selection:bg-blue-500/30`}
    >
      {/* The colors of the open tab, or of the cover on air while the Party tab shows a live show (hooks/useCoverTint.ts). */}
      <div aria-hidden="true" className={`cover-backdrop ${resolvedTheme === 'dark' ? 'cover-dim' : ''}`} />
      <div className="app-scroll relative w-full flex-1 max-w-4xl mx-auto px-4 py-6 sm:py-12 md:py-20">
        <Header view={view} home={home} setView={show} hasConfirmedInstall={config.hasConfirmedInstall} container={container} />
        <main className="cover-tint">
          {view === 'help' && (
            <HelpView
              container={container}
              uploadMax={health?.uploadMaxBytes}
              os={os}
              onConfirmInstall={() => {
                updateConfig('hasConfirmedInstall', true);
                show('download');
              }}
            />
          )}
          {view === 'settings' && (
            <SettingsView
              container={container}
              downloadFolder={health?.hostDownloadDir ?? health?.downloadDir ?? null}
              config={config}
              updateConfig={updateConfig}
              onReset={reset}
              exportText={exportText}
              backup={health?.backup ? { folder: health.hostBackupDir ?? null } : null}
              importFrom={importFrom}
              cookiesFile={Boolean(health?.cookiesFile)}
              cookieRefresh={Boolean(health?.cookieRefresh)}
            />
          )}
          {view === 'history' && (
            <HistoryView
              health={health}
              keep={config.keepHistory}
              keepUploads={config.keepUploads}
              arrived={uploads.arrived}
              onShowFiles={showFiles}
              onUse={(entry) => {
                reuse(entry);
                show('download');
              }}
              onRun={
                health?.ok && health.loggedIn
                  ? (entry) => {
                      reuse(entry);
                      updateConfig('downloadMode', 'run');
                      setRunRequest(entry.url);
                      show('download');
                    }
                  : undefined
              }
            />
          )}
          {view === 'library' && (
            <LibraryView
              health={health}
              reloadHealth={reloadHealth}
              player={player}
              files={files}
              localFiles={localFiles}
              uploads={uploads}
              jobStatus={job.status}
              shown={shownFiles}
              onDownload={() => show('download')}
            />
          )}
          {view === 'download' && (
            <GeneratorView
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
          )}
          {(view === 'party' || partyOpened) && (
            <div hidden={view !== 'party'}>
              <PartyView
                health={health}
                reloadHealth={reloadHealth}
                player={player}
                onLibrary={() => show('library')}
                active={view === 'party'}
                keepHistory={config.keepHistory}
              />
            </div>
          )}
        </main>
        <Footer />
      </div>
      <PlayerBar player={player} />
    </div>
  );
};

export default App;
