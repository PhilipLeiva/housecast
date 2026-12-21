import React, { useEffect } from 'react';
import type { NotesState } from '../../hooks/useNotes';
import { useHistory } from '../../hooks/useHistory';
import { useJobList } from '../../hooks/useJobList';
import { attemptsFor, linkState } from '../../lib/attempts';
import { NOTES_MAX_CHARS, findLinks } from '../../lib/notes';
import LinkAttempts from '../LinkAttempts';
import Group from '../Group';
import { button, CELL } from '../ui';

interface Props {
  notes: NotesState;
  /** Put a link into the generator's URL box. */
  onUse: (url: string) => void;
  /** Start downloading a link in the container. Left out where there is no container to run it. */
  onRun?: (url: string) => void;
}

const NotesView: React.FC<Props> = ({ notes, onUse, onRun }) => {
  const { text, setText, place, locked, unsaved, problem, reload, keepMine } = notes;
  // Pick up changes made in another tab or on another device.
  useEffect(() => void reload(), [reload]);
  const server = Boolean(onRun);
  const jobs = useJobList(server);
  const { history } = useHistory(server, false); // read only here
  const links = findLinks(text).map((link) => {
    const attempts = attemptsFor(link, jobs, history);
    return { link, attempts, state: linkState(attempts) };
  });
  const outstanding = links.filter((l) => l.state !== 'done').length;

  if (locked)
    return (
      <div className="view-enter">
        <Group title="Notes">
          <p className={`${CELL} text-sm text-slate-300`}>Sign in on the main page to see your notes.</p>
        </Group>
      </div>
    );

  const status =
    problem === 'load'
      ? 'Could not load your notes.'
      : problem === 'save'
        ? 'Not saved. Type again to retry.'
        : problem === 'conflict'
          ? 'Not saved: the notes were changed somewhere else.'
          : !place
            ? 'Loading…'
            : unsaved
              ? 'Saving…'
              : place === 'server'
                ? 'Saved on the server.'
                : 'Saved in this browser only.';

  return (
    <div className="space-y-8 view-enter">
      <Group title="Your notes" footer="Links and anything else to come back to. Saved as you type.">
        <label htmlFor="notes" className="sr-only">
          Notes
        </label>
        <textarea
          id="notes"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={!place}
          maxLength={NOTES_MAX_CHARS}
          rows={12}
          placeholder="Paste a link, or write anything"
          className="block w-full resize-y bg-transparent px-5 sm:px-8 py-5 font-mono text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400/60 disabled:opacity-40"
        />
        <div className={`${CELL} flex flex-wrap items-center gap-x-3 gap-y-2 py-3`}>
          <p role="status" className={`mr-auto text-xs ${problem ? 'text-amber-300' : 'text-slate-400'}`}>
            {status}
          </p>
          {problem === 'load' && (
            <button onClick={() => void reload()} className={button()}>
              Try again
            </button>
          )}
          {problem === 'conflict' && (
            <>
              <button onClick={() => void reload(true)} className={button()}>
                Load the other version
              </button>
              <button onClick={() => void keepMine()} className={button()}>
                Keep mine
              </button>
            </>
          )}
        </div>
      </Group>

      {links.length > 0 && (
        <Group
          title={`Links ${links.length}`}
          footer={
            <>
              {server
                ? 'Status comes from recent runs and history, so an old download can drop off.'
                : 'Shows commands copied in this browser.'}
              {onRun && ' Run here uses the options set on the Download tab.'}
            </>
          }
        >
          {outstanding < links.length && (
            <p className={`${CELL} py-3 text-xs text-slate-400`}>
              {outstanding === 0 ? 'All downloaded.' : `${outstanding} not downloaded yet.`}
            </p>
          )}
          <ul className="divide-y divide-white/10">
            {links.map(({ link, attempts, state }) => (
              <li key={link} className={CELL}>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
                  <div className="min-w-0 flex-1 basis-48">
                    <a
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      dir="ltr"
                      className="block truncate font-mono text-sm text-sky-300 hover:underline"
                    >
                      {link}
                    </a>
                    <LinkAttempts state={state} attempts={attempts} />
                  </div>
                  <span className="shrink-0 flex items-center gap-2">
                    <button onClick={() => onUse(link)} aria-label={`Use ${link}`} className={button('secondary', 'md')}>
                      Use
                    </button>
                    {onRun && (
                      <button onClick={() => onRun(link)} aria-label={`Run ${link} here`} className={button('primary', 'md')}>
                        Run here
                      </button>
                    )}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Group>
      )}
    </div>
  );
};

export default NotesView;
