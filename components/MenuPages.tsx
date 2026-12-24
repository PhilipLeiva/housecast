import React, { useEffect, useRef } from 'react';
import { HiChevronLeft, HiChevronRight, HiHomeModern } from 'react-icons/hi2';
import type { ShownPlugin } from '../hooks/usePluginPage';
import type { MenuPage } from '../lib/pagePlugin';
import Group from './Group';
import { button, CELL, SECTION_TITLE } from './ui';

interface Props {
  /** Settings or Help. */
  title: string;
  app: MenuPage;
  plugins: (Pick<ShownPlugin, 'id' | 'name'> & Pick<ShownPlugin['tab'], 'Icon'> & MenuPage)[];
  /** The page to show: 'app', the id of a plugin, or nothing for the list. */
  open: string | null;
  onOpen: (page: string | null) => void;
}

/**
 * A list with a row for the app and one for each plugin, as in the settings of a phone. On a phone a row opens its page in
 * place of the list; from tablet width both are side by side. Without plugins there is nothing to choose, and only the app's page.
 */
const MenuPages: React.FC<Props> = ({ title, app, plugins, open, onOpen }) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLElement>(null);
  const chosen = plugins.find((p) => p.id === open);
  const id = chosen?.id ?? 'app';
  // On a phone the list and the page take each other's place, so the keyboard and screen reader follow: into the page, and back to its row.
  const before = useRef(open);
  useEffect(() => {
    const last = before.current;
    before.current = open;
    if (last === open) return;
    const phone = !window.matchMedia?.('(min-width: 48rem)').matches;
    if (!phone) return;
    window.scrollTo?.({ top: 0 });
    if (open) heading.current?.focus({ preventScroll: true });
    else list.current?.querySelector<HTMLElement>(`[data-page="${last}"]`)?.focus({ preventScroll: true });
  }, [open]);

  if (!plugins.length)
    return (
      <div className="space-y-8 view-enter">
        {app.content}
        {title !== 'Settings' && (
          <Group title="Plugins">
            <p className={`${CELL} text-sm text-slate-400`}>No plugins are installed. Settings shows how to add one.</p>
          </Group>
        )}
      </div>
    );

  const row = (page: string, name: string, summary: string, Icon: React.ComponentType<React.SVGProps<SVGSVGElement>>) => (
    <button
      key={page}
      type="button"
      data-page={page}
      aria-current={id === page ? 'page' : undefined}
      onClick={() => onOpen(page)}
      className={`flex w-full items-center gap-3 px-5 md:px-4 py-3.5 text-left cursor-pointer transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-400 ${id === page ? 'md:bg-white/10' : ''}`}
    >
      <Icon aria-hidden="true" className="w-5 h-5 shrink-0 text-slate-300" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-100">{name}</span>
        <span className="block text-xs text-slate-400">{summary}</span>
      </span>
      <HiChevronRight aria-hidden="true" className="w-4 h-4 shrink-0 text-slate-500 md:hidden" />
    </button>
  );

  return (
    <div className="view-enter md:grid md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8">
      <nav
        ref={list}
        aria-label={`${title} menu`}
        className={`space-y-6 md:sticky md:top-6 md:self-start ${open ? 'hidden md:block' : ''}`}
      >
        <Group title={title}>{row('app', 'Housecast', app.summary, HiHomeModern)}</Group>
        <Group title="Plugins">{plugins.map((p) => row(p.id, p.name, p.summary, p.Icon))}</Group>
      </nav>
      <div className={open ? '' : 'hidden md:block'}>
        <div className="mb-6 md:mb-4 px-1">
          <button type="button" onClick={() => onOpen(null)} className={`${button('quiet', 'md')} -ml-3 mb-2 md:hidden`}>
            <HiChevronLeft aria-hidden="true" className="w-4 h-4" /> All of {title}
          </button>
          <h2 ref={heading} tabIndex={-1} className={`${SECTION_TITLE} text-left focus:outline-none`}>
            {chosen?.name ?? 'Housecast'}
          </h2>
        </div>
        <div key={id} className="space-y-8 view-enter">
          {(chosen ?? app).content}
        </div>
      </div>
    </div>
  );
};

export default MenuPages;
