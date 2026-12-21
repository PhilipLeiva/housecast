import React, { useRef, useState } from 'react';
import { HiChevronRight, HiSparkles } from 'react-icons/hi2';
import { GEMINI_MODEL, type OS, type WindowsTerminal } from '../../constants';
import { buildFfmpegTokens, type TokenKind } from '../../lib/commands';
import { fetchMetadataSuggestions, summariseInfo } from '../../lib/gemini';
import { cleanUrl } from '../../lib/args';
import BatchMetadata from '../BatchMetadata';
import CopyButton from '../CopyButton';
import Group from '../Group';
import { ShellQuoteError, getShellKind, quoteArg } from '../../lib/shell';
import type { AppConfig, MetadataFields } from '../../types';
import { button, CELL, FIELD, FOLD_SUMMARY } from '../ui';

/** Brightness, not colour, as in the Download tab's command: the values stand out, the flags recede. */
const TOKEN_STYLE: Record<TokenKind, string> = {
  program: 'text-white font-semibold',
  flag: 'text-slate-400 whitespace-nowrap',
  value: 'text-slate-100',
};

const LABEL = 'block text-sm text-slate-100';
const SMALL_LABEL = 'block mb-1 text-xs text-slate-400';

/** "album_artist" → "Album artist"; BPM stays in capitals. */
const fieldLabel = (key: string) => (key === 'bpm' ? 'BPM' : key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '));

interface MetadataViewProps {
  config: AppConfig;
  updateConfig: <K extends keyof AppConfig>(key: K, value: AppConfig[K]) => void;
  os: OS;
  terminal: WindowsTerminal;
  metadata: MetadataFields;
  setMetadata: React.Dispatch<React.SetStateAction<MetadataFields>>;
  inputFilename: string;
  setInputFilename: (name: string) => void;
}

const MetadataView: React.FC<MetadataViewProps> = ({
  config,
  updateConfig,
  os,
  terminal,
  metadata,
  setMetadata,
  inputFilename,
  setInputFilename,
}) => {
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState('');
  // Decided once per visit, so the field does not vanish after the first typed character.
  const [askForKey] = useState(() => !config.apiKey);
  const codeRef = useRef<HTMLElement>(null);

  const shell = getShellKind(os, terminal);
  const infoCommand = (() => {
    const base = 'yt-dlp --skip-download --dump-single-json --no-playlist';
    if (!config.url.trim()) return `${base} <URL>`;
    try {
      return `${base} ${quoteArg(cleanUrl(config.url, true), shell)}`;
    } catch (e) {
      if (e instanceof ShellQuoteError) return `${base} <URL>`;
      throw e;
    }
  })();

  const ffmpegResult = buildFfmpegTokens(inputFilename, metadata as unknown as Record<string, string>, shell);
  const ffmpegCommand = 'tokens' in ffmpegResult ? ffmpegResult.tokens.map((t) => t.text).join(' ') : '';
  const filled = Object.values(metadata).filter((v) => v.trim()).length;

  const analyze = async () => {
    setError(null);
    if (!config.apiKey) return setError('Enter a Gemini API key first.');
    if (!config.url) return setError('Paste a link on the Download tab first.');
    setIsFetching(true);
    try {
      const suggestions = await fetchMetadataSuggestions(config.apiKey, config.url, GEMINI_MODEL, summariseInfo(info));
      setMetadata((prev) => ({ ...prev, ...suggestions }));
    } catch (e) {
      setError(`Could not get suggestions: ${e instanceof Error ? e.message : 'Unknown error'}`);
    } finally {
      setIsFetching(false);
    }
  };

  const selectAndCopy = () => {
    if (!codeRef.current) return false;
    window.getSelection()?.selectAllChildren(codeRef.current);
    return document.execCommand?.('copy') ?? false;
  };

  return (
    <div className="space-y-8 view-enter">
      <Group title="Ask the AI" footer="Gemini guesses the tags from the link. Your key is sent only to Google's API, from your browser.">
        <div className={`${CELL} flex flex-wrap items-center gap-x-6 gap-y-3`}>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-100">Link</p>
            {config.url.trim() ? (
              <p dir="ltr" className="truncate font-mono text-xs text-slate-400" title={config.url}>
                {config.url}
              </p>
            ) : (
              <p className="text-xs text-slate-400">Paste one on the Download tab first.</p>
            )}
          </div>
          <button
            onClick={analyze}
            disabled={isFetching || !config.url}
            aria-busy={isFetching}
            className={`${button('ai', 'md')} w-full sm:w-auto whitespace-nowrap`}
          >
            <HiSparkles aria-hidden="true" className="w-4 h-4" />
            {isFetching ? 'Asking…' : 'Suggest tags'}
          </button>
          {error && (
            <p role="alert" className="basis-full text-sm text-red-400">
              {error}
            </p>
          )}
        </div>

        {askForKey && (
          <div className={CELL}>
            <label htmlFor="meta-api-key" className={LABEL}>
              Gemini API key
            </label>
            <input
              id="meta-api-key"
              type="password"
              value={config.apiKey}
              onChange={(e) => updateConfig('apiKey', e.target.value)}
              placeholder="Also in Settings"
              className={`${FIELD} mt-2 w-full px-3 py-2 text-sm`}
            />
          </div>
        )}

        <details className="group/info">
          <summary className={FOLD_SUMMARY}>
            <span className="font-medium text-slate-200">What the site says</span>
            <span className="ml-auto min-w-0 truncate text-slate-400">{info.trim() ? 'Added' : 'Optional'}</span>
            <HiChevronRight
              aria-hidden="true"
              className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/info:rotate-90"
            />
          </summary>
          <div className="px-5 sm:px-8 pb-5">
            <p className="text-xs text-slate-400">
              Without it the model only sees the link and cannot know the title. Paste the output of this command, or just the title and
              channel.
            </p>
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-black/20 p-3">
              <code dir="ltr" className="min-w-0 flex-1 font-mono text-xs text-slate-300 [overflow-wrap:anywhere]">
                {infoCommand}
              </code>
              <CopyButton key={infoCommand} text={infoCommand} label="Copy" done="Command copied" />
            </div>
            <label htmlFor="source-info" className="sr-only">
              What the site says
            </label>
            <textarea
              id="source-info"
              value={info}
              onChange={(e) => setInfo(e.target.value)}
              rows={3}
              placeholder="Paste it here"
              className={`${FIELD} mt-3 w-full px-3 py-2 text-xs font-mono`}
            />
          </div>
        </details>
      </Group>

      <Group title="Tags" footer="Check every suggestion before you use it: the model can guess wrong.">
        <div className={`${CELL} grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3`}>
          {(Object.keys(metadata) as (keyof MetadataFields)[]).map((key) => (
            <div key={key} className={key === 'description' ? 'sm:col-span-2' : ''}>
              <label htmlFor={`meta-${key}`} className={SMALL_LABEL}>
                {fieldLabel(key)}
              </label>
              {key === 'description' ? (
                <textarea
                  id={`meta-${key}`}
                  value={metadata[key]}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, [key]: e.target.value }))}
                  rows={3}
                  className={`${FIELD} w-full px-3 py-2 text-sm resize-y`}
                />
              ) : (
                <input
                  id={`meta-${key}`}
                  type="text"
                  value={metadata[key]}
                  onChange={(e) => setMetadata((prev) => ({ ...prev, [key]: e.target.value }))}
                  className={`${FIELD} w-full px-3 py-2 text-sm`}
                />
              )}
            </div>
          ))}
        </div>
        <div className={`${CELL} flex items-center gap-3 py-3`}>
          <span className="text-xs text-slate-400">
            {filled} of {Object.keys(metadata).length} filled
          </span>
          <button
            type="button"
            onClick={() => setMetadata((prev) => Object.fromEntries(Object.keys(prev).map((k) => [k, ''])) as unknown as MetadataFields)}
            disabled={filled === 0}
            className={`${button('quiet')} ml-auto`}
          >
            Clear all
          </button>
        </div>
      </Group>

      <Group
        title="Write them into the file"
        footer="Run this after the download. ffmpeg writes a new file with the tags; the original stays."
      >
        <div className={CELL}>
          <label htmlFor="ffmpeg-input" className={LABEL}>
            Downloaded file
          </label>
          <input
            id="ffmpeg-input"
            type="text"
            dir="ltr"
            spellCheck={false}
            value={inputFilename}
            onChange={(e) => setInputFilename(e.target.value)}
            className={`${FIELD} mt-2 w-full px-3 py-2 text-sm font-mono`}
          />
        </div>
        <div className={`${CELL} py-6`}>
          {'error' in ffmpegResult ? (
            <p role="alert" className="text-sm text-amber-300">
              {ffmpegResult.error}
            </p>
          ) : (
            <code
              ref={codeRef}
              dir="ltr"
              className="block max-h-64 overflow-y-auto panel-scroll text-left font-mono text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] selection:bg-emerald-500/30"
            >
              {ffmpegResult.tokens.map((t, i) => (
                <React.Fragment key={i}>
                  {i > 0 && ' '}
                  <span className={TOKEN_STYLE[t.kind]}>{t.text}</span>
                </React.Fragment>
              ))}
            </code>
          )}
          <div className="mt-5 grid sm:inline-grid sm:min-w-48">
            <CopyButton
              key={ffmpegCommand}
              text={ffmpegCommand}
              label="Copy command"
              done="Command copied"
              failed="Could not copy. The command is selected; copy it by hand."
              tone="primary"
              size="lg"
              disabled={!ffmpegCommand}
              fallback={selectAndCopy}
            />
          </div>
        </div>
      </Group>

      <BatchMetadata config={config} setMetadata={setMetadata} />
    </div>
  );
};

export default MetadataView;
