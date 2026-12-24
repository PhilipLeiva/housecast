// The page with the download plugin, as people run it. Tests of the page alone import `App` itself.
import type { ComponentProps } from 'react';
import AppAlone from '../../App';
import HistoryPanel from '../../components/HistoryPanel';
import { linkSource } from '../../plugins/download/page/LinkHistory';
import { pagePlugins } from '../../plugins/page';

const App = () => <AppAlone plugins={pagePlugins} />;
export default App;

type Links = Parameters<typeof linkSource>[0];
/** The History list with only links in it. */
export const LinksPanel = (props: Links & Pick<ComponentProps<typeof HistoryPanel>, 'where'>) => (
  <HistoryPanel sources={[linkSource(props)]} where={props.where} />
);
