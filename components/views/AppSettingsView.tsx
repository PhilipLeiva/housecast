import React, { useState } from 'react';
import { IS_DEMO } from '../../constants';
import type { AppSettings, Theme } from '../../types';
import AddPlugins from '../AddPlugins';
import BackupPanel from '../BackupPanel';
import Group from '../Group';
import Message from '../Message';
import ResetButton from '../ResetButton';
import Segmented from '../Segmented';
import Toggle from '../Toggle';
import { button, CELL } from '../ui';

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'vivid', label: 'Vivid' },
  { value: 'dark', label: 'Dark' },
] as const;

const LABEL = 'block text-sm text-slate-100';
const HINT = 'mt-1 text-xs text-slate-400';

interface Props {
  container: boolean;
  /** The ids of those installed. */
  plugins: string[];
  settings: AppSettings;
  update: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  onReset: () => void;
  exportText: () => string;
  importFrom: (text: string) => string | null;
  /** Set when the container has a backup folder. */
  backup?: { folder: string | null } | null;
}

/** The Housecast menu of Settings. Each plugin has a menu of its own. */
const AppSettingsView: React.FC<Props> = ({ container, plugins, settings, update, onReset, exportText, importFrom, backup }) => {
  const [shareMessage, setShareMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const download = () => {
    const url = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'housecast-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    setShareMessage({ ok: true, text: 'Saved. The file has the settings of Housecast and its plugins.' });
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 100_000) return setShareMessage({ ok: false, text: 'That file is too large to be a settings file.' });
    const error = importFrom(await file.text());
    setShareMessage(error ? { ok: false, text: error } : { ok: true, text: 'Settings imported.' });
  };

  return (
    <>
      <Group title="Appearance" footer="System follows your computer's light or dark setting.">
        <div className={`${CELL} flex flex-wrap items-center gap-x-6 gap-y-3`}>
          <span className="text-sm text-slate-100">Theme</span>
          <div className="min-w-0 flex-1 sm:max-w-sm sm:ml-auto">
            <Segmented label="Theme" options={THEME_OPTIONS} value={settings.theme} onChange={(t) => update('theme', t as Theme)} />
          </div>
        </div>
      </Group>

      {container && (
        <Group title="Library">
          <div className="px-5 sm:px-8 py-1">
            <Toggle
              checked={settings.hideLrc}
              onChange={(v) => update('hideLrc', v)}
              label="Hide .lrc files"
              description={
                settings.hideLrc
                  ? 'Lyric files are not listed in the Library. They stay on your container, and lyrics still show while a song plays.'
                  : 'Lyric files are listed in the Library with your music and videos.'
              }
            />
          </div>
          <div className="px-5 sm:px-8 py-1">
            <Toggle
              checked={settings.keepUploads}
              onChange={(v) => update('keepUploads', v)}
              label="Keep upload history"
              description={
                settings.keepUploads
                  ? 'The History tab shows the last 200 files you uploaded and how each one ended. Kept on your container.'
                  : 'New uploads are not listed. Clear what is already there on the History tab.'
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
              <p className={HINT}>The settings of Housecast and its plugins, to keep or to load on another computer.</p>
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
              <Message message={shareMessage} className="mt-3" />
            </div>
          )}
          {backup && <BackupPanel folder={backup.folder} exportText={exportText} />}
        </Group>
      )}

      <AddPlugins installed={plugins} />

      <ResetButton what="Housecast" onReset={onReset} />
    </>
  );
};

export default AppSettingsView;
