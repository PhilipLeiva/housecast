import React, { useId, useState } from 'react';
import { HiClock, HiMagnifyingGlass, HiQueueList } from 'react-icons/hi2';
import { formatDuration, type LinkInfo } from '../lib/history';
import { checkLink, thumbUrl } from './api';
import Thumb from '../../../components/Thumb';
import { ACTION_BUTTON, ACTION_ROW, button } from '../../../components/ui';

/** The line under a title: who made it, how long it is, or how many items a playlist lists. */
export const describe = (info: LinkInfo): string =>
  [
    info.uploader,
    info.count ? `${info.count} ${info.count === 1 ? 'item' : 'items'}` : '',
    info.duration ? formatDuration(info.duration) : '',
  ]
    .filter(Boolean)
    .join(' · ');

/** What the site says the link is: its picture if the container kept one, then title, maker, length or item count. */
const LinkCard: React.FC<{ info: LinkInfo }> = ({ info }) => (
  <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
    {/* The picture is the container's own copy. Without one there is only an icon, which a phone has no room for. */}
    <span
      className={`${info.thumb ? 'flex w-full max-w-xs sm:w-40' : 'hidden sm:flex sm:w-16 sm:h-16'} ${info.thumb ? 'aspect-video' : ''} shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900`}
    >
      <Thumb src={info.thumb && thumbUrl(info.thumb)} iconSize="w-6 h-6" />
    </span>
    <div className="min-w-0 space-y-1">
      <p dir="auto" className="text-base font-semibold leading-snug text-slate-100 break-words">
        <span className="sr-only">This link is: </span>
        {info.title}
      </p>
      {info.uploader && (
        <p dir="auto" className="text-sm text-slate-400 break-words">
          <span className="sr-only">By </span>
          {info.uploader}
        </p>
      )}
      {(info.duration || info.count) && (
        <ul className="flex flex-wrap gap-2 pt-1 text-xs font-medium text-slate-200">
          {info.count ? (
            <li className={CHIP}>
              <HiQueueList aria-hidden="true" className="w-3.5 h-3.5" />
              {info.count} {info.count === 1 ? 'item' : 'items'}
            </li>
          ) : null}
          {info.duration ? (
            <li className={CHIP}>
              <HiClock aria-hidden="true" className="w-3.5 h-3.5" />
              <span className="sr-only">Length: </span>
              {formatDuration(info.duration)}
            </li>
          ) : null}
        </ul>
      )}
    </div>
  </div>
);

const CHIP = 'flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 tabular-nums';

interface Props {
  url: string;
  /** The container can ask the site; without it there is nothing to check with. */
  enabled: boolean;
  /** A cookies.txt is mounted, which is tried once if the site wants a sign-in. */
  cookies: boolean;
  /** Also keep a small picture of the link, for History. */
  picture?: boolean;
  /** Browser identity from Settings, sent so a signed-in check looks like the browser that exported the cookies. */
  userAgent?: string;
  /** What is known about the current link, from this check or from history. */
  known?: LinkInfo;
  onInfo: (url: string, info: LinkInfo) => void;
}

/** "Show title and length": shows what the site says the link is, before anything is downloaded. */
const LinkCheck: React.FC<Props> = ({ url, enabled, cookies, picture = false, userAgent = '', known, onInfo }) => {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ url: string; message: string } | null>(null);
  const clean = url.trim();
  const help = useId();
  /** A failure belongs to the link it was for; change the link and it is gone. */
  const error = failure?.url === clean ? failure.message : '';
  if (!enabled || !clean) return null;

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      let info: LinkInfo;
      try {
        info = await checkLink(clean, false, picture, userAgent);
      } catch (e) {
        if (!cookies || !/sign-in/i.test(String((e as Error).message))) throw e;
        info = await checkLink(clean, true, picture, userAgent);
      }
      onInfo(clean, info);
    } catch (e) {
      setFailure({ url: clean, message: e instanceof Error ? e.message : 'Could not check the link' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-left space-y-2">
      <div className={ACTION_ROW}>
        {/* aria-disabled, not disabled: a disabled button drops the keyboard focus while it is busy. */}
        <button
          type="button"
          onClick={run}
          aria-disabled={busy}
          aria-describedby={help}
          className={`${button('secondary', 'md')} ${ACTION_BUTTON}`}
        >
          <HiMagnifyingGlass aria-hidden="true" className="w-4 h-4" />
          {busy ? 'Checking link…' : known ? 'Refresh title and length' : 'Show title and length'}
        </button>
        <p id={help} className="min-w-0 text-xs text-slate-400">
          Check this is the right link: its title, uploader and length, or how many items a playlist has. Downloads nothing.
        </p>
      </div>
      {/* Always there, so that screen readers announce what appears in it. */}
      <div role="status">{known && !error && <LinkCard info={known} />}</div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
};

export default LinkCheck;
