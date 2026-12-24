import React from 'react';
import FoldIcon from './FoldIcon';
import { CELL, FOLD_SUMMARY } from './ui';

// The pieces a page of Help is made of, for the app's page and those of plugins.

/** A question that opens to its answer. */
export const Answer: React.FC<{ q: string; children: React.ReactNode }> = ({ q, children }) => (
  <details>
    <summary className={FOLD_SUMMARY}>
      <span className="min-w-0 flex-1 font-medium text-slate-200">{q}</span>
      <FoldIcon />
    </summary>
    <div className="px-5 sm:px-8 pb-5 space-y-2 text-sm text-slate-400">{children}</div>
  </details>
);

export const Steps: React.FC<{ items: React.ReactNode[] }> = ({ items }) => (
  <ol className="divide-y divide-white/10">
    {items.map((item, i) => (
      <li key={i} className={`${CELL} flex gap-4`}>
        <span
          aria-hidden="true"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold text-slate-200"
        >
          {i + 1}
        </span>
        <span className="min-w-0 text-sm text-slate-300">{item}</span>
      </li>
    ))}
  </ol>
);

/** The name of a tab or button within a sentence. */
export const B: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong className="font-medium text-slate-100">{children}</strong>
);

/** A titled paragraph in a group. */
export const Topic: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className={CELL}>
    <p className="text-sm font-medium text-slate-100">{title}</p>
    <div className="mt-1 space-y-1 text-sm text-slate-400">{children}</div>
  </div>
);
