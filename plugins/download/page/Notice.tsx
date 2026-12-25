import React from 'react';
import { IS_DEMO } from '../../../constants';

/** Responsible-use notice, at the foot of the Download tab. Keep the wording in sync with README.md and docs/POSITIONING.md. */
const Notice: React.FC = () => (
  <div role="note" aria-label="Responsible use" className="space-y-1 px-1 text-xs text-slate-400 text-center md:text-left">
    <p>
      Download only what you have the right to: your own uploads, public-domain or Creative Commons material, or where the law and the
      site&rsquo;s terms allow it. You are responsible for what you download.
    </p>
    {IS_DEMO && (
      <p>This hosted demo only builds commands. Running downloads in a container and settings files are in the self-hosted version.</p>
    )}
    <p>Not affiliated with yt-dlp, YouTube or any other site.</p>
  </div>
);

export default Notice;
