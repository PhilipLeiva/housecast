import React from 'react';

/** A titled list of rows, with an optional note under it, like a phone's settings. */
const Group: React.FC<{ title: string; footer?: React.ReactNode; children: React.ReactNode }> = ({ title, footer, children }) => (
  <section aria-label={title} className="text-left">
    <h3 className="mb-2 px-5 sm:px-8 text-xs font-semibold uppercase tracking-[0.15em] text-slate-400">{title}</h3>
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 divide-y divide-white/10">{children}</div>
    {footer && <p className="mt-2 px-5 sm:px-8 text-xs text-slate-500">{footer}</p>}
  </section>
);

export default Group;
