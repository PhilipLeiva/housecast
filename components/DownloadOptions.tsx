import React from 'react';
import { HiChevronRight } from 'react-icons/hi2';
import type { OS } from '../constants';
import type { AppConfig } from '../types';
import AdvancedOptions from './AdvancedOptions';
import Toggle from './Toggle';

interface Props {
  config: AppConfig;
  updateConfig: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
  os: OS;
  /** The container is there, so some options apply to the copied command only. */
  container: boolean;
}

/** What the folded row says is on, so it need not be opened to know. */
export const optionsSummary = (config: AppConfig): string => {
  if (config.listFormats) return 'List formats only';
  const on = [
    !config.isAudioOnly && config.videoQuality !== 'best' && `${config.videoQuality}p`,
    config.embedMetadata && 'Metadata',
    config.embedThumbnail && 'Thumbnail',
    !config.isAudioOnly && config.subtitles && 'Subtitles',
    config.sponsorBlock && 'No sponsors',
  ].filter(Boolean);
  return on.length ? on.join(' · ') : 'None';
};

/** Every download option behind one row, like a settings list. */
const DownloadOptions: React.FC<Props> = ({ config, updateConfig, os, container }) => {
  const off = config.listFormats;
  return (
    <details className="group/options border-t border-white/10 text-left">
      <summary className="flex items-center gap-3 px-5 sm:px-8 py-4 text-sm cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400">
        <span className="font-medium text-slate-200">Options</span>
        <span className="ml-auto min-w-0 truncate text-slate-400">{optionsSummary(config)}</span>
        <HiChevronRight
          aria-hidden="true"
          className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/options:rotate-90"
        />
      </summary>
      <div className="px-5 sm:px-8 pb-6 space-y-6">
        <div className="divide-y divide-white/10">
          <Toggle
            checked={config.embedMetadata}
            onChange={(v) => updateConfig('embedMetadata', v)}
            label="Add metadata"
            description="Title, artist and date, written into the file"
            disabled={off}
          />
          <Toggle
            checked={config.embedThumbnail}
            onChange={(v) => updateConfig('embedThumbnail', v)}
            label="Embed thumbnail"
            description="The cover picture, inside the file"
            disabled={off}
          />
          {os === 'mac' && (
            <Toggle
              checked={config.addToAppleMusic}
              onChange={(v) => updateConfig('addToAppleMusic', v)}
              label="Add to Apple Music"
              description={container ? 'Audio only, copied command only' : 'Audio only'}
              disabled={off || !config.isAudioOnly}
            />
          )}
          <Toggle
            checked={config.stripUrlParams}
            onChange={(v) => updateConfig('stripUrlParams', v)}
            label="Clean up the link"
            description="Drops tracking and playlist parts after the address"
          />
          <Toggle
            checked={config.listFormats}
            onChange={(v) => updateConfig('listFormats', v)}
            label="Only list the formats"
            description="Shows what the site offers, downloads nothing"
          />
        </div>
        <AdvancedOptions config={config} updateConfig={updateConfig} />
      </div>
    </details>
  );
};

export default DownloadOptions;
