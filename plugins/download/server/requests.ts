// Songs that listeners of the live stream ask for, once the host approves them.
import { isLink } from '../../../lib/party.ts';
import type { RequestFetcher } from '../../../server/plugin.ts';
import type { JobRunner } from './jobs.ts';
import { parseRunRequest, type RunRequest } from './validate.ts';

export const createRequests = ({ launch, busy }: JobRunner): RequestFetcher => ({
  busy,
  fetch: (text, { keepSource }, done) => {
    const run: RunRequest = {
      ...parseRunRequest({
        url: isLink(text) ? text : 'https://www.youtube.com/',
        isAudioOnly: true,
        embedMetadata: true,
        embedThumbnail: true,
        keepSource,
      }),
      // One song, even if the link turns out to be a whole playlist.
      ...{ playlistMode: 'single', playlistItems: '1', stripUrlParams: isLink(text) },
      ...(isLink(text) ? {} : { url: `ytsearch1:${text}` }),
    };
    launch(run, (ended) => done(ended.status === 'done' ? ended.files[0] : undefined));
  },
});
