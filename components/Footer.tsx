import React, { Fragment } from 'react';
import type { ShownPlugin } from '../hooks/usePluginPage';

/** Shown on every page: what each plugin has to say about its use, then what holds for all of it. */
const Footer: React.FC<{ plugins: Pick<ShownPlugin, 'id' | 'notice'>[] }> = ({ plugins }) => (
  <footer className="cover-tint mt-16 pt-6 border-t border-slate-700/50 text-xs text-slate-400 space-y-1 text-center md:text-left">
    {plugins.map((p) => (
      <Fragment key={p.id}>{p.notice}</Fragment>
    ))}
    <p>An independent project. Provided as is, with no warranty.</p>
  </footer>
);

export default Footer;
