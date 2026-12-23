import React from 'react';
import { HiXMark } from 'react-icons/hi2';
import type { PartyMessage } from '../lib/party';

/** The conversation as listeners see it, from the host's side: theirs at the left, the host's at the right, notes between them. */
const Chat: React.FC<{ messages: PartyMessage[]; onRemove: (id: number) => void }> = ({ messages, onRemove }) => {
  const bubble = (m: PartyMessage | undefined) => m?.kind === 'person' || m?.kind === 'host';
  /** Said right after another by the same person: one group. */
  const joins = (i: number) => {
    const [before, m] = [messages[i - 1], messages[i]];
    return bubble(m) && bubble(before) && m.kind === before.kind && m.from === before.from;
  };

  return (
    // Reversed, so the browser itself keeps it at the end: when a message comes, and when the width changes.
    <div
      role="log"
      aria-label="Chat messages"
      tabIndex={0}
      className="chat-fade flex max-h-80 flex-col-reverse overflow-y-auto rounded-xl focus-visible:outline-2 focus-visible:outline-white"
    >
      <ul className="pt-7 pb-1">
        {messages.map((m, i) => {
          const said = bubble(m);
          const mine = m.kind === 'host';
          const joined = joins(i);
          const ends = !joins(i + 1);
          return (
            <li
              key={m.id}
              className={`arrive group flex items-end gap-1 ${joined ? 'mt-0.5' : 'mt-3'} ${mine ? 'flex-row-reverse' : ''} ${said ? '' : 'justify-center'}`}
            >
              {said && !mine && (
                <span
                  aria-hidden="true"
                  className={`mr-1 mb-0.5 grid h-7.5 w-7.5 shrink-0 place-items-center rounded-full text-sm font-semibold text-white ${ends ? 'bg-white/20' : 'invisible'}`}
                >
                  {[...m.from][0]?.toUpperCase()}
                </span>
              )}
              <span
                dir="auto"
                title={m.detail}
                className={`min-w-0 ${said ? 'max-w-[78%]' : 'text-center text-sm text-slate-400'} wrap-anywhere`}
              >
                {m.from && (
                  <b
                    dir="auto"
                    className={
                      said ? (mine || joined ? 'sr-only' : 'mb-0.5 ml-3 block truncate text-left text-xs font-semibold text-slate-400') : ''
                    }
                  >
                    {m.from}{' '}
                  </b>
                )}
                {said ? (
                  <span
                    dir="auto"
                    className={`block w-fit rounded-[19px] px-3.5 py-2 leading-snug text-white ${mine ? 'ml-auto bg-emerald-700' : 'bg-white/12'}`}
                  >
                    {m.text}
                  </span>
                ) : (
                  m.text
                )}
                {m.detail && <span className="sr-only"> ({m.detail})</span>}
              </span>
              {/* Always there under a finger; with a mouse it waits for the pointer. */}
              <button
                type="button"
                aria-label={`Remove message: ${m.text}`}
                title="Remove for everyone"
                onClick={() => onRemove(m.id)}
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 cursor-pointer transition hover:bg-white/10 hover:text-white focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0 ${said ? 'mb-0.5' : '-my-1.5'}`}
              >
                <HiXMark aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default Chat;
