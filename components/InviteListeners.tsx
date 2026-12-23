import React, { useEffect, useRef, useState } from 'react';
import { HiArrowTopRightOnSquare, HiChevronRight, HiComputerDesktop, HiShare } from 'react-icons/hi2';
import CopyButton from './CopyButton';
import { button, FOLD_SUMMARY } from './ui';

interface Props {
  /** The listener page, the address to send. */
  link: string;
  /** The audio alone, for a radio app. */
  audio: string;
  /** Whether the link works outside this computer. */
  isPublic: boolean;
  live: boolean;
  listeners: number;
  onNewLink: () => void;
}

const Option: React.FC<{ title: string; text: string; children: React.ReactNode }> = ({ title, text, children }) => (
  <div className="flex items-center gap-4 py-3">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-slate-200">{title}</p>
      <p className="mt-0.5 text-xs text-slate-400">{text}</p>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

/** The link to send, first of all; what is needed now and then is folded under it. */
const InviteListeners: React.FC<Props> = ({ link, audio, isPublic, live, listeners, onNewLink }) => {
  const field = useRef<HTMLInputElement>(null);
  /** The link a new one was asked for, and the one it was made in place of; both are over once the link is another. */
  const [confirming, setConfirming] = useState('');
  const [replaced, setReplaced] = useState('');
  const renewed = replaced !== '' && replaced !== link;
  useEffect(() => {
    if (renewed) field.current?.focus(); // the button pressed is gone, and the new link is what to send now
  }, [renewed, link]);

  const share = () => navigator.share({ url: link }).catch(() => undefined); // closing the share sheet is an error too

  return (
    <section aria-label="Invite listeners" className="border-t border-white/10">
      <div className="px-5 sm:px-8 pt-5 pb-4">
        <h4 className="font-semibold text-slate-100">Invite listeners</h4>
        <p className="mt-1 text-sm text-slate-400">Send this link. It opens a player in the browser, with no account or app needed.</p>

        <div className="mt-3 flex items-center gap-2 rounded-full border border-white/20 bg-black/25 p-1.5 transition focus-within:ring-2 focus-within:ring-emerald-500/40">
          <input
            ref={field}
            readOnly
            aria-label="Listen link"
            value={link}
            onFocus={(e) => e.target.select()}
            className="min-w-0 flex-1 truncate bg-transparent pl-3 text-sm text-slate-200 focus:outline-none"
          />
          <CopyButton key={link} text={link} label="Copy link" done="Listen link copied" tone={live ? 'primary' : 'secondary'} size="md" />
        </div>
        <p role="status" className={renewed ? 'mt-2 text-sm text-slate-200' : 'sr-only'}>
          {renewed && 'This is the new link. The old one no longer works, so send this one to your guests.'}
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {'share' in navigator && (
            <button type="button" onClick={() => void share()} className={`${button('secondary', 'md')} grow sm:grow-0`}>
              <HiShare aria-hidden="true" className="h-4 w-4" /> Share
            </button>
          )}
          <a href={link} target="_blank" rel="noopener noreferrer" className={`${button('secondary', 'md')} grow sm:grow-0`}>
            <HiArrowTopRightOnSquare aria-hidden="true" className="h-4 w-4" /> Open listener page
          </a>
        </div>

        {!isPublic && (
          <p className="mt-4 flex items-start gap-2 text-sm text-slate-300">
            <HiComputerDesktop aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>
              This link works on this computer only. To invite others, set a public address (<code>STREAM_PUBLIC_URL</code>, see the
              README).
            </span>
          </p>
        )}
      </div>

      <details className="group/link border-t border-white/10">
        <summary className={FOLD_SUMMARY}>
          <span className="shrink-0 font-medium text-slate-200">Link options</span>
          <span className="ml-auto min-w-0 truncate text-slate-400">Radio apps · New link</span>
          <HiChevronRight
            aria-hidden="true"
            className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/link:rotate-90"
          />
        </summary>
        <div className="px-5 sm:px-8 pb-3 divide-y divide-white/10">
          <Option title="Listen in a radio app" text="The sound alone, for VLC or an internet radio. No chat or requests.">
            <CopyButton key={audio} text={audio} label="Copy audio link" done="Audio link copied" />
          </Option>
          <div>
            <Option title="Replace the link" text="If it has gone further than you meant. The old link stops working.">
              <button
                type="button"
                aria-expanded={confirming === link}
                onClick={() => setConfirming(confirming === link ? '' : link)}
                className={button('secondary')}
              >
                New link
              </button>
            </Option>
            {confirming === link && (
              <div role="group" aria-label="Confirm a new link" className="flex flex-wrap items-center gap-2 pb-3 text-sm text-slate-300">
                <span className="grow basis-64">
                  {live && listeners > 0
                    ? `This cuts off ${listeners === 1 ? 'the 1 person' : `all ${listeners} people`} listening now and clears the chat.`
                    : 'Everyone you sent the old link to needs the new one. This clears the chat.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReplaced(link);
                    onNewLink();
                  }}
                  className={button('danger')}
                >
                  Make a new link
                </button>
                <button type="button" onClick={() => setConfirming('')} className={button('quiet')}>
                  Keep this one
                </button>
              </div>
            )}
          </div>
        </div>
      </details>
    </section>
  );
};

export default InviteListeners;
