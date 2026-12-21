import React, { useEffect, useRef, useState } from 'react';
import { bookmarkletFor } from '../lib/incoming';
import { HiChevronRight } from 'react-icons/hi2';
import Group from './Group';
import { button, CELL, FOLD_SUMMARY } from './ui';

/** The Mozilla-signed build, placed in `public/`. */
export const XPI_PATH = '/send-to-housecast.xpi';
const DEFAULT_ORIGIN = 'http://localhost:8080';

const List: React.FC<{ sign: '+' | '−'; items: string[] }> = ({ sign, items }) => (
  <ul className="space-y-1">
    {items.map((t) => (
      <li key={t} className="flex gap-2">
        <span aria-hidden className={sign === '+' ? 'text-emerald-400' : 'text-amber-400'}>
          {sign}
        </span>
        <span>
          <span className="sr-only">{sign === '+' ? 'Pro: ' : 'Con: '}</span>
          {t}
        </span>
      </li>
    ))}
  </ul>
);

const Option: React.FC<{ title: string; pros: string[]; cons: string[]; children: React.ReactNode }> = ({
  title,
  pros,
  cons,
  children,
}) => (
  <div>
    <div className={`${CELL} space-y-3 text-sm text-slate-300`}>
      <h4 className="font-medium text-slate-100">{title}</h4>
      {children}
    </div>
    <details className="group/pros border-t border-white/10">
      <summary className={FOLD_SUMMARY}>
        <span className="text-slate-300">Good to know</span>
        <span className="ml-auto text-slate-400">{pros.length + cons.length} notes</span>
        <HiChevronRight
          aria-hidden="true"
          className="w-4 h-4 shrink-0 text-slate-400 transition-transform duration-300 group-open/pros:rotate-90"
        />
      </summary>
      <div className="px-5 sm:px-8 pb-4 space-y-2 text-xs text-slate-400">
        <List sign="+" items={pros} />
        <List sign="−" items={cons} />
      </div>
    </details>
  </div>
);

/** Ways to send the page you are looking at to this app: the Firefox extension (if available) and a bookmark that works anywhere. */
const InstallExtension: React.FC = () => {
  const [available, setAvailable] = useState(false);
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const code = bookmarkletFor(window.location.origin);

  useEffect(() => {
    if (!navigator.userAgent.includes('Firefox/')) return;
    let live = true;
    fetch(XPI_PATH, { method: 'HEAD' })
      // A server without the file may answer with the page itself, so check what came back.
      .then((r) => live && setAvailable(r.ok && r.headers.get('content-type') === 'application/x-xpinstall'))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  // React refuses `javascript:` in href, so the bookmark link gets its address directly.
  useEffect(() => {
    linkRef.current?.setAttribute('href', code);
  }, [code]);

  const copy = () => navigator.clipboard?.writeText(code).then(() => setCopied(true));

  return (
    <Group
      title="Send pages here from your browser"
      footer="Open a video or track, send it here in one click, and the link is filled in for you. Nothing starts until you press Start download."
    >
      <Option
        title="Bookmark (any browser)"
        pros={[
          'Nothing to install, works in Firefox, Chrome, Edge and Safari on a computer',
          'Takes a minute and can be removed by deleting the bookmark',
        ]}
        cons={[
          'Sends the page you are on, not a link you right-click',
          'Needs the bookmarks bar visible, and is usually not available in phone browsers',
          'The server address is built in, so re-add it if the address changes',
        ]}
      >
        <ol className="list-decimal pl-5 space-y-2 text-slate-400">
          <li>Show your bookmarks bar (Ctrl+Shift+B).</li>
          <li>
            Drag this button onto it:{' '}
            <a
              ref={linkRef}
              href="#send-bookmark"
              draggable
              onClick={(e) => e.preventDefault()}
              className={`${button('primary')} inline-block cursor-grab`}
              title="Drag me to your bookmarks bar"
            >
              Send to Housecast
            </a>
          </li>
          <li>On any video page, click the bookmark.</li>
        </ol>
        <p className="text-xs text-slate-400">
          Can't drag? Add a new bookmark by hand and paste this as its address:{' '}
          <button onClick={copy} className={`${button('secondary')} align-middle`}>
            {copied ? 'Copied' : 'Copy bookmark code'}
          </button>
        </p>
        {window.location.origin !== DEFAULT_ORIGIN && (
          <p className="text-xs text-slate-400">
            This bookmark points to <code>{window.location.origin}</code>.
          </p>
        )}
      </Option>
      {available && (
        <Option
          title="Firefox extension"
          pros={[
            'Toolbar button, Alt+Shift+D, and right-click on pages, links, videos and audio',
            'Nothing on your bookmarks bar, and the address is a setting',
          ]}
          cons={['Firefox only (version 140 or newer)', 'Needs an install and a permission prompt']}
        >
          <p className="text-slate-400">Send the page or link you are looking at here, from the toolbar or the right-click menu.</p>
          <a href={XPI_PATH} className={`${button('primary')} inline-block`}>
            Install extension
          </a>
          {window.location.origin !== DEFAULT_ORIGIN && (
            <p className="text-xs text-slate-400">
              After installing, set the address in the extension's preferences to <code>{window.location.origin}</code>.
            </p>
          )}
        </Option>
      )}
    </Group>
  );
};

export default InstallExtension;
