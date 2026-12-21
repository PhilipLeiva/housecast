import React, { useRef, useState } from 'react';
import { HiChevronRight, HiSparkles } from 'react-icons/hi2';
import { GEMINI_MODEL } from '../constants';
import { fetchMetadataSuggestions } from '../lib/gemini';
import { MAX_BATCH_URLS, parseUrlList } from '../lib/urls';
import type { AppConfig, MetadataFields } from '../types';
import { button, FIELD, FOLD_SUMMARY } from './ui';

type Row = { url: string; state: 'waiting' | 'running' | 'done' | 'error'; fields?: Partial<MetadataFields>; error?: string };

interface Props {
  config: AppConfig;
  setMetadata: React.Dispatch<React.SetStateAction<MetadataFields>>;
}

/** Ask the model about several links one after another and let the user pick which result to load into the editor. */
const BatchMetadata: React.FC<Props> = ({ config, setMetadata }) => {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const stopRef = useRef(false);

  const parsed = parseUrlList(text);

  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  const start = async () => {
    setNote(null);
    if (!config.apiKey) return setNote('Enter a Gemini API key first (top of this page or in Settings).');
    if (parsed.urls.length === 0) return setNote('Add at least one http(s) link.');
    stopRef.current = false;
    setRunning(true);
    setRows(parsed.urls.map((url) => ({ url, state: 'waiting' })));
    // One at a time: simple, and friendlier to API rate limits than firing them all at once.
    for (let i = 0; i < parsed.urls.length; i++) {
      if (stopRef.current) break;
      update(i, { state: 'running' });
      try {
        update(i, { state: 'done', fields: await fetchMetadataSuggestions(config.apiKey, parsed.urls[i], GEMINI_MODEL) });
      } catch (e) {
        update(i, { state: 'error', error: e instanceof Error ? e.message : 'Unknown error' });
      }
    }
    setRunning(false);
  };

  const done = rows.filter((r) => r.state === 'done').length;

  return (
    <details className="group/batch overflow-hidden rounded-3xl border border-white/10 bg-white/5 text-left">
      <summary className={FOLD_SUMMARY}>
        <span className="font-medium text-slate-200">Several links at once</span>
        <span className="ml-auto min-w-0 truncate text-slate-400">
          {running ? `${done} of ${rows.length}` : rows.length ? `${done} ready` : `Up to ${MAX_BATCH_URLS}`}
        </span>
        <HiChevronRight
          aria-hidden="true"
          className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/batch:rotate-90"
        />
      </summary>
      <div className="px-5 sm:px-8 pb-6 space-y-3">
        <label htmlFor="batch-urls" className="block text-sm text-slate-100">
          Links, one per line
        </label>
        <textarea
          id="batch-urls"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className={`${FIELD} w-full px-3 py-2 text-xs font-mono`}
        />
        <p className="text-xs text-slate-400">
          {parsed.urls.length} link{parsed.urls.length === 1 ? '' : 's'} ready
          {parsed.ignored > 0 && `, ${parsed.ignored} ignored (not http(s) or repeated)`}
          {parsed.truncated && `, only the first ${MAX_BATCH_URLS} will be used`}. Each link is one request to Gemini with your key, and the
          model only sees the link, so check every result before using it.
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={start} disabled={running} aria-busy={running} className={button('ai', 'md')}>
            <HiSparkles aria-hidden="true" className="w-4 h-4" />
            {running ? 'Asking…' : 'Suggest tags for all'}
          </button>
          {running && (
            <button onClick={() => (stopRef.current = true)} className={button('secondary', 'md')}>
              Stop after this one
            </button>
          )}
        </div>
        {note && (
          <p role="alert" className="text-sm text-red-400">
            {note}
          </p>
        )}
        {rows.length > 0 && (
          <ul className="divide-y divide-white/10" aria-live="polite">
            {rows.map((r) => (
              <li key={r.url} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div dir="ltr" className="truncate font-mono text-xs text-slate-300" title={r.url}>
                    {r.url}
                  </div>
                  <div className="text-xs text-slate-400">
                    {r.state === 'waiting' && 'Waiting'}
                    {r.state === 'running' && 'Asking the model...'}
                    {r.state === 'error' && <span className="text-red-400">Failed: {r.error}</span>}
                    {r.state === 'done' &&
                      ([r.fields?.title, r.fields?.artist, r.fields?.album].filter(Boolean).join(' · ') || 'No confident guess')}
                  </div>
                </div>
                {r.state === 'done' && r.fields && (
                  <button onClick={() => setMetadata((prev) => ({ ...prev, ...r.fields }))} className={`shrink-0 ${button()}`}>
                    Use these tags
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
};

export default BatchMetadata;
