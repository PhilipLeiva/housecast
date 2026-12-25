import React, { useEffect, useRef, useState } from 'react';
import { HiArrowUturnLeft, HiCheck, HiMagnifyingGlass, HiMusicalNote, HiXMark } from 'react-icons/hi2';
import type { Candidate, LookupResult } from '../lib/lookup';
import { lookupLyrics, lookupTags, saveLrc, saveTags } from '../lib/runner';
import type { LyricsCandidate, LyricsLookupResult } from '../lib/lyricsLookup';
import { parseLrc, toPlainText } from '../lib/lyrics';
import { canKeep, MAX_BPM, maxLength, TAG_FIELDS, type MediaInfo, type TagKey, type Tags } from '../lib/tags';
import CoverPicker from './CoverPicker';
import FoldIcon from './FoldIcon';
import Message from './Message';
import Toggle from './Toggle';
import { button, SMALL_FOLD } from './ui';

interface Props {
  file: string;
  info: MediaInfo;
  artworkUrl?: string;
  onSaved: (info: MediaInfo) => void;
  /** Length of the track in seconds, when known: it picks the right recording among lyrics results. */
  duration?: number;
  /** A `.lrc` file was written beside the track. */
  onLrcSaved?: () => void;
}

/** The fields always shown. */
const MAIN: readonly TagKey[] = ['title', 'artist', 'album', 'genre', 'date', 'track'];
/** Fields behind "More fields", in small groups: rarely filled in, so they do not crowd the common ones. */
const MORE: readonly { heading?: string; keys: readonly TagKey[] }[] = [
  { keys: ['album_artist', 'composer', 'comment'] },
  { heading: 'Numbers', keys: ['disc', 'bpm', 'compilation'] },
  { heading: 'Publishing', keys: ['label', 'copyright', 'description', 'grouping'] },
  { heading: 'Sorting', keys: ['title_sort', 'artist_sort', 'album_sort', 'album_artist_sort', 'composer_sort'] },
  { heading: 'Classical', keys: ['work', 'movement_name', 'movement'] },
];
const WIDE: readonly TagKey[] = ['title', 'comment', 'description'];
/** Kept as "number/total", and edited as two boxes. */
const OF_TOTAL: readonly TagKey[] = ['track', 'disc', 'movement'];
const INPUT =
  'w-full min-w-0 rounded-xl border bg-white/5 px-3 py-2 text-sm text-slate-100 transition focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/40';
const edge = (changed: boolean) => (changed ? 'border-emerald-500/60' : 'border-transparent hover:border-white/10');
const SECONDARY = button('secondary', 'sm');
/** The same words, however the line breaks came back. */
const sameWords = (a: string | undefined, b: string) => a !== undefined && a.replace(/\r\n?/g, '\n').trim() === b.trim();
const reason = (err: unknown) => (err instanceof Error ? err.message : 'Could not save');

/** Cover art and the file's tags, editable. Give it a `key` per file so the form starts fresh. */
const TrackDetails: React.FC<Props> = ({ file, info, artworkUrl, onSaved, duration, onLrcSaved }) => {
  const [edits, setEdits] = useState<Tags>({});
  const [busy, setBusy] = useState(false);
  /** The size of the cover shown, kept with its address so that a new picture is not given the old size. */
  const [art, setArt] = useState<{ url: string; width: number; height: number } | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const changes = Object.fromEntries(Object.entries(edits).filter(([k, v]) => v.trim() !== (info.tags[k as keyof Tags] ?? ''))) as Tags;
  const dirty = Object.keys(changes).length > 0;
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<LookupResult | null>(null);
  // Search for what the form shows, so a messy title can be corrected and looked up again.
  const title = (edits.title ?? info.tags.title ?? file.replace(/^.*\//, '').replace(/\.[^.]+$/, '')).trim();
  const artist = (edits.artist ?? info.tags.artist ?? '').trim();

  const search = async () => {
    setSearching(true);
    setResults(null);
    setMessage(null);
    try {
      setResults(await lookupTags(artist, title));
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Lookup failed', ok: false });
    } finally {
      setSearching(false);
    }
  };

  const [findingLyrics, setFindingLyrics] = useState(false);
  const [lyricsResults, setLyricsResults] = useState<LyricsLookupResult | null>(null);

  /** Which result's timed lyrics this list wrote beside the track. */
  const [lrcFrom, setLrcFrom] = useState<number | null>(null);
  const findButton = useRef<HTMLButtonElement>(null);

  const findLyrics = async () => {
    setFindingLyrics(true);
    setLyricsResults(null);
    setLrcFrom(null);
    setMessage(null);
    try {
      setLyricsResults(await lookupLyrics(artist, title, duration));
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Lookup failed', ok: false });
    } finally {
      setFindingLyrics(false);
    }
  };

  // The panel is short: bring the answers into view so a lookup never seems to have done nothing.
  const lyricsList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!lyricsResults) return;
    let live = true;
    const list = lyricsList.current;
    // Measure only once the list has stopped sliding in (see `panel-swap`), or the target is off by the slide distance.
    const settled = Promise.all((list?.getAnimations?.({ subtree: true }) ?? []).map((a) => a.finished.catch(() => undefined)));
    void settled.then(() => {
      const panel = list?.closest<HTMLElement>('.panel-scroll');
      // Only the panel moves (scrollIntoView would scroll the page too). `scrollTo` is missing in some test environments.
      if (live && list && panel?.scrollTo) {
        panel.scrollTo({
          top: panel.scrollTop + list.getBoundingClientRect().top - panel.getBoundingClientRect().top - 4,
          behavior: 'smooth',
        });
      }
    });
    return () => {
      live = false;
    };
  }, [lyricsResults]);

  const wordsOf = (c: LyricsCandidate) => c.plain ?? toPlainText(parseLrc(c.synced ?? ''));

  // The results stay open after a choice: the words and the timed file often both come from the same one.
  const fillLyrics = (c: LyricsCandidate) => {
    setEdits((prev) => ({ ...prev, lyrics: wordsOf(c) }));
    setMessage({ text: 'Lyrics filled in. Read them, then Save to file.', ok: true });
  };

  const writeLrc = async (synced: string, i: number) => {
    await saveLrc(file, synced);
    setLrcFrom(i);
    onLrcSaved?.();
  };

  const saveTimed = async (c: LyricsCandidate, i: number) => {
    if (!c.synced) return;
    setBusy(true);
    setMessage(null);
    try {
      await writeLrc(c.synced, i);
      setMessage({ text: 'Saved the timed lyrics beside the file as an .lrc file.', ok: true });
    } catch (err) {
      setMessage({ text: reason(err), ok: false });
    } finally {
      setBusy(false);
    }
  };

  // Each write is tried even if the other fails (an .lrc already there is never overwritten).
  const saveBoth = async (c: LyricsCandidate, i: number) => {
    if (!c.synced) return;
    setBusy(true);
    setMessage(null);
    let lrcError: string | null = null;
    let tagError: string | null = null;
    try {
      await writeLrc(c.synced, i);
    } catch (err) {
      lrcError = reason(err);
    }
    try {
      // Only the lyrics tag: other unsaved edits stay in the form.
      const saved = await saveTags(file, { lyrics: wordsOf(c) });
      setEdits(({ lyrics: _replaced, ...rest }) => rest);
      onSaved(saved);
    } catch (err) {
      tagError = reason(err);
    }
    setBusy(false);
    if (!lrcError && !tagError) setMessage({ text: 'Saved the lyrics to the tags and the .lrc file.', ok: true });
    else if (!tagError) setMessage({ text: `Saved the lyrics to the tags, but not the .lrc file: ${lrcError}`, ok: false });
    else if (!lrcError) setMessage({ text: `Saved the .lrc file, but not the lyrics tag: ${tagError}`, ok: false });
    else setMessage({ text: `Nothing was saved. .lrc file: ${lrcError} Tags: ${tagError}`, ok: false });
  };

  const closeLyrics = () => {
    setLyricsResults(null);
    findButton.current?.focus();
  };

  /** What the form and the track already hold from this result. */
  const used = (c: LyricsCandidate, i: number) =>
    [
      sameWords(edits.lyrics, wordsOf(c)) && !sameWords(info.tags.lyrics, wordsOf(c)) && 'In the Lyrics box, not saved yet',
      sameWords(edits.lyrics ?? info.tags.lyrics, wordsOf(c)) && sameWords(info.tags.lyrics, wordsOf(c)) && 'In the lyrics tag',
      lrcFrom === i && 'Saved as .lrc',
    ].filter(Boolean);

  const use = (c: Candidate) => {
    // A database may know more than this kind of file can keep.
    const kept = Object.fromEntries(Object.entries(c.tags).filter(([k]) => canKeep(file, k as TagKey)));
    setEdits((prev) => ({ ...prev, ...kept }));
    setResults(null);
    setMessage({ text: 'Filled in. Check the fields, then Save to file.', ok: true });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const saved = await saveTags(file, changes);
      setEdits({});
      setMessage({ text: 'Saved to the file.', ok: true });
      onSaved(saved);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : 'Could not save', ok: false });
    } finally {
      setBusy(false);
    }
  };

  const fileName = file.replace(/^.*\//, '');
  const LABEL = Object.fromEntries(TAG_FIELDS.map((f) => [f.key, f.label])) as Record<TagKey, string>;
  const valueOf = (key: TagKey) => edits[key] ?? info.tags[key] ?? '';
  const set = (key: TagKey, value: string) => setEdits((prev) => ({ ...prev, [key]: value }));
  const caption = (key: TagKey) => `transition-colors ${key in changes ? 'text-emerald-300' : 'text-slate-400'}`;

  const field = (key: TagKey) => {
    const span = WIDE.includes(key) ? 'col-span-2' : '';
    if (key === 'compilation') {
      return (
        <div key={key} className="col-span-2">
          <Toggle
            label={LABEL[key]}
            description="Songs by different artists on one album"
            checked={valueOf(key) !== ''}
            onChange={(on) => set(key, on ? '1' : '')}
          />
        </div>
      );
    }
    if (OF_TOTAL.includes(key)) {
      const [number, total = ''] = valueOf(key).split('/');
      const join = (n: string, of: string) => set(key, of ? `${n}/${of}` : n);
      const box = `${INPUT} ${edge(key in changes)}`;
      return (
        <div key={key} role="group" aria-label={LABEL[key]} className="flex min-w-0 flex-col gap-1">
          <span className={caption(key)}>{LABEL[key]}</span>
          <span className="flex items-center gap-1.5">
            <input
              aria-label={LABEL[key]}
              value={number}
              onChange={(e) => join(e.target.value, total)}
              inputMode="numeric"
              maxLength={8}
              className={box}
            />
            <span className="text-slate-500">of</span>
            <input
              aria-label={`${LABEL[key]} total`}
              value={total}
              onChange={(e) => join(number, e.target.value)}
              inputMode="numeric"
              maxLength={8}
              className={box}
            />
          </span>
        </div>
      );
    }
    return (
      <label key={key} className={`flex flex-col gap-1 ${span}`}>
        <span className={caption(key)}>{LABEL[key]}</span>
        <input
          value={valueOf(key)}
          onChange={(e) => set(key, e.target.value)}
          {...(key === 'bpm' ? { type: 'number', min: 1, max: MAX_BPM, step: 1 } : { maxLength: maxLength(key), dir: 'auto' })}
          className={`${INPUT} ${edge(key in changes)}`}
        />
      </label>
    );
  };
  const shown = (keys: readonly TagKey[]) => keys.filter((key) => canKeep(file, key));

  return (
    <form onSubmit={save} aria-label="Track details" className="flex flex-col min-h-0">
      <div className="panel-scroll min-h-0 overflow-y-auto overscroll-contain px-4 pb-3">
        <div className="mb-3 flex items-center gap-3">
          <span className="grid place-items-center w-16 h-16 shrink-0 overflow-hidden rounded-xl bg-white/10 shadow-lg shadow-black/40">
            {info.hasArtwork && artworkUrl ? (
              <img
                src={artworkUrl}
                alt="Cover art"
                onLoad={(e) => setArt({ url: artworkUrl, width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
                className="w-full h-full object-cover"
              />
            ) : (
              <HiMusicalNote aria-hidden="true" className="w-6 h-6 text-slate-500" />
            )}
          </span>
          <div className="min-w-0">
            <div className="truncate text-base font-semibold text-slate-100">{info.tags.title || fileName}</div>
            <div className="truncate text-slate-400">{info.tags.artist || 'Unknown artist'}</div>
            <div className="truncate text-slate-500" title={file}>
              {fileName}
            </div>
          </div>
        </div>
        <CoverPicker
          file={file}
          artist={artist}
          title={title}
          album={(edits.album ?? info.tags.album ?? '').trim()}
          current={info.hasArtwork ? (art && art.url === artworkUrl ? art : undefined) : null}
          onSaved={onSaved}
        />
        <div className="grid grid-cols-2 gap-2">{shown(MAIN).map(field)}</div>
        <label className="mt-2 flex flex-col gap-1">
          <span className={`transition-colors ${'lyrics' in changes ? 'text-emerald-300' : 'text-slate-400'}`}>Lyrics</span>
          <textarea
            value={edits.lyrics ?? info.tags.lyrics ?? ''}
            onChange={(e) => setEdits((prev) => ({ ...prev, lyrics: e.target.value }))}
            maxLength={maxLength('lyrics')}
            rows={5}
            dir="auto"
            placeholder="Paste the words here. One line per line."
            className={`w-full min-w-0 resize-y rounded-xl border bg-white/5 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 transition focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${'lyrics' in changes ? 'border-emerald-500/60' : 'border-transparent hover:border-white/10'}`}
          />
        </label>
        <details className="mt-2">
          <summary className={SMALL_FOLD}>
            <FoldIcon small />
            More fields
          </summary>
          <div className="panel-swap mt-1 space-y-3">
            {MORE.filter((g) => shown(g.keys).length > 0).map((g) => (
              <div key={g.heading ?? 'people'} role="group" aria-label={g.heading}>
                {g.heading && <h4 className="mb-1.5 font-semibold text-slate-300">{g.heading}</h4>}
                <div className="grid grid-cols-2 gap-2">{shown(g.keys).map(field)}</div>
              </div>
            ))}
          </div>
        </details>
        {lyricsResults && (
          <div ref={lyricsList} className="panel-swap mt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-slate-400">Lyrics found on LRCLIB</span>
              <button type="button" onClick={closeLyrics} aria-label="Close lyrics results" className={SECONDARY}>
                <HiXMark aria-hidden="true" className="w-4 h-4" />
                Close
              </button>
            </div>
            {lyricsResults.unavailable && <p className="text-amber-300">Could not reach LRCLIB. Try again in a moment.</p>}
            {!lyricsResults.unavailable && lyricsResults.candidates.length === 0 ? (
              <p role="status" className="text-slate-400">
                No lyrics found. Try a shorter title or a different artist.
              </p>
            ) : (
              <ul aria-label="Lyrics results" className="space-y-1.5">
                {lyricsResults.candidates.map((c, i) => (
                  <li
                    key={i}
                    dir="auto" // from the title, the first text: a right-to-left song gets a right-aligned, mirrored card
                    style={{ animationDelay: `${i * 30}ms` }}
                    className="panel-swap rounded-xl bg-white/5 px-3 py-2"
                  >
                    <span className="text-sm text-slate-100">
                      {c.title} · {c.artist}
                    </span>
                    <span className="block text-slate-400">
                      {[
                        c.album,
                        c.duration && `${Math.floor(c.duration / 60)}:${String(c.duration % 60).padStart(2, '0')}`,
                        c.synced ? 'timed' : 'words only',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {!(c.titleMatches && c.artistMatches) && (
                      <span className="block text-amber-300">
                        Different {[!c.titleMatches && 'title', !c.artistMatches && 'artist'].filter(Boolean).join(' and ')}: may be another
                        song or version
                      </span>
                    )}
                    {duration && c.duration && !c.durationMatches && (
                      <span className="block text-amber-300">A different length than this track, so the timing may be off</span>
                    )}
                    <span dir="auto" className="mt-1 block max-h-12 overflow-hidden whitespace-pre-line text-slate-500">
                      {wordsOf(c).split('\n').slice(0, 2).join('\n')}
                    </span>
                    <span className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fillLyrics(c)}
                        disabled={busy}
                        aria-label={`Use the lyrics of ${c.title} by ${c.artist}`}
                        className={SECONDARY}
                      >
                        Use lyrics
                      </button>
                      {c.synced && (
                        <button
                          type="button"
                          onClick={() => saveTimed(c, i)}
                          disabled={busy}
                          title="Writes a .lrc file next to the track, so the player can follow along"
                          aria-label={`Save the timed lyrics of ${c.title} by ${c.artist} as a .lrc file`}
                          className={SECONDARY}
                        >
                          Save timed (.lrc)
                        </button>
                      )}
                      {c.synced && (
                        <button
                          type="button"
                          onClick={() => saveBoth(c, i)}
                          disabled={busy}
                          title="Writes the .lrc file and the lyrics tag in the file"
                          aria-label={`Save both the .lrc file and the lyrics tag of ${c.title} by ${c.artist}`}
                          className={SECONDARY}
                        >
                          Save both
                        </button>
                      )}
                    </span>
                    {used(c, i).length > 0 && (
                      <span className="mt-1.5 flex items-center gap-1 text-green-400">
                        <HiCheck aria-hidden="true" className="w-4 h-4 shrink-0" />
                        {used(c, i).join(' · ')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {results && (
          <div className="panel-swap mt-3">
            {results.unavailable.length > 0 && (
              <p className="text-amber-300">Could not reach {results.unavailable.join(' and ')}. Try again in a moment.</p>
            )}
            {results.candidates.length === 0 ? (
              <p role="status" className="text-slate-400">
                No matches. Try a shorter title or a different artist.
              </p>
            ) : (
              <ul aria-label="Lookup results" className="space-y-1.5">
                {results.candidates.map((c, i) => (
                  <li
                    key={i}
                    dir="auto" // from the title, the first text: a right-to-left song gets a mirrored card, button on the left
                    style={{ animationDelay: `${i * 30}ms` }}
                    className="panel-swap flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-sm text-slate-100">
                        {c.tags.title} · {c.tags.artist}
                      </span>
                      <span className="block text-slate-400">
                        {[c.tags.album, c.tags.date, c.tags.genre, c.tags.track && `track ${c.tags.track}`, c.source]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      {!(c.titleMatches && c.artistMatches) && (
                        <span className="block text-amber-300">
                          Different {[!c.titleMatches && 'title', !c.artistMatches && 'artist'].filter(Boolean).join(' and ')}: may be
                          another song or version
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => use(c)}
                      aria-label={`Use ${c.tags.title} from ${c.tags.album ?? c.source}`}
                      className={SECONDARY}
                    >
                      Use
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {/* Outside the scrolling part, so saving never needs a scroll. */}
      <div className="border-t border-white/5 px-4 py-3">
        <Message message={message} className="panel-swap mb-2" />
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={!dirty || busy} className={button('primary')}>
            {busy ? 'Saving…' : 'Save to file'}
          </button>
          <button
            type="button"
            onClick={search}
            disabled={searching || busy || !title}
            title="Sends the title and artist above to Apple, Deezer and MusicBrainz"
            className={SECONDARY}
          >
            <HiMagnifyingGlass aria-hidden="true" className={`w-4 h-4 ${searching ? 'animate-pulse' : ''}`} />
            {searching ? 'Looking up…' : 'Look up tags'}
          </button>
          <button
            ref={findButton}
            type="button"
            onClick={findLyrics}
            disabled={findingLyrics || busy || !title}
            title="Sends the title, artist and track length above to LRCLIB (lrclib.net)"
            className={SECONDARY}
          >
            <HiMagnifyingGlass aria-hidden="true" className={`w-4 h-4 ${findingLyrics ? 'animate-pulse' : ''}`} />
            {findingLyrics ? 'Looking up…' : 'Find lyrics'}
          </button>
          {dirty && !busy && (
            <button
              type="button"
              onClick={() => {
                setEdits({});
                setMessage(null);
              }}
              className={`${SECONDARY} panel-swap ml-auto`}
            >
              <HiArrowUturnLeft aria-hidden="true" className="w-4 h-4" />
              Undo changes
            </button>
          )}
        </div>
      </div>
    </form>
  );
};

export default TrackDetails;
