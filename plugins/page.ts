// The plugins of this copy of the page: every folder here with a page part, put in when the page is built. See index.ts.
import type { PagePlugin } from '../lib/pagePlugin';

const parts = import.meta.glob<PagePlugin>('./*/page/index.tsx', { eager: true, import: 'default' });

export const pagePlugins: PagePlugin[] = Object.keys(parts)
  .sort()
  .map((file) => parts[file]);
