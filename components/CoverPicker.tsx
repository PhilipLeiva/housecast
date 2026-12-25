import React, { useEffect, useRef, useState } from 'react';
import { HiMagnifyingGlass, HiPhoto, HiTrash } from 'react-icons/hi2';
import {
  compareCover,
  COVER_PIXELS,
  coverImageUrl,
  largestCovers,
  type CoverCandidate,
  type CoverLookupResult,
  type CoverSize,
} from '../lib/coverLookup';
import { canReplaceCover } from '../lib/media';
import { COVER_MAX_BYTES, coverSize, fetchCover, lookupCovers, removeCover, replaceCover } from '../lib/runner';
import type { MediaInfo } from '../lib/tags';
import Message from './Message';
import { button, TEXT } from './ui';

interface Props {
  file: string;
  /** What is searched for: what the form shows, so a messy title can be corrected first. */
  artist: string;
  title: string;
  /** Its releases are listed first. */
  album: string;
  /** Size of the cover in the file now: null if it has none, left out while not known. */
  current?: CoverSize | null;
  /** Called with the file's tags once the new cover is in it. */
  onSaved: (info: MediaInfo) => void;
}

const VERSUS = {
  higher: { words: 'Higher res', color: TEXT.ok },
  same: { words: 'Same res', color: 'text-slate-400' },
  lower: { words: 'Lower res', color: TEXT.warn },
} as const;

const SOURCE_NAME: Record<CoverCandidate['source'], string> = {
  Apple: 'Apple',
  Deezer: 'Deezer',
  MusicBrainz: 'Cover Art Archive',
};

/**
 * "Change cover": pick a JPEG or PNG from this device, or one found online, and it is written into the audio file (video
 * files keep theirs).
 */
const CoverPicker: React.FC<Props> = ({ file, artist, title, album, current, onSaved }) => {
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<CoverLookupResult | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  /** Results without a picture after all: not every release has one in the archive. */
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  /** Thumbnails asked for a second time: a slow store may fail once. */
  const [retried, setRetried] = useState<ReadonlySet<string>>(new Set());
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  /** Width and height of each result's full picture, asked for once the results are shown; null if not to be had. */
  const [sizes, setSizes] = useState<Readonly<Record<string, CoverSize | null>>>({});

  useEffect(() => {
    let live = true;
    for (const { id } of results?.candidates ?? []) {
      void coverSize(id).then((size) => live && setSizes((prev) => ({ ...prev, [id]: size })));
    }
    return () => {
      live = false;
    };
  }, [results]);
  if (!canReplaceCover(file)) return null;

  const close = () => {
    setOpen(false);
    setResults(null);
    setChosen(null);
    setRemoving(false);
  };

  const save = async (write: () => Promise<MediaInfo>, done = 'Cover saved to the file.') => {
    setMessage(null);
    setBusy(true);
    try {
      onSaved(await write());
      close();
      toggle.current?.focus();
      setMessage({ text: done, ok: true });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Could not save the cover', ok: false });
    } finally {
      setBusy(false);
    }
  };

  const choose = (picture: File | undefined) => {
    if (!picture) return;
    setMessage(null);
    if (picture.type !== 'image/jpeg' && picture.type !== 'image/png')
      return setMessage({ text: 'Choose a JPEG or PNG picture.', ok: false });
    if (picture.size > COVER_MAX_BYTES) return setMessage({ text: 'That picture is larger than 8 MB.', ok: false });
    void save(() => replaceCover(file, picture));
  };

  const search = async () => {
    setSearching(true);
    setResults(null);
    setChosen(null);
    setMissing(new Set());
    setRetried(new Set());
    setSizes({});
    setMessage(null);
    try {
      setResults(await lookupCovers(artist, title, album));
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Lookup failed', ok: false });
    } finally {
      setSearching(false);
    }
  };

  const shown = results?.candidates.filter((c) => !missing.has(c.id)) ?? [];
  const picked = shown.find((c) => c.id === chosen);
  const differs = (c: CoverCandidate) => !(c.titleMatches && c.artistMatches);
  const about = (c: CoverCandidate) => `${c.album || 'Unknown album'} by ${c.artist || 'unknown artist'} (${SOURCE_NAME[c.source]})`;
  const resolution = (id: string) => {
    const size = sizes[id];
    if (size === undefined) return 'Checking size…';
    return size ? `${size.width} × ${size.height}` : 'Size unknown';
  };
  const versus = (id: string) => (sizes[id] && current ? VERSUS[compareCover(sizes[id], current)] : null);
  const largest = largestCovers(
    shown.flatMap((c) => {
      const size = sizes[c.id];
      return size ? [[c.id, size] as const] : [];
    }),
  );

  return (
    <div className="mb-3">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        aria-label="Cover picture"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          setMessage(null);
          if (open) close();
          else setOpen(true);
        }}
        className={button('secondary', 'sm')}
      >
        <HiPhoto aria-hidden="true" className="w-4 h-4" /> {busy ? 'Saving…' : 'Change cover'}
      </button>
      {open && (
        <div className="panel-swap mt-2 rounded-xl bg-white/5 p-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className={button('secondary', 'sm')}>
              <HiPhoto aria-hidden="true" className="w-4 h-4" /> From this device
            </button>
            <button type="button" disabled={busy || searching || !title} onClick={search} className={button('secondary', 'sm')}>
              <HiMagnifyingGlass aria-hidden="true" className={`w-4 h-4 ${searching ? 'animate-pulse' : ''}`} />
              {searching ? 'Searching…' : 'Search online'}
            </button>
            {current !== null && !removing && (
              <button type="button" disabled={busy} onClick={() => setRemoving(true)} className={button('quietDanger')}>
                <HiTrash aria-hidden="true" className="w-4 h-4" /> Remove cover
              </button>
            )}
          </div>
          {current !== null && removing && (
            <div className="mt-2">
              <p className="text-slate-300">This takes the picture out of the file. It cannot be undone.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save(() => removeCover(file), 'Cover removed from the file.')}
                  className={button('danger')}
                >
                  {busy ? 'Removing…' : 'Remove cover'}
                </button>
                <button type="button" autoFocus disabled={busy} onClick={() => setRemoving(false)} className={button('quiet')}>
                  Keep it
                </button>
              </div>
            </div>
          )}
          <p className="mt-2 text-slate-400">
            Searching sends the title and artist to Apple, Deezer and MusicBrainz. Covers belong to their owners.
          </p>
          {results && results.unavailable.length > 0 && (
            <p className="mt-2 text-amber-300">Could not reach {results.unavailable.join(' and ')}. Try again in a moment.</p>
          )}
          {results && shown.length === 0 && (
            <p role="status" className="mt-2 text-slate-400">
              No artwork found. Try a shorter title or a different artist.
            </p>
          )}
          {shown.length > 0 && current !== undefined && (
            <p className="mt-2 text-slate-300">
              {current ? `Current cover: ${current.width} × ${current.height}.` : 'This track has no cover yet.'} Covers are saved at up to{' '}
              {COVER_PIXELS} × {COVER_PIXELS}.
            </p>
          )}
          {shown.length > 0 && (
            <ul aria-label="Artwork results" className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
              {shown.map((c) => (
                <li key={c.id} className="min-w-0">
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={c.id === chosen}
                    aria-label={[
                      `Cover of ${about(c)}`,
                      resolution(c.id),
                      versus(c.id)?.words,
                      largest.has(c.id) && 'largest found',
                      differs(c) && 'may be another song or version',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                    title={`${resolution(c.id)} · ${about(c)}`}
                    onClick={() => setChosen(c.id)}
                    className={`block w-full rounded-xl border-2 p-0.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${c.id === chosen ? 'border-emerald-500 bg-white/15' : 'border-transparent hover:border-white/20'}`}
                  >
                    <span className="relative block">
                      <img
                        src={`${coverImageUrl(c.id, 'thumb')}${retried.has(c.id) ? '&retry=1' : ''}`}
                        alt=""
                        loading="lazy"
                        onError={() => (retried.has(c.id) ? setMissing : setRetried)((prev) => new Set(prev).add(c.id))}
                        className="aspect-square w-full rounded-lg bg-white/10 object-cover"
                      />
                      {largest.has(c.id) && (
                        <span className="absolute left-1 top-1 rounded-full bg-black/70 px-2 py-0.5 font-semibold text-white">Largest</span>
                      )}
                    </span>
                    <span dir="auto" className="mt-1 block truncate text-slate-200">
                      {c.album || 'Unknown album'}
                    </span>
                    <span dir="auto" className="block truncate text-slate-400">
                      {c.artist}
                    </span>
                    <span className={`block truncate ${differs(c) ? 'text-amber-300' : 'text-slate-500'}`}>
                      {differs(c) ? 'Check: other song?' : SOURCE_NAME[c.source]}
                    </span>
                    <span className="block truncate text-slate-300">{resolution(c.id)}</span>
                    {versus(c.id) && <span className={`block truncate ${versus(c.id)!.color}`}>{versus(c.id)!.words}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {picked && (
            // Stays in view while the results scroll, so choosing a cover on a phone needs no scroll to confirm it.
            <div className="sticky bottom-0 mt-3 rounded-xl bg-black/30 p-2 backdrop-blur-md">
              <button
                type="button"
                disabled={busy}
                onClick={() => void save(async () => replaceCover(file, await fetchCover(picked.id)))}
                className={button('primary')}
              >
                {busy ? 'Saving…' : 'Use this cover'}
              </button>
            </div>
          )}
        </div>
      )}
      <Message message={message} className="mt-2" />
    </div>
  );
};

export default CoverPicker;
