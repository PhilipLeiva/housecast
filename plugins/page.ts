// The plugins of this copy of the page: the one place that names them, as plugins/index.ts is for the server.
import type { PagePlugin } from '../lib/pagePlugin';
import { downloadPage } from './download/page';

export const pagePlugins: PagePlugin[] = [downloadPage];
